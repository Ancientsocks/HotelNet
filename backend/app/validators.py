"""Pure IPv4 validation helpers.

These functions do not touch the operating system network stack. They only parse
strings and do IPv4 math with Python's standard library.
"""

from __future__ import annotations

import ipaddress
from typing import Any

from .catalog import SEGMENTS


def parse_ipv4(value: str | None) -> ipaddress.IPv4Address | None:
    """Return an IPv4Address, or None when value is missing or not valid IPv4."""
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    try:
        return ipaddress.IPv4Address(text)
    except (ipaddress.AddressValueError, ValueError):
        return None


def is_valid_ipv4(value: str | None) -> bool:
    return parse_ipv4(value) is not None


def mask_to_prefix(mask: str | None) -> int | None:
    """Return the prefix length for a valid contiguous dotted-decimal subnet mask.

    Prefix-length strings such as "24" are intentionally rejected here; the
    subnet mask field expects dotted decimal such as "255.255.255.0".
    """
    if mask is None:
        return None
    text = str(mask).strip()
    if not text:
        return None
    try:
        mask_address = ipaddress.IPv4Address(text)
    except (ipaddress.AddressValueError, ValueError):
        return None
    try:
        network = ipaddress.IPv4Network(f"0.0.0.0/{mask_address}", strict=True)
    except (ipaddress.NetmaskValueError, ValueError):
        return None
    return network.prefixlen


def prefix_to_mask(prefix: int) -> str:
    return str(ipaddress.IPv4Network(f"0.0.0.0/{prefix}").netmask)


def is_valid_subnet_mask(mask: str | None) -> bool:
    return mask_to_prefix(mask) is not None


def ip_in_subnet(ip: str, network_cidr: str) -> bool:
    """Check that ip belongs to an explicit network, for example '10.10.20.0/24'."""
    address = parse_ipv4(ip)
    if address is None:
        return False
    try:
        network = ipaddress.IPv4Network(network_cidr, strict=False)
    except (ipaddress.AddressValueError, ipaddress.NetmaskValueError, ValueError):
        return False
    return address in network


def same_subnet(ip_a: str, ip_b: str, subnet_mask: str | None) -> bool:
    """Return True when two addresses share the subnet defined by ip_a + subnet_mask."""
    a = parse_ipv4(ip_a)
    b = parse_ipv4(ip_b)
    prefix = mask_to_prefix(subnet_mask)
    if a is None or b is None or prefix is None:
        return False
    network = ipaddress.IPv4Network(f"{a}/{prefix}", strict=False)
    return b in network


def subnet_details(ip: str, mask: str) -> dict[str, Any] | None:
    """Return network, broadcast and usability facts for an IP + mask."""
    address = parse_ipv4(ip)
    if address is None or mask_to_prefix(mask) is None:
        return None
    network = ipaddress.IPv4Network(f"{address}/{mask}", strict=False)
    return {
        "network": str(network.network_address),
        "broadcast": str(network.broadcast_address),
        "cidr": str(network),
        "prefix_length": network.prefixlen,
        "total_addresses": network.num_addresses,
        "usable_hosts": max(network.num_addresses - 2, 0),
        "is_network_address": address == network.network_address,
        "is_broadcast_address": address == network.broadcast_address,
    }


def validate_device_ipv4(
    *,
    ip_address: str | None,
    subnet_mask: str | None,
    default_gateway: str | None,
    dns_server: str | None,
    vlan_id: int | None,
    is_router: bool = False,
    device_type: str | None = None,
) -> dict[str, Any]:
    """Validate one device's IPv4 configuration against its VLAN.

    Returns a dictionary with:
      errors: field -> message (blocking problems)
      warnings: list of non-blocking advice strings
      network: subnet facts when the IP and mask are valid
    """
    errors: dict[str, str] = {}
    warnings: list[str] = []

    ip = parse_ipv4(ip_address)
    mask_prefix = mask_to_prefix(subnet_mask)
    gateway = parse_ipv4(default_gateway)
    dns = parse_ipv4(dns_server)

    if ip_address is None or str(ip_address).strip() == "":
        errors["ip_address"] = "IP address is required."
    elif ip is None:
        errors["ip_address"] = f"'{ip_address}' is not a valid IPv4 address."

    if subnet_mask is None or str(subnet_mask).strip() == "":
        errors["subnet_mask"] = "Subnet mask is required."
    elif mask_prefix is None:
        errors["subnet_mask"] = (
            f"'{subnet_mask}' is not a valid IPv4 subnet mask. Example: 255.255.255.0."
        )

    if default_gateway is None or str(default_gateway).strip() == "":
        errors["default_gateway"] = "Default gateway is required."
    elif gateway is None:
        errors["default_gateway"] = f"'{default_gateway}' is not a valid IPv4 address."

    if dns_server is None or str(dns_server).strip() == "":
        errors["dns_server"] = "DNS server is required."
    elif dns is None:
        errors["dns_server"] = f"'{dns_server}' is not a valid IPv4 address."

    segment = SEGMENTS.get(vlan_id) if vlan_id is not None else None
    if segment is None:
        errors["vlan_id"] = "VLAN must be 10 (Management), 20 (Guest) or 30 (TV)."

    if ip is not None and mask_prefix is not None:
        network = ipaddress.IPv4Network(f"{ip}/{mask_prefix}", strict=False)
        if network.prefixlen < 31:
            if ip == network.network_address:
                errors["ip_address"] = (
                    f"{ip} is the network address of {network}. It cannot be assigned to a device."
                )
            elif ip == network.broadcast_address:
                errors["ip_address"] = (
                    f"{ip} is the broadcast address of {network}. It cannot be assigned to a device."
                )

    if ip is not None and mask_prefix is not None and segment is not None:
        segment_prefix = segment["prefix_length"]
        if mask_prefix != segment_prefix:
            errors["subnet_mask"] = (
                f"Subnet mask {subnet_mask} (/{mask_prefix}) does not match the "
                f"{segment['name']} VLAN subnet {segment['cidr']} (/{segment_prefix})."
            )
        vlan_network = ipaddress.IPv4Network(segment["cidr"], strict=False)
        if ip not in vlan_network:
            host_part = ".".join(str(ip).split(".")[2:])
            errors["ip_address"] = (
                f"{ip} is outside VLAN {segment['vlan_id']} ({segment['name']}) subnet "
                f"{segment['cidr']}. This subnet expects addresses like "
                f"{segment['network'].rsplit('.', 1)[0]}.{host_part}."
            )
        elif network.prefixlen >= 31:
            errors.setdefault(
                "subnet_mask",
                "Masks shorter than /31 are required for normal device addressing.",
            )

    if ip is not None and mask_prefix is not None and gateway is not None:
        if is_router:
            if gateway != ip:
                errors["default_gateway"] = (
                    "A router's default gateway field represents its own LAN interface. "
                    f"It must equal the router IP address ({ip})."
                )
        else:
            network = ipaddress.IPv4Network(f"{ip}/{mask_prefix}", strict=False)
            if gateway == ip:
                errors["default_gateway"] = (
                    f"The default gateway cannot be the device's own IP address ({ip})."
                )
            elif gateway not in network:
                errors["default_gateway"] = (
                    f"Default gateway {gateway} is not in the same subnet as {ip}/{mask_prefix} "
                    f"({network}). A host can only reach a gateway that is on its local subnet."
                )
            elif segment is not None and str(gateway) != segment["gateway"]:
                warnings.append(
                    f"Default gateway {gateway} is inside the subnet but it is not the "
                    f"router address for VLAN {segment['vlan_id']} ({segment['gateway']}). "
                    "Traffic to other networks will fail until it is corrected."
                )

    if (
        segment is not None
        and device_type in {"phone", "tv"}
        and ip is not None
        and str(ip) != segment["dhcp_pool_start"]
    ):
        start = ipaddress.IPv4Address(segment["dhcp_pool_start"])
        end = ipaddress.IPv4Address(segment["dhcp_pool_end"])
        # Only a soft warning when used for static assignment; the caller adds it
        # because dynamic DHCP addresses normally come from this pool.
        pass

    return {
        "errors": errors,
        "warnings": warnings,
        "network": (
            subnet_details(str(ip), str(subnet_mask))
            if ip is not None and mask_prefix is not None
            else None
        ),
        "is_static_pool_warning_applicable": bool(
            segment is not None and ip is not None and ip_in_dhcp_pool(str(ip), segment)
        ),
    }


def ip_in_dhcp_pool(ip: str, segment: dict[str, Any]) -> bool:
    address = parse_ipv4(ip)
    if address is None:
        return False
    return ipaddress.IPv4Address(segment["dhcp_pool_start"]) <= address <= ipaddress.IPv4Address(
        segment["dhcp_pool_end"]
    )


def validate_hostname(hostname: str) -> str | None:
    """Return an error message for a bad DNS name, or None when it looks valid."""
    name = hostname.strip().lower().rstrip(".")
    if not name:
        return "Hostname is required."
    if len(name) > 253:
        return "Hostname is too long."
    allowed = set("abcdefghijklmnopqrstuvwxyz0123456789-.")
    if any(ch not in allowed for ch in name):
        return "Hostname can only contain letters, numbers, hyphens and dots."
    labels = name.split(".")
    if any(not label or len(label) > 63 or label.startswith("-") or label.endswith("-") for label in labels):
        return "Hostname contains an empty or invalid label."
    return None


def normalize_hostname(hostname: str) -> str:
    return hostname.strip().lower().rstrip(".")
