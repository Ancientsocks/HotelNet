"""Static design data for the simulated HotelNet network.

Every address in this file is documentation-only or private address space.
Nothing here touches a real network. All connectivity is simulated in software.
"""

from __future__ import annotations

from typing import Any

SIMULATION_NOTE = (
    "Simulated environment only. Results come from software logic, not from real "
    "pings, port scans, radio measurements or device configuration."
)

# ---------------------------------------------------------------------------
# VLANs and IPv4 subnets (RFC 1918 private address space)
# ---------------------------------------------------------------------------

SEGMENTS: dict[int, dict[str, Any]] = {
    10: {
        "vlan_id": 10,
        "name": "Management",
        "cidr": "10.10.10.0/24",
        "network": "10.10.10.0",
        "subnet_mask": "255.255.255.0",
        "prefix_length": 24,
        "gateway": "10.10.10.1",
        "dhcp_pool_start": "10.10.10.100",
        "dhcp_pool_end": "10.10.10.199",
        "purpose": "Network equipment and core services.",
        "explanation": (
            "VLAN 10 is the management network. The router, switches, access points, "
            "DHCP server and DNS server live here. Keeping management traffic separate "
            "from guests protects the equipment that runs the hotel network."
        ),
        "example_devices": "Router .1, Core Switch .2, Access Switch .3, DHCP .5, DNS .6, AP1 .11, AP2 .12",
    },
    20: {
        "vlan_id": 20,
        "name": "Guest",
        "cidr": "10.10.20.0/24",
        "network": "10.10.20.0",
        "subnet_mask": "255.255.255.0",
        "prefix_length": 24,
        "gateway": "10.10.20.1",
        "dhcp_pool_start": "10.10.20.100",
        "dhcp_pool_end": "10.10.20.199",
        "purpose": "Guest Wi-Fi clients (mobile phones).",
        "explanation": (
            "VLAN 20 carries guest Wi-Fi traffic from the access points. Phones receive "
            "addresses from the guest DHCP pool .100-.199 through the HotelNet-Guest SSID."
        ),
        "example_devices": "HotelNet-Guest phones .101-.110",
    },
    30: {
        "vlan_id": 30,
        "name": "TV",
        "cidr": "10.10.30.0/24",
        "network": "10.10.30.0",
        "subnet_mask": "255.255.255.0",
        "prefix_length": 24,
        "gateway": "10.10.30.1",
        "dhcp_pool_start": "10.10.30.100",
        "dhcp_pool_end": "10.10.30.199",
        "purpose": "Smart TVs and the simulated cast directory.",
        "explanation": (
            "VLAN 30 is the smart-TV network. Televisions are wired to the Access Switch "
            "and receive addresses .100-.199. Address .250 is reserved for the simulated "
            "cast discovery directory (a DNS record, not a physical device)."
        ),
        "example_devices": "TV-101 to TV-110 at .101-.110; cast directory .250",
    },
}

VLAN_NAMES: dict[int, str] = {vlan: data["name"] for vlan, data in SEGMENTS.items()}

# Simulated Internet (RFC 5737 TEST-NET-3 documentation range)
WAN: dict[str, Any] = {
    "name": "Simulated Internet (WAN)",
    "cidr": "203.0.113.0/24",
    "network": "203.0.113.0",
    "subnet_mask": "255.255.255.0",
    "router_wan_ip": "203.0.113.10",
    "internet_host_ip": "203.0.113.1",
    "public_dns_ip": "203.0.113.53",
    "purpose": "Fake outside world used only to demonstrate NAT and default routes.",
    "explanation": (
        "203.0.113.0/24 is a documentation range that is never routed on the real Internet. "
        "The router performs simulated NAT between the private VLANs and this WAN."
    ),
}

DNS_SERVER_IP = "10.10.10.6"
DHCP_SERVER_IP = "10.10.10.5"
ROUTER_IP = "10.10.10.1"
CORE_SWITCH_IP = "10.10.10.2"
ACCESS_SWITCH_IP = "10.10.10.3"

CAST_DIRECTORY_HOST = "cast.hotelnet.local"
CAST_DIRECTORY_IP = "10.10.30.250"
CAST_PORT = 8009  # Real Google Cast uses TCP 8009 for its control connection.
WEAK_SIGNAL_THRESHOLD_DBM = -75  # Simulated threshold for reliable casting.
DEFAULT_LEASE_HOURS = 24

BANDS = ["2.4 GHz", "5 GHz"]
BAND_CHANNELS = {"2.4 GHz": 6, "5 GHz": 36}

# ---------------------------------------------------------------------------
# Simulated wireless networks
# ---------------------------------------------------------------------------

SSIDS: list[dict[str, Any]] = [
    {
        "name": "HotelNet-Guest",
        "vlan_id": 20,
        "password": "sunrise2026",
        "security": "WPA2/WPA3-Personal (simulated)",
        "description": (
            "Guest Wi-Fi for hotel rooms and public areas. Maps to Guest VLAN 20. "
            "The password is shown because this is a safe training simulator."
        ),
    },
    {
        "name": "HotelNet-Staff",
        "vlan_id": 10,
        "password": "staff-2026",
        "security": "WPA2/WPA3-Enterprise (simulated)",
        "description": (
            "Staff Wi-Fi that maps to Management VLAN 10. Demo phones can join it to see "
            "how a different SSID moves a client to a different VLAN and IP pool."
        ),
    },
]

ACCESS_POINTS = {
    "ap-1": {
        "name": "AP1 - Lobby",
        "location": "Lobby and west wing",
        "ip_address": "10.10.10.11",
        "mac_address": "00:1A:2B:10:00:11",
    },
    "ap-2": {
        "name": "AP2 - East Wing",
        "location": "East wing, rooms 105-110",
        "ip_address": "10.10.10.12",
        "mac_address": "00:1A:2B:10:00:12",
    },
}

PHONE_APS = {
    **{f"phone-{n}": "ap-1" for n in range(101, 106)},
    **{f"phone-{n}": "ap-2" for n in range(106, 111)},
}
PHONE_BANDS = {
    **{f"phone-{n}": ("5 GHz" if n % 2 == 1 else "2.4 GHz") for n in range(101, 111)},
}
BASE_SIGNALS = {
    "phone-101": -54,
    "phone-102": -61,
    "phone-103": -57,
    "phone-104": -66,
    "phone-105": -59,
    "phone-106": -52,
    "phone-107": -63,
    "phone-108": -58,
    "phone-109": -67,
    "phone-110": -64,
}

# ---------------------------------------------------------------------------
# Static DNS records. TV A records are added dynamically from device state.
# ---------------------------------------------------------------------------

STATIC_DNS_RECORDS: dict[str, str] = {
    "router.hotelnet.local": "10.10.10.1",
    "core-switch.hotelnet.local": "10.10.10.2",
    "access-switch.hotelnet.local": "10.10.10.3",
    "dhcp.hotelnet.local": "10.10.10.5",
    "dns.hotelnet.local": "10.10.10.6",
    "ap1.hotelnet.local": "10.10.10.11",
    "ap2.hotelnet.local": "10.10.10.12",
    "cast.hotelnet.local": CAST_DIRECTORY_IP,
}

# ---------------------------------------------------------------------------
# Global settings with UI explanations
# ---------------------------------------------------------------------------

SETTING_EXPLANATIONS: dict[str, dict[str, str]] = {
    "guest_isolation": {
        "label": "Guest isolation",
        "description": (
            "Blocks traffic from Guest VLAN 20 clients to other clients and to other VLANs. "
            "Internet access and DNS still work. It protects guest privacy but blocks "
            "phone-to-TV casting unless the guest is on the same trusted segment."
        ),
    },
    "inter_vlan_routing": {
        "label": "Inter-VLAN routing",
        "description": (
            "Allows the router to forward traffic between VLAN 10, VLAN 20 and VLAN 30. "
            "If disabled, different VLANs cannot reach each other, so guests cannot reach TVs."
        ),
    },
    "mdns_enabled": {
        "label": "Simulated mDNS discovery service",
        "description": (
            "Turns the simulated multicast discovery responder on or off. When off, phones "
            "cannot discover TVs even if normal IP traffic still works."
        ),
    },
    "allow_cross_vlan_cast": {
        "label": "Allow cross-VLAN casting (mDNS reflector rule)",
        "description": (
            "The approved hotel casting rule. When on, the simulated mDNS reflector forwards "
            "cast discovery between Guest VLAN 20 and TV VLAN 30. When off, phones only see "
            "TVs in their own VLAN."
        ),
    },
    "cast_port_open": {
        "label": "Allow cast control port (TCP 8009)",
        "description": (
            "Simulated firewall rule for the cast control connection. Discovery uses multicast "
            "and DNS, but the cast session needs TCP 8009. If this is blocked, the TV is found "
            "and casting still fails."
        ),
    },
    "dhcp_enabled": {
        "label": "DHCP service",
        "description": (
            "Gives phones and TVs an IP address, subnet mask, gateway and DNS server from "
            "the pool of their VLAN. If disabled, clients keep existing settings but cannot "
            "get a new lease."
        ),
    },
    "dns_enabled": {
        "label": "DNS service",
        "description": (
            "Resolves names such as cast.hotelnet.local and tv-101.hotelnet.local to IPv4 "
            "addresses. In this simulator, discovery uses DNS to find the cast directory."
        ),
    },
    "internet_online": {
        "label": "Simulated Internet link",
        "description": (
            "Controls the fake WAN link. When offline, hotel-internal traffic still works "
            "but simulated Internet pings fail."
        ),
    },
    "lease_hours": {
        "label": "DHCP lease time (hours)",
        "description": (
            "How long a DHCP lease lasts before the client should renew it. Short leases "
            "recover addresses faster; long leases reduce DHCP traffic."
        ),
    },
}


def segment_public(vlan_id: int) -> dict[str, Any]:
    """Return a copy of segment details safe to expose through the API."""
    data = SEGMENTS[vlan_id]
    pool_start = int(data["dhcp_pool_start"].split(".")[-1])
    pool_end = int(data["dhcp_pool_end"].split(".")[-1])
    return {
        **data,
        "vlan_name": data["name"],
        "dhcp_pool": {
            "start": data["dhcp_pool_start"],
            "end": data["dhcp_pool_end"],
            "size": pool_end - pool_start + 1,
        },
    }
