"""Simulated diagnostics and the smart-TV casting checklist.

None of these functions sends real network traffic. They compute results from
the in-memory HotelNet state.
"""

from __future__ import annotations

import uuid
from typing import Any

from . import validators
from .catalog import (
    CAST_DIRECTORY_HOST,
    CAST_DIRECTORY_IP,
    CAST_PORT,
    DNS_SERVER_IP,
    SEGMENTS,
    SIMULATION_NOTE,
    VLAN_NAMES,
    WAN,
    WEAK_SIGNAL_THRESHOLD_DBM,
)
from .models import DeviceState
from .schemas import ApiError, DiagnosticRequest
from .simulator import HotelNetwork, utcnow


def _iso_now() -> str:
    return utcnow().isoformat()


def _check(
    check_id: str,
    step: int,
    title: str,
    what_checked: str,
    status: str,
    why: str,
    likely_cause: str | None = None,
    recommendations: list[str] | None = None,
    code: str = "",
) -> dict[str, Any]:
    return {
        "id": check_id,
        "step": step,
        "title": title,
        "status": status,  # PASS | FAIL | BLOCKED
        "passed": status == "PASS",
        "what_checked": what_checked,
        "why": why,
        "likely_cause": likely_cause,
        "recommendations": recommendations if recommendations is not None else ["No action is needed for this check."],
        "code": code,
    }


def _dedupe(items: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        if item and item not in seen:
            seen.add(item)
            result.append(item)
    return result


# ---------------------------------------------------------------------------
# Core path simulation (Layer 2, IP configuration, VLAN routing, isolation, ports)
# ---------------------------------------------------------------------------


def _port_result(engine: HotelNetwork, target: DeviceState, port: int) -> tuple[bool, str, str, str, list[str]]:
    """Return (ok, code, detail, likely_cause, recommendations) for a TCP port."""
    settings = engine.settings
    if target.type == "tv" and port == CAST_PORT:
        if not settings.cast_port_open:
            return (
                False,
                "PORT_BLOCKED",
                f"TCP port {CAST_PORT} (simulated cast control port) on {target.name} is blocked by the simulated firewall rule.",
                f"The simulated firewall blocks TCP {CAST_PORT} between the phone's VLAN and {target.name}.",
                [
                    f"Check firewall/ACL rules between Guest VLAN 20 and TV VLAN 30.",
                    f"Allow TCP {CAST_PORT} for approved hotel casting traffic.",
                    "Retest discovery, then test the TCP connection and casting again.",
                ],
            )
        return True, "PORT_OPEN", f"{target.name} accepts the simulated TCP connection on port {CAST_PORT} (cast control).", "", []
    if target.type == "tv" and port in (80, 443):
        return True, "PORT_OPEN", f"{target.name} accepts the simulated TCP connection on port {port}.", "", []
    if target.id == "dns-service" and port == 53:
        if settings.dns_enabled:
            return True, "PORT_OPEN", "The DNS Service accepts the simulated TCP/UDP connection on port 53.", "", []
        return (
            False,
            "SERVICE_STOPPED",
            "The DNS Service is disabled, so nothing answers on port 53.",
            "The simulated DNS service is turned off.",
            ["Enable the DNS service in Network Controls.", "Repeat the port check."],
        )
    if target.id == "dhcp-service" and port == 67:
        if settings.dhcp_enabled:
            return True, "PORT_OPEN", "The DHCP Service accepts the simulated connection on port 67.", "", []
        return (
            False,
            "SERVICE_STOPPED",
            "The DHCP Service is disabled, so nothing answers on port 67.",
            "The simulated DHCP service is turned off.",
            ["Enable the DHCP service in Network Controls.", "Repeat the port check."],
        )
    if target.id == "router" and port in (80, 443):
        return True, "PORT_OPEN", f"The Router accepts the simulated TCP connection on port {port} (management web UI).", "", []

    return (
        False,
        "PORT_CLOSED",
        f"No simulated service is listening on TCP port {port} on {target.name}.",
        f"Port {port} is closed on {target.name} in this simulated environment.",
        [
            "Check that the port number is correct for the service you want to test.",
            f"The simulated cast control port for TVs is TCP {CAST_PORT}.",
        ],
    )


def _path(
    engine: HotelNetwork,
    source: DeviceState,
    target: DeviceState,
    *,
    port: int | None = None,
) -> dict[str, Any]:
    """Simulate an IP path between two managed devices. Returns a structured verdict."""
    steps: list[dict[str, str]] = []

    def failed(
        code: str,
        reason: str,
        cause: str,
        recommendations: list[str],
        step: str,
    ) -> dict[str, Any]:
        steps.append({"check": step, "status": "FAIL", "detail": reason})
        return {
            "ok": False,
            "code": code,
            "reason": reason,
            "likely_cause": cause,
            "recommendations": recommendations,
            "steps": steps,
        }

    def ok(step: str, detail: str) -> None:
        steps.append({"check": step, "status": "PASS", "detail": detail})

    # 1. Layer 2 reachability of both endpoints
    if not engine._attached(source):
        _, reason = engine._status_info(source)
        return failed(
            "SOURCE_OFFLINE",
            f"{source.name} is offline ({reason}), so no traffic can leave it.",
            f"{source.name} has no working network connection.",
            [
                f"Restore power and connectivity for {source.name}.",
                "Check its Wi-Fi association or Ethernet cable / access point.",
                "Repeat the test.",
            ],
            "Source connectivity",
        )
    ok("Source connectivity", f"{source.name} has a working simulated network connection.")

    if not engine._attached(target):
        _, reason = engine._status_info(target)
        return failed(
            "TARGET_OFFLINE",
            f"{target.name} is offline ({reason}), so it cannot answer.",
            f"{target.name} has no working network connection.",
            [
                f"Restore power and connectivity for {target.name}.",
                "Check its Ethernet cable, switch port or access point.",
                "Repeat the test.",
            ],
            "Destination connectivity",
        )
    ok("Destination connectivity", f"{target.name} has a working simulated network connection.")

    # 2. IP configuration of both endpoints
    duplicates = engine._duplicate_map()
    source_errors = engine._ip_config_errors(source, duplicates)
    if source_errors:
        return failed(
            "SOURCE_IP_CONFIG",
            f"{source.name} has an invalid IP configuration: {source_errors[0]}",
            source_errors[0],
            [
                f"Inspect the IPv4 settings on {source.name}.",
                "Renew its DHCP lease or correct the static IP address, mask, gateway and DNS.",
                "Repeat the test.",
            ],
            "Source IP configuration",
        )
    ok(
        "Source IP configuration",
        f"{source.name} has a valid configuration ({source.ip_address}/{source.subnet_mask}, gateway {source.default_gateway}).",
    )

    target_errors = engine._ip_config_errors(target, duplicates)
    if target_errors:
        return failed(
            "TARGET_IP_CONFIG",
            f"{target.name} has an invalid IP configuration: {target_errors[0]}",
            target_errors[0],
            [
                f"Inspect the IPv4 settings on {target.name}.",
                "Renew its DHCP lease or correct the static IP address, mask, gateway and DNS.",
                "Repeat the test.",
            ],
            "Destination IP configuration",
        )
    ok(
        "Destination IP configuration",
        f"{target.name} has a valid configuration ({target.ip_address}/{target.subnet_mask}, gateway {target.default_gateway}).",
    )

    # 3. Simulated switching fabric
    if not engine._core_up():
        return failed(
            "INFRA_DOWN",
            "The Core Switch is offline, so traffic cannot cross the hotel network core.",
            "Core Switch power or uplink failure.",
            [
                "Check Core Switch power and its uplinks to the router and access devices.",
                "Restore the Core Switch, then repeat the test.",
            ],
            "Core switching path",
        )
    if (source.type == "tv" or target.type == "tv") and not engine._access_switch_up():
        return failed(
            "INFRA_DOWN",
            "The Access Switch is offline, so the smart-TV VLAN cannot pass traffic.",
            "Access Switch power or uplink failure.",
            [
                "Check Access Switch power and its uplink to the Core Switch.",
                "Restore the Access Switch, then repeat the test.",
            ],
            "Access switching path",
        )
    ok("Switching path", "Core Switch and required access devices are online.")

    router_involved = source.id == "router" or target.id == "router"
    router_target = target.id == "router"

    # 4. Same VLAN / cross-VLAN routing
    source_vlan = source.vlan_id
    target_vlan = target.vlan_id
    if source_vlan not in SEGMENTS or target_vlan not in SEGMENTS:
        return failed(
            "VLAN_INVALID",
            "One of the devices has no valid VLAN assigned.",
            "Invalid VLAN configuration.",
            ["Assign the device to VLAN 10, 20 or 30.", "Repeat the test."],
            "VLAN and routing",
        )

    same_vlan = source_vlan == target_vlan
    if same_vlan:
        ok("VLAN and routing", f"Both endpoints are in VLAN {source_vlan} ({VLAN_NAMES[source_vlan]}).")
    elif router_target:
        # The router is the gateway for every VLAN. Traffic to its own subinterface stays on-link.
        if not engine._router_up():
            return failed(
                "ROUTER_DOWN",
                "The default gateway (Router) is offline.",
                "Router power or uplink failure.",
                ["Restore the Router.", "Repeat the test."],
                "VLAN and routing",
            )
        ok("VLAN and routing", f"{source.name} reaches its default gateway (Router) on-link in VLAN {source_vlan}.")
    else:
        if not engine.settings.inter_vlan_routing:
            return failed(
                "INTER_VLAN_BLOCKED",
                (
                    f"{source.name} is in VLAN {source_vlan} ({VLAN_NAMES[source_vlan]}) and {target.name} is in "
                    f"VLAN {target_vlan} ({VLAN_NAMES[target_vlan]}). Inter-VLAN routing is disabled on the router, "
                    "so traffic cannot move between these segments."
                ),
                "Inter-VLAN routing is disabled.",
                [
                    "Enable inter-VLAN routing on the router (or the approved cast routing rule).",
                    "Confirm the router interfaces for both VLANs are up.",
                    "Repeat the VLAN compatibility check and the ping test.",
                ],
                "VLAN and routing",
            )
        if not engine._router_up():
            return failed(
                "ROUTER_DOWN",
                "The Router is offline, so traffic cannot be routed between VLANs.",
                "Router power or uplink failure.",
                ["Restore the Router.", "Repeat the test."],
                "VLAN and routing",
            )
        ok(
            "VLAN and routing",
            f"VLAN {source_vlan} to VLAN {target_vlan} is routed by the Router (inter-VLAN routing is enabled).",
        )

    # 5. Guest isolation (client isolation applies to Guest VLAN 20)
    isolation_applies = False
    if engine.settings.guest_isolation and not router_involved:
        if source_vlan == 20 and target_vlan == 20:
            isolation_applies = True
            isolation_reason = (
                "Guest isolation (client isolation) is enabled and blocks traffic between devices on Guest VLAN 20."
            )
        elif 20 in (source_vlan, target_vlan):
            isolation_applies = True
            guest = source if source_vlan == 20 else target
            other = target if source_vlan == 20 else source
            isolation_reason = (
                f"Guest isolation is enabled. It blocks traffic between {guest.name} on Guest VLAN 20 and "
                f"{other.name} on VLAN {other.vlan_id} ({VLAN_NAMES[other.vlan_id]})."
            )
        if isolation_applies:
            return failed(
                "GUEST_ISOLATION",
                isolation_reason,
                "Guest isolation blocks guest-to-guest and guest-to-other-VLAN traffic.",
                [
                    "Keep guest isolation enabled for guest privacy.",
                    "If the hotel approves casting, add a narrow exception: allow the mDNS reflector and TCP 8009 only to the TV VLAN.",
                    "In this simulator, disable guest isolation in Network Controls and repeat the test.",
                ],
                "Guest isolation",
            )
    if engine.settings.guest_isolation:
        if not isolation_applies:
            ok("Guest isolation", "Guest isolation is enabled, but it does not apply to this device pair.")
    else:
        ok("Guest isolation", "Guest isolation is disabled.")

    # 6. Optional TCP port check on the destination
    if port is not None:
        port_ok, code, detail, cause, recs = _port_result(engine, target, port)
        if not port_ok:
            return failed(code, detail, cause, recs, f"TCP port {port}")
        ok(f"TCP port {port}", detail)

    detail_ok = f"Simulated path from {source.name} ({source.ip_address}) to {target.name} ({target.ip_address}) is available."
    return {
        "ok": True,
        "code": "PATH_OK",
        "reason": detail_ok,
        "likely_cause": None,
        "recommendations": ["No action is needed. The simulated path is working."],
        "steps": steps,
    }


# ---------------------------------------------------------------------------
# Ping / Internet simulation
# ---------------------------------------------------------------------------


def _sim_id() -> str:
    return uuid.uuid4().hex[:12]


def _ping_core(
    engine: HotelNetwork,
    source_id: str,
    destination_id: str | None,
    target_ip: str | None,
) -> dict[str, Any]:
    source = engine.get_device_state(source_id)
    sent = 4

    if not destination_id and not target_ip:
        raise ApiError(
            422,
            "TARGET_REQUIRED",
            "Choose a destination device or enter a target IP address for the simulated ping.",
            fields={"destination_id": "Provide destination_id or target_ip."},
        )

    def base(target: str, checked: str) -> dict[str, Any]:
        return {
            "title": f"Ping: {source.name} -> {target}",
            "source_id": source.id,
            "destination_id": destination_id,
            "target": target,
            "target_ip": target_ip,
            "what_checked": checked,
            "passed": False,
            "why": "",
            "likely_cause": None,
            "recommendations": [],
            "details": {},
        }

    def finish(
        payload: dict[str, Any],
        passed: bool,
        why: str,
        steps: list[dict[str, str]],
        *,
        cause: str | None = None,
        recommendations: list[str] | None = None,
        rtt: int | None = None,
        extra: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        payload["passed"] = passed
        payload["why"] = why
        payload["likely_cause"] = cause
        payload["recommendations"] = recommendations if recommendations is not None else ["No action is needed."]
        payload["details"] = {
            "packets_sent": sent,
            "packets_received": sent if passed else 0,
            "packet_loss_percent": 0 if passed else 100,
            "rtt_ms": rtt if passed else None,
            "source_id": source.id,
            "source_name": source.name,
            "destination_id": destination_id,
            "target_ip": payload.get("target_ip"),
            "checks": steps,
            "simulated": True,
            **(extra or {}),
        }
        return payload

    internet_targets = {WAN["internet_host_ip"], WAN["public_dns_ip"]}

    if destination_id:
        target = engine.get_device_state(destination_id)
        payload = base(f"{target.name} ({target.ip_address or 'no IP'})", f"Simulate four ICMP echo requests from {source.name} to {target.name}.")
        payload["destination_id"] = target.id
        payload["target_ip"] = target.ip_address
        path = _path(engine, source, target)
        if path["ok"]:
            rtt = 12 + (sum(ord(c) for c in source.id + target.id) % 9)
            why = (
                f"Simulated ping succeeded: {sent} of {sent} replies from {target.name} ({target.ip_address}); "
                f"average round-trip {rtt} ms (simulated)."
            )
            return finish(payload, True, why, path["steps"], rtt=rtt)
        return finish(payload, False, path["reason"], path["steps"], cause=path["likely_cause"], recommendations=path["recommendations"])

    ip_text = (target_ip or "").strip()
    if validators.parse_ipv4(ip_text) is None:
        payload = base(ip_text, f"Simulate four ICMP echo requests from {source.name} to {ip_text}.")
        return finish(
            payload,
            False,
            f"'{ip_text}' is not a valid IPv4 address.",
            [{"check": "Target address", "status": "FAIL", "detail": "Invalid IPv4 address."}],
            cause="The target is not a valid IPv4 address.",
            recommendations=["Enter a valid IPv4 address such as 10.10.30.101.", "Or select a destination device."],
        )

    if ip_text in internet_targets:
        payload = base(ip_text, f"Simulate four ICMP echo requests from {source.name} to {ip_text} through the fake Internet.")
        payload["target_ip"] = ip_text
        steps: list[dict[str, str]] = []
        if not engine._attached(source):
            _, reason = engine._status_info(source)
            steps.append({"check": "Source connectivity", "status": "FAIL", "detail": reason})
            return finish(
                payload,
                False,
                f"{source.name} is offline ({reason}), so it cannot reach the simulated Internet.",
                steps,
                cause=f"{source.name} has no working network connection.",
                recommendations=[f"Restore connectivity for {source.name}.", "Repeat the test."],
            )
        steps.append({"check": "Source connectivity", "status": "PASS", "detail": f"{source.name} is online."})
        errors = engine._ip_config_errors(source)
        if errors:
            steps.append({"check": "Source IP configuration", "status": "FAIL", "detail": errors[0]})
            return finish(
                payload,
                False,
                f"{source.name} cannot reach the simulated Internet: {errors[0]}",
                steps,
                cause=errors[0],
                recommendations=["Correct the IP configuration on the source device.", "Repeat the test."],
            )
        steps.append({"check": "Source IP configuration", "status": "PASS", "detail": "Valid IP, mask, gateway and DNS."})
        if not engine._core_up():
            steps.append({"check": "Core Switch", "status": "FAIL", "detail": "Core Switch is offline."})
            return finish(
                payload,
                False,
                "The Core Switch is offline, so traffic cannot reach the Router.",
                steps,
                cause="Core Switch power or uplink failure.",
                recommendations=["Restore the Core Switch.", "Repeat the test."],
            )
        steps.append({"check": "Core Switch", "status": "PASS", "detail": "Core Switch is online."})
        if not engine._router_up():
            steps.append({"check": "Default gateway", "status": "FAIL", "detail": "Router is offline."})
            return finish(
                payload,
                False,
                "The default gateway (Router) is offline, so the simulated Internet cannot be reached.",
                steps,
                cause="Router power or uplink failure.",
                recommendations=["Restore the Router.", "Repeat the test."],
            )
        steps.append({"check": "Default gateway", "status": "PASS", "detail": "Router is online and performs simulated NAT."})
        if not engine.settings.internet_online:
            steps.append({"check": "WAN link", "status": "FAIL", "detail": "Simulated Internet link is offline."})
            return finish(
                payload,
                False,
                "The simulated Internet link is offline. Hotel-internal traffic still works.",
                steps,
                cause="The simulated WAN link is turned off.",
                recommendations=["Restore the simulated Internet link in Network Controls.", "Repeat the test."],
            )
        steps.append({"check": "WAN link", "status": "PASS", "detail": "Simulated NAT translated the private source address to the WAN address."})
        rtt = 22 + (sum(ord(c) for c in ip_text) % 7)
        return finish(
            payload,
            True,
            f"Simulated ping succeeded: {sent} of {sent} replies from {ip_text} (fake Internet); average round-trip {rtt} ms.",
            steps,
            rtt=rtt,
        )

    # Managed device by IP address?
    target_match = next((d for d in engine.devices.values() if d.ip_address == ip_text), None)
    if target_match is None:
        payload = base(ip_text, f"Simulate four ICMP echo requests from {source.name} to {ip_text}.")
        payload["target_ip"] = ip_text
        hint = ""
        if ip_text.endswith(".254"):
            hint = f" VLAN 30 devices should use the router address {SEGMENTS[30]['gateway']} as their gateway."
        return finish(
            payload,
            False,
            f"No simulated device has IP address {ip_text}. The echo requests time out." + hint,
            [{"check": "Target address", "status": "FAIL", "detail": f"No simulated device owns {ip_text}."}],
            cause=f"IP address {ip_text} is not assigned to any simulated device.",
            recommendations=[
                "Check the target IP address for typos.",
                "Inspect the destination device's IP configuration or run a DNS lookup.",
                "Confirm the destination is online.",
            ],
        )

    payload = base(f"{target_match.name} ({target_match.ip_address})", f"Simulate four ICMP echo requests from {source.name} to {target_match.name}.")
    payload["destination_id"] = target_match.id
    payload["target_ip"] = target_match.ip_address
    path = _path(engine, source, target_match)
    if path["ok"]:
        rtt = 12 + (sum(ord(c) for c in source.id + target_match.id) % 9)
        why = (
            f"Simulated ping succeeded: {sent} of {sent} replies from {target_match.name} ({target_match.ip_address}); "
            f"average round-trip {rtt} ms (simulated)."
        )
        return finish(payload, True, why, path["steps"], rtt=rtt)
    return finish(payload, False, path["reason"], path["steps"], cause=path["likely_cause"], recommendations=path["recommendations"])


# ---------------------------------------------------------------------------
# IP configuration inspection
# ---------------------------------------------------------------------------


def _ip_config_core(engine: HotelNetwork, device_id: str) -> dict[str, Any]:
    device = engine.get_device_state(device_id)
    duplicates = engine._duplicate_map()
    status, status_reason = engine._status_info(device, duplicates)
    errors = engine._ip_config_errors(device, duplicates)
    attached = engine._attached(device)

    raw = validators.validate_device_ipv4(
        ip_address=device.ip_address,
        subnet_mask=device.subnet_mask,
        default_gateway=device.default_gateway,
        dns_server=device.dns_server,
        vlan_id=device.vlan_id,
        is_router=device.type == "router",
        device_type=device.type,
    )
    prefix = validators.mask_to_prefix(device.subnet_mask)
    details = {
        "device_id": device.id,
        "device_name": device.name,
        "ip_address": device.ip_address,
        "subnet_mask": device.subnet_mask,
        "prefix_length": prefix,
        "default_gateway": device.default_gateway,
        "dns_server": device.dns_server,
        "mac_address": device.mac_address,
        "vlan_id": device.vlan_id,
        "vlan_name": VLAN_NAMES.get(device.vlan_id) if device.vlan_id else None,
        "ip_mode": device.ip_mode,
        "lease": device.dhcp_lease.model_dump(mode="json") if device.dhcp_lease else None,
        "connection_status": status,
        "status_reason": status_reason,
        "errors": errors,
        "warnings": raw["warnings"],
        "subnet": raw["network"],
        "simulated": True,
    }
    what = (
        f"Inspect IPv4 settings on {device.name}: address, subnet mask, default gateway, DNS server, "
        "VLAN placement and address uniqueness."
    )
    title = f"IP configuration inspection: {device.name}"

    if not attached:
        return {
            "title": title,
            "source_id": device.id,
            "destination_id": None,
            "target": device.name,
            "what_checked": what,
            "passed": False,
            "why": (
                f"{device.name} is offline ({status_reason}), so its IP configuration cannot be used. "
                + (f"Configuration problem: {errors[0]}" if errors else "The stored address settings are valid but inactive.")
            ),
            "likely_cause": f"{device.name} has no working network connection.",
            "recommendations": [
                f"Restore power and network connectivity for {device.name} first.",
                "Then repeat the IP configuration inspection.",
            ],
            "details": details,
        }

    if errors:
        first = errors[0]
        if "No IP address" in first:
            cause = "The device has no IP address. DHCP did not complete or no static address is configured."
            recs = [
                "Check that the DHCP service is enabled and reachable from this VLAN.",
                "Renew the DHCP lease, or configure a valid static address for the device's VLAN.",
                "Repeat the IP configuration inspection.",
            ]
        elif "Duplicate" in first:
            cause = "Duplicate IP address: two active devices are using the same address."
            recs = [
                "Identify both devices that share the address.",
                "Remove the duplicate static address or renew DHCP on the affected client.",
                "Confirm the address is unique, then repeat the inspection.",
            ]
        elif "gateway" in first.lower() or "subnet mask" in first.lower():
            cause = "The subnet mask and/or default gateway is incorrect for this VLAN."
            recs = [
                f"Set the subnet mask to {raw['network']['cidr'].split('/')[-1] if False else '255.255.255.0'} (/24) for the VLAN.",
                f"Set the default gateway to the VLAN router address (for example {SEGMENTS[20]['gateway']} for VLAN 20).",
                "Repeat the IP configuration inspection and the gateway check.",
            ]
        else:
            cause = first
            recs = [
                "Correct the highlighted IPv4 setting.",
                f"Management uses 10.10.10.0/24, Guest uses 10.10.20.0/24 and TV uses 10.10.30.0/24.",
                "Repeat the inspection.",
            ]
        return {
            "title": title,
            "source_id": device.id,
            "destination_id": None,
            "target": device.name,
            "what_checked": what,
            "passed": False,
            "why": f"{device.name} has an invalid IP configuration: " + " ".join(errors),
            "likely_cause": cause,
            "recommendations": recs,
            "details": details,
        }

    prefix_text = f"/{prefix}" if prefix is not None else ""
    return {
        "title": title,
        "source_id": device.id,
        "destination_id": None,
        "target": device.name,
        "what_checked": what,
        "passed": True,
        "why": (
            f"{device.name} has a valid IPv4 configuration: {device.ip_address}{prefix_text} "
            f"(mask {device.subnet_mask}), gateway {device.default_gateway}, DNS {device.dns_server}, "
            f"VLAN {device.vlan_id} ({VLAN_NAMES.get(device.vlan_id)}). The address is unique among active devices."
        ),
        "likely_cause": None,
        "recommendations": ["No action is needed. Continue with the next diagnostic step."],
        "details": details,
    }


# ---------------------------------------------------------------------------
# Gateway check
# ---------------------------------------------------------------------------


def _gateway_core(engine: HotelNetwork, source_id: str) -> dict[str, Any]:
    source = engine.get_device_state(source_id)
    segment = SEGMENTS.get(source.vlan_id or -1)
    expected = segment["gateway"] if segment else None
    details = {
        "device_id": source.id,
        "configured_gateway": source.default_gateway,
        "expected_gateway": expected,
        "tested_ip": source.default_gateway,
        "vlan_id": source.vlan_id,
        "vlan_name": VLAN_NAMES.get(source.vlan_id) if source.vlan_id else None,
        "simulated": True,
    }
    title = f"Gateway connectivity check: {source.name}"
    what = f"Check whether {source.name} can reach its configured default gateway (the VLAN router address)."

    def result(
        passed: bool,
        why: str,
        cause: str | None = None,
        recs: list[str] | None = None,
        extra: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        return {
            "title": title,
            "source_id": source.id,
            "destination_id": None,
            "target": expected or "default gateway",
            "what_checked": what,
            "passed": passed,
            "why": why,
            "likely_cause": cause,
            "recommendations": recs if recs is not None else ["No action is needed."],
            "details": {**details, **(extra or {})},
        }

    if source.type == "router":
        if engine._attached(source):
            return result(
                True,
                f"The Router ({source.ip_address}) is the default gateway for VLANs 10, 20 and 30. It is online, so the gateway check passes.",
                extra={"rtt_ms": 1},
            )
        return result(
            False,
            "The Router is offline; it cannot act as the default gateway.",
            "Router power or uplink failure.",
            ["Restore the Router.", "Repeat the gateway check."],
        )

    if not engine._attached(source):
        _, reason = engine._status_info(source)
        return result(
            False,
            f"{source.name} is offline ({reason}), so it cannot reach any gateway.",
            f"{source.name} has no working network connection.",
            [f"Restore connectivity for {source.name}.", "Repeat the gateway check."],
        )

    gw = source.default_gateway
    if not gw or validators.parse_ipv4(gw) is None:
        return result(
            False,
            f"{source.name} has no valid default gateway configured.",
            "The default gateway is missing or not a valid IPv4 address.",
            [f"Set the default gateway to {expected} (VLAN {source.vlan_id} router).", "Repeat the gateway check."],
        )

    mask_ok = validators.is_valid_subnet_mask(source.subnet_mask)
    if mask_ok and not validators.same_subnet(source.ip_address or "", gw, source.subnet_mask):
        return result(
            False,
            (
                f"Default gateway {gw} is outside {source.name}'s subnet. With IP {source.ip_address} and mask "
                f"{source.subnet_mask}, the host cannot reach {gw} directly."
            ),
            "The subnet mask and/or the default gateway is wrong for this VLAN.",
            [
                f"Set the subnet mask to 255.255.255.0 (/24) and the gateway to {expected}.",
                "Alternatively, choose a gateway inside the phone's subnet.",
                "Repeat the gateway check.",
            ],
        )

    if not mask_ok:
        return result(
            False,
            f"{source.name} has an invalid subnet mask ({source.subnet_mask}), so the gateway cannot be reached.",
            "The subnet mask is not valid.",
            ["Set the subnet mask to 255.255.255.0 (/24).", "Repeat the gateway check."],
        )

    router = engine.devices["router"]
    if str(gw) != (expected or ""):
        if not engine._router_up():
            return result(
                False,
                f"Default gateway {gw} did not answer. The Router is also offline.",
                "The configured gateway is wrong and the Router is offline.",
                [f"Restore the Router and set the gateway to {expected}.", "Repeat the gateway check."],
            )
        return result(
            False,
            (
                f"Default gateway {gw} is inside the subnet, but no router answers at that address. "
                f"The gateway for VLAN {source.vlan_id} ({VLAN_NAMES.get(source.vlan_id)}) is {expected}."
            ),
            f"The default gateway is set to {gw} instead of the router address {expected}.",
            [
                f"Set the default gateway on {source.name} to {expected}.",
                "Keep the IP address and subnet mask unchanged if they are correct.",
                "Repeat the gateway check and the casting test.",
            ],
        )

    errors = engine._ip_config_errors(source)
    if errors:
        return result(
            False,
            f"{source.name} cannot use the gateway yet: {errors[0]}",
            errors[0],
            ["Correct the IP configuration on the source device.", "Repeat the gateway check."],
        )

    if not engine._router_up():
        return result(
            False,
            f"Gateway {gw} did not answer because the Router is offline.",
            "Router power or uplink failure.",
            ["Restore the Router power and uplinks.", "Repeat the gateway check."],
        )

    rtt = 2 + (sum(ord(c) for c in source.id) % 3)
    return result(
        True,
        f"{source.name} reached its default gateway {gw} (Router, VLAN {source.vlan_id}). Simulated reply in {rtt} ms.",
        extra={"rtt_ms": rtt, "router_online": True},
    )


# ---------------------------------------------------------------------------
# Casting checklist building blocks
# ---------------------------------------------------------------------------


def _phone_wifi_check(engine: HotelNetwork, phone: DeviceState) -> dict[str, Any]:
    title = "Phone connected to Wi-Fi"
    what = "Phone is associated with a simulated Wi-Fi network and has usable simulated signal strength."
    step = 1

    if not phone.powered_on:
        return _check(
            "phone_wifi", step, title, what, "FAIL",
            f"{phone.name} is powered off.",
            "The phone has no power.",
            [f"Power on {phone.name}.", "Reconnect it to HotelNet-Guest and repeat the casting check."],
            code="PHONE_POWERED_OFF",
        )

    failure = phone.last_failure or "Not connected"
    ap = engine.devices.get(phone.ap_id or "")

    if not phone.wifi_connected:
        if "password" in failure.lower():
            cause = f"{phone.name} was rejected by the access point because of an incorrect Wi-Fi password."
            recs = [
                f"Enter the correct password for HotelNet-Guest ('sunrise2026' in this simulation).",
                "On a real phone, forget the network and join it again.",
                "Reconnect the phone, confirm it gets a Guest VLAN address, then repeat the casting check.",
            ]
            detail = f"{phone.name} is not connected to Wi-Fi. Last failure: incorrect Wi-Fi password."
        elif "access point" in failure.lower():
            cause = "The access point serving this phone is unavailable."
            recs = [
                "Check the access point's power and its uplink to the Core Switch.",
                "Restore the access point, or reconnect the phone to an access point that is online.",
                "Repeat the casting check.",
            ]
            detail = (
                f"{phone.name} is not connected to Wi-Fi: its access point "
                f"({ap.name if ap else 'unknown'}) is unavailable."
            )
        else:
            cause = "The phone is disconnected from Wi-Fi."
            recs = [
                "Reconnect the phone to HotelNet-Guest.",
                "Confirm it receives a valid Guest VLAN IP address.",
                "Repeat the casting check.",
            ]
            detail = f"{phone.name} is not connected to Wi-Fi ({failure})."
        return _check("phone_wifi", step, title, what, "FAIL", detail, cause, recs, code="PHONE_WIFI_NOT_CONNECTED")

    if ap is None or ap.type != "access_point" or not engine._ap_up(ap.id):
        name = ap.name if ap else "its access point"
        return _check(
            "phone_wifi", step, title, what, "FAIL",
            f"{phone.name} is associated with {name}, but that access point is unavailable.",
            "The access point serving this phone is offline or disconnected from the Core Switch.",
            [
                "Check access point power and its uplink to the Core Switch.",
                "Restore the access point, or reconnect the phone to an online access point.",
                "Repeat the casting check.",
            ],
            code="AP_UNAVAILABLE",
        )

    signal = phone.signal_strength
    if signal is not None and signal < WEAK_SIGNAL_THRESHOLD_DBM:
        threshold = WEAK_SIGNAL_THRESHOLD_DBM
        return _check(
            "phone_wifi", step, title, what, "FAIL",
            (
                f"{phone.name} is connected to {phone.ssid} through {ap.name} on {phone.band}, but the simulated "
                f"signal is {signal} dBm. Reliable casting needs {threshold} dBm or stronger."
            ),
            "Weak simulated Wi-Fi signal.",
            [
                "Move closer to the access point or remove obstructions.",
                "Reconnect using a stronger access point or band (for example 5 GHz near the AP).",
                "In this simulator, raise the phone's simulated signal or reconnect it to a closer AP, then repeat the test.",
            ],
            code="WEAK_SIGNAL",
        )

    return _check(
        "phone_wifi", step, title, what, "PASS",
        f"{phone.name} is connected to {phone.ssid} via {ap.name} on {phone.band} at {signal} dBm (simulated).",
        code="OK",
    )


def _tv_powered_check(tv: DeviceState) -> dict[str, Any]:
    title = "Smart TV powered on"
    what = "The smart TV has power."
    if not tv.powered_on:
        return _check(
            "tv_powered", 2, title, what, "FAIL",
            f"{tv.name} is powered off.",
            "The TV has no power.",
            [
                f"Power on {tv.name} with the remote or check the power outlet.",
                "Repeat the casting check once the TV has booted.",
            ],
            code="TV_POWERED_OFF",
        )
    return _check("tv_powered", 2, title, what, "PASS", f"{tv.name} is powered on.", code="OK")


def _tv_network_check(engine: HotelNetwork, tv: DeviceState) -> dict[str, Any]:
    title = "Smart TV connected to network"
    what = "The TV has a working Ethernet link to the Access Switch on the TV VLAN."
    if not tv.powered_on:
        return _check(
            "tv_network", 3, title, what, "FAIL",
            f"{tv.name} is powered off, so its network interface is not active.",
            "The TV has no power.",
            [
                f"Power on {tv.name} first.",
                "Then check its Ethernet link and repeat the casting check.",
            ],
            code="TV_POWERED_OFF",
        )
    if not tv.network_connected:
        label = tv.last_failure or "Disconnected from network"
        return _check(
            "tv_network", 3, title, what, "FAIL",
            f"{tv.name} is not connected to the network ({label}).",
            f"The Ethernet link between {tv.name} and the Access Switch is down.",
            [
                f"Check the Ethernet cable at the back of {tv.name} and at the Access Switch port.",
                "Reseat the cable or try a known-good switch port.",
                "In this simulator, reconnect the TV to the network and repeat the casting check.",
            ],
            code="TV_NETWORK_DOWN",
        )
    if not engine._access_switch_up():
        return _check(
            "tv_network", 3, title, what, "FAIL",
            f"{tv.name} has a cable connected, but the Access Switch is offline.",
            "Access Switch power or uplink failure.",
            [
                "Check the Access Switch power and its uplink to the Core Switch.",
                "Restore the Access Switch and repeat the casting check.",
            ],
            code="ACCESS_SWITCH_DOWN",
        )
    return _check(
        "tv_network", 3, title, what, "PASS",
        f"{tv.name} is connected by Ethernet to the Access Switch on VLAN 30.",
        code="OK",
    )


def _ip_check(
    engine: HotelNetwork,
    device: DeviceState,
    check_id: str,
    step: int,
    title: str,
    duplicates: dict[str, list[DeviceState]],
) -> dict[str, Any]:
    what = (
        f"Inspect {device.name}'s IP address, subnet mask, default gateway, DNS server, VLAN placement "
        "and address uniqueness."
    )
    errors = engine._ip_config_errors(device, duplicates)
    if not errors:
        prefix = validators.mask_to_prefix(device.subnet_mask)
        return _check(
            check_id, step, title, what, "PASS",
            (
                f"{device.name} has a valid configuration: {device.ip_address}/{prefix} "
                f"(mask {device.subnet_mask}), gateway {device.default_gateway}, DNS {device.dns_server}, "
                f"VLAN {device.vlan_id} ({VLAN_NAMES.get(device.vlan_id)}). The address is unique."
            ),
            code="OK",
        )

    first = errors[0]
    if "No IP address" in first:
        cause = "The device has no IP address because DHCP did not complete."
        recs = [
            "Check that the DHCP service is enabled and reachable.",
            f"Renew the DHCP lease for {device.name}, or assign a valid static address for VLAN {device.vlan_id}.",
            "Repeat the casting check.",
        ]
    elif "Duplicate" in first:
        cause = "Duplicate IP address: two active devices use the same address."
        recs = [
            "Identify both devices that share the address.",
            f"Remove the duplicate static address from {device.name} or renew its DHCP lease.",
            "Confirm the address is unique, then repeat the casting check.",
        ]
    elif "gateway" in first.lower():
        cause = "The default gateway or subnet mask is wrong for this device's VLAN."
        recs = [
            f"Set the default gateway for VLAN {device.vlan_id} to {SEGMENTS[device.vlan_id]['gateway']}.",
            f"Set the subnet mask to 255.255.255.0 (/24).",
            "Repeat the IP configuration inspection and the casting check.",
        ]
    elif "subnet mask" in first.lower():
        cause = "The subnet mask is wrong for this device's VLAN."
        recs = [
            "Set the subnet mask to 255.255.255.0 (/24), matching the VLAN subnet.",
            f"Confirm the IP address belongs to VLAN {device.vlan_id} ({SEGMENTS[device.vlan_id]['cidr']}).",
            "Repeat the casting check.",
        ]
    else:
        cause = first
        recs = [
            f"Correct the IP configuration on {device.name}.",
            "Renew the DHCP lease or enter valid static settings.",
            "Repeat the casting check.",
        ]

    return _check(
        check_id, step, title, what, "FAIL",
        f"{device.name} has an invalid IP configuration: " + " ".join(errors),
        cause, recs, code="INVALID_IP_CONFIG",
    )


def _vlan_check(engine: HotelNetwork, source: DeviceState, target: DeviceState) -> dict[str, Any]:
    check_id, step, title = "vlan_compatibility", 6, "Compatible network segments (VLANs)"
    what = "Compare the VLANs of both devices and check whether routing between them is possible."
    if source.vlan_id not in SEGMENTS or target.vlan_id not in SEGMENTS:
        return _check(
            check_id, step, title, what, "FAIL",
            "One of the devices has no valid VLAN.",
            "Invalid VLAN assignment.",
            ["Assign both devices to VLAN 10, 20 or 30 and repeat the check."],
            code="VLAN_INVALID",
        )

    if source.vlan_id == target.vlan_id:
        return _check(
            check_id, step, title, what, "PASS",
            (
                f"{source.name} and {target.name} are both in VLAN {source.vlan_id} "
                f"({VLAN_NAMES[source.vlan_id]}, {SEGMENTS[source.vlan_id]['cidr']}), so they are in the same Layer 2 segment."
            ),
            code="SAME_VLAN",
        )

    if not engine.settings.inter_vlan_routing:
        return _check(
            check_id, step, title, what, "FAIL",
            (
                f"Inter-VLAN routing is disabled. {source.name} is in VLAN {source.vlan_id} "
                f"({VLAN_NAMES[source.vlan_id]}) and {target.name} is in VLAN {target.vlan_id} "
                f"({VLAN_NAMES[target.vlan_id]}). Different VLANs need the router to forward traffic between them."
            ),
            "Inter-VLAN routing is disabled.",
            [
                "Enable inter-VLAN routing on the router (or the approved cast routing rule).",
                "Confirm the router interfaces for VLAN 20 and VLAN 30 are up.",
                "Repeat the VLAN compatibility check, then the casting check.",
            ],
            code="INTER_VLAN_BLOCKED",
        )

    if not engine._router_up():
        return _check(
            check_id, step, title, what, "FAIL",
            "The devices are in different VLANs, but the Router is offline, so inter-VLAN traffic cannot be forwarded.",
            "Router power or uplink failure.",
            ["Restore the Router.", "Repeat the VLAN compatibility check."],
            code="ROUTER_DOWN",
        )

    return _check(
        check_id, step, title, what, "PASS",
        (
            f"{source.name} (VLAN {source.vlan_id}, {VLAN_NAMES[source.vlan_id]}) and {target.name} "
            f"(VLAN {target.vlan_id}, {VLAN_NAMES[target.vlan_id]}) are in different VLANs, and inter-VLAN routing "
            "is enabled on the router."
        ),
        code="ROUTED",
    )


def _isolation_check(engine: HotelNetwork, source: DeviceState, target: DeviceState) -> dict[str, Any]:
    check_id, step, title = "guest_isolation", 7, "Guest isolation permits cast traffic"
    what = "Check whether simulated guest isolation blocks traffic between the phone and the TV."
    if not engine.settings.guest_isolation:
        return _check(
            check_id, step, title, what, "PASS",
            "Guest isolation is disabled, so it does not block cast traffic.",
            code="DISABLED",
        )

    if source.vlan_id == 20 and target.vlan_id == 20:
        return _check(
            check_id, step, title, what, "FAIL",
            "Guest isolation (client isolation) is enabled and blocks traffic between devices on Guest VLAN 20.",
            "Guest isolation is enabled.",
            [
                "Keep guest isolation enabled for guest privacy.",
                "For approved casting, use a narrow exception (mDNS reflector and TCP 8009) instead of opening all guest traffic.",
                "In this simulator, disable guest isolation in Network Controls and repeat the casting check.",
            ],
            code="GUEST_ISOLATION",
        )
    if source.vlan_id == 20 or target.vlan_id == 20:
        guest = source if source.vlan_id == 20 else target
        other = target if source.vlan_id == 20 else source
        return _check(
            check_id, step, title, what, "FAIL",
            (
                f"Guest isolation is enabled. It blocks traffic between Guest VLAN 20 ({guest.name}) and "
                f"VLAN {other.vlan_id} ({other.name}, {VLAN_NAMES.get(other.vlan_id)}), so the phone cannot reach the TV."
            ),
            "Guest isolation is enabled.",
            [
                "Keep guest isolation enabled for guest privacy.",
                "If the hotel approves casting, apply a narrow exception: enable the mDNS reflector and allow only TCP 8009 to the TV VLAN.",
                "In this simulator, disable guest isolation in Network Controls and repeat the casting check.",
            ],
            code="GUEST_ISOLATION",
        )
    return _check(
        check_id, step, title, what, "PASS",
        "Guest isolation is enabled, but neither device is on the Guest VLAN, so it does not block this path.",
        code="NOT_APPLICABLE",
    )


def _discovery_core(engine: HotelNetwork, phone: DeviceState, tv: DeviceState) -> dict[str, Any]:
    """Discovery-specific checks. Assumes checklist checks 1-7 already pass."""
    settings = engine.settings

    if not settings.dns_enabled:
        return {
            "status": "blocked",
            "code": "DNS_SERVICE_DISABLED",
            "detail": (
                f"Discovery could not start: the phone cannot resolve the simulated cast directory "
                f"({CAST_DIRECTORY_HOST}) because the DNS service is disabled."
            ),
            "likely_cause": "The simulated DNS service is disabled.",
            "recommendations": [
                "Check the DNS service and enable it in Network Controls.",
                f"Confirm the phone uses DNS server {DNS_SERVER_IP}.",
                f"Run a DNS lookup for {CAST_DIRECTORY_HOST}, then repeat the casting check.",
            ],
        }

    dns_result = engine.dns_lookup(phone.id, CAST_DIRECTORY_HOST, record=False)
    if not dns_result["passed"]:
        return {
            "status": "blocked",
            "code": "DISCOVERY_DNS_FAILED",
            "detail": (
                f"Discovery could not start: {phone.name} could not resolve {CAST_DIRECTORY_HOST} via DNS. "
                f"{dns_result['message']}"
            ),
            "likely_cause": dns_result["likely_cause"] or "The phone cannot resolve the cast discovery directory name.",
            "recommendations": dns_result["recommendations"]
            or ["Check DNS service and the phone's DNS server setting.", "Repeat the DNS lookup and casting check."],
        }

    if not settings.mdns_enabled:
        return {
            "status": "not_found",
            "code": "MDNS_DISABLED",
            "detail": (
                f"{tv.name} was not found: the simulated mDNS discovery service is disabled, so the TV does not "
                "answer discovery probes."
            ),
            "likely_cause": "The simulated mDNS discovery service is disabled.",
            "recommendations": [
                "Enable the simulated mDNS discovery service in Network Controls.",
                "Confirm the TV's discovery responder is enabled.",
                "Repeat the casting check.",
            ],
        }

    if phone.vlan_id != tv.vlan_id and settings.allow_cross_vlan_cast is False:
        return {
            "status": "blocked",
            "code": "CROSS_VLAN_CAST_DISABLED",
            "detail": (
                f"{phone.name} (VLAN {phone.vlan_id}) and {tv.name} (VLAN {tv.vlan_id}) are in different VLANs, "
                "and the approved cross-VLAN cast discovery rule (mDNS reflector) is disabled."
            ),
            "likely_cause": "Cross-VLAN cast discovery is disabled.",
            "recommendations": [
                "If the hotel approves casting, enable the cross-VLAN casting rule (mDNS reflector) between Guest VLAN 20 and TV VLAN 30.",
                "Confirm inter-VLAN routing is enabled so the two VLANs can communicate.",
                "Repeat the discovery check and casting check.",
            ],
        }

    if not tv.discovery_enabled:
        return {
            "status": "not_found",
            "code": "TV_DISCOVERY_DISABLED",
            "detail": (
                f"{tv.name} is online, but its cast discovery responder is disabled, so it does not advertise itself "
                "to the simulated discovery service."
            ),
            "likely_cause": f"The cast discovery responder on {tv.name} is disabled.",
            "recommendations": [
                f"Enable the discovery responder on {tv.name} (restart the TV or casting service).",
                "Confirm the TV is on the TV VLAN and has a valid IP address.",
                "Repeat the casting check.",
            ],
        }

    return {
        "status": "found",
        "code": "TV_DISCOVERED",
        "detail": (
            f"{tv.name} was found at {tv.ip_address} through the simulated discovery service "
            f"(directory {CAST_DIRECTORY_HOST} -> {CAST_DIRECTORY_IP} resolved via DNS"
            + (", with the cross-VLAN mDNS reflector rule active)." if phone.vlan_id != tv.vlan_id else ").")
        ),
        "likely_cause": None,
        "recommendations": ["No action is needed. The simulated discovery service found the TV."],
    }


def _blocked_discovery_check(
    prior_checks: list[dict[str, Any]],
) -> dict[str, Any]:
    bad = [c for c in prior_checks if c["status"] != "PASS"]
    names = "; ".join(f"{c['title']} ({c['status']})" for c in bad)
    first = bad[0]
    return _check(
        "discovery", 8, "Device discovery finds the TV",
        "Simulated mDNS/cast discovery and DNS-SD directory lookup from the phone to the TV.",
        "BLOCKED",
        f"Discovery cannot run because an earlier check did not pass: {names}.",
        f"Blocked by an earlier failure: {first['title']}.",
        [
            "Resolve the earlier failed check(s) first.",
            "Then repeat the casting check so discovery can be tested again.",
        ],
        code="BLOCKED_BY_PREREQUISITE",
    )


def _discovery_check_from_core(core: dict[str, Any]) -> dict[str, Any]:
    what = (
        f"Simulated mDNS discovery and DNS-SD lookup of the cast directory ({CAST_DIRECTORY_HOST}) "
        f"for the TV's cast service."
    )
    status_map = {"found": "PASS", "not_found": "FAIL", "blocked": "BLOCKED"}
    status = status_map[core["status"]]
    title = "Device discovery finds the TV" if status != "FAIL" else "Device discovery finds the TV"
    if status == "BLOCKED":
        title = "Device discovery service"
    return _check(
        "discovery", 8, title, what, status, core["detail"],
        core["likely_cause"] if status != "PASS" else None,
        core["recommendations"],
        code=core["code"],
    )


# ---------------------------------------------------------------------------
# Casting diagnostic (nine checks)
# ---------------------------------------------------------------------------


def run_casting(engine: HotelNetwork, phone_id: str, tv_id: str, *, record: bool = True) -> dict[str, Any]:
    phone = engine.get_device_state(phone_id)
    tv = engine.get_device_state(tv_id)
    if phone.type != "phone":
        raise ApiError(
            400,
            "INVALID_DEVICE_TYPE",
            f"{phone.name} is not a guest phone. The casting source must be a guest phone.",
            fields={"phone_id": "Choose a guest phone."},
        )
    if tv.type != "tv":
        raise ApiError(
            400,
            "INVALID_DEVICE_TYPE",
            f"{tv.name} is not a smart TV. The casting destination must be a smart TV.",
            fields={"tv_id": "Choose a smart TV."},
        )

    duplicates = engine._duplicate_map()
    checks: list[dict[str, Any]] = []
    checks.append(_phone_wifi_check(engine, phone))
    checks.append(_tv_powered_check(tv))
    checks.append(_tv_network_check(engine, tv))
    checks.append(_ip_check(engine, phone, "phone_ip", 4, "Phone has a valid IP address", duplicates))
    checks.append(_ip_check(engine, tv, "tv_ip", 5, "Smart TV has a valid IP address", duplicates))
    checks.append(_vlan_check(engine, phone, tv))
    checks.append(_isolation_check(engine, phone, tv))

    prior = checks[:7]
    if any(c["status"] != "PASS" for c in prior):
        checks.append(_blocked_discovery_check(prior))
        checks.append(
            _check(
                "communication_rules", 9, "Discovery and communication rules allow casting",
                f"Simulated firewall/ACL rule and TCP {CAST_PORT} reachability to the TV.",
                "BLOCKED",
                "The cast connection was not attempted because an earlier check (discovery or prerequisites) did not pass.",
                "Blocked by an earlier failure: " + "; ".join(c["title"] for c in checks if c["status"] != "PASS" and c["id"] != "communication_rules") + ".",
                [
                    "Resolve the failed or blocked checks above first.",
                    "Then repeat the casting check to test discovery and the cast control port.",
                ],
                code="BLOCKED_BY_PREREQUISITE",
            )
        )
    else:
        disc_core = _discovery_core(engine, phone, tv)
        disc_check = _discovery_check_from_core(disc_core)
        checks.append(disc_check)
        if disc_check["status"] != "PASS":
            checks.append(
                _check(
                    "communication_rules", 9, "Discovery and communication rules allow casting",
                    f"Simulated firewall/ACL rule and TCP {CAST_PORT} reachability to the TV.",
                    "BLOCKED",
                    "The cast connection was not attempted because the TV was not discovered or discovery was blocked.",
                    "Blocked by discovery: the phone has not found the TV yet.",
                    [
                        "Resolve the discovery problem first.",
                        "Then repeat the casting check to test the cast control connection.",
                    ],
                    code="BLOCKED_BY_DISCOVERY",
                )
            )
        else:
            path = _path(engine, phone, tv, port=CAST_PORT)
            what9 = (
                f"Check the simulated firewall/communication rules and whether a TCP connection from {phone.name} "
                f"to {tv.name} on port {CAST_PORT} (cast control) succeeds."
            )
            if path["ok"]:
                checks.append(
                    _check(
                        "communication_rules", 9, "Discovery and communication rules allow casting", what9, "PASS",
                        f"{tv.name} was discovered and accepts the simulated cast control connection on TCP {CAST_PORT}.",
                        code="CAST_CONNECTION_OK",
                    )
                )
            else:
                checks.append(
                    _check(
                        "communication_rules", 9, "Discovery and communication rules allow casting", what9, "FAIL",
                        path["reason"], path["likely_cause"], path["recommendations"], code=path["code"],
                    )
                )

    bad = [c for c in checks if c["status"] != "PASS"]
    if not bad:
        success = True
        failed_check = None
        summary = f"Casting works: {phone.name} can cast to {tv.name} in the simulated network."
        likely_cause = None
        recommendations = ["No action is needed. All nine simulated casting checks passed."]
    else:
        success = False
        first = bad[0]
        failed_check = first["id"]
        summary = f"Casting failed at check {first['step']} ({first['title']}): {first['why']}"
        likely_cause = first["likely_cause"] or first["why"]
        recommendations = first["recommendations"] or []
        # Include next-step advice for blocked downstream checks when useful.
        recommendations = _dedupe(recommendations)

    checks_for_client = [{**c, "step": c["step"]} for c in checks]
    details = {
        "phone_id": phone.id,
        "tv_id": tv.id,
        "failed_check": failed_check,
        "checks": checks_for_client,
        "simulated": True,
        "note": (
            "Simplified simulation. Real casting protocols (for example Google Cast, AirPlay or Miracast) "
            "and discovery behaviour differ by TV and platform. mDNS uses multicast; this simulator also models "
            "a DNS directory lookup."
        ),
    }
    base = {
        "title": f"Casting diagnostic: {phone.name} -> {tv.name}",
        "source_id": phone.id,
        "destination_id": tv.id,
        "target": f"{phone.name} -> {tv.name}",
        "phone_id": phone.id,
        "tv_id": tv.id,
        "success": success,
        "status": "PASS" if success else "FAIL",
        "passed": success,
        "summary": summary,
        "what_checked": "Run the nine-step simulated smart-TV casting checklist from phone to TV.",
        "why": summary,
        "likely_cause": likely_cause,
        "recommendations": recommendations,
        "checks": checks_for_client,
        "failed_check": failed_check,
        "details": details,
    }
    return _complete(engine, base, kind="casting", operation="casting", record=record, observe=True)


# ---------------------------------------------------------------------------
# Other diagnostic operations
# ---------------------------------------------------------------------------


def _discovery_core_result(engine: HotelNetwork, phone_id: str, tv_id: str) -> dict[str, Any]:
    phone = engine.get_device_state(phone_id)
    tv = engine.get_device_state(tv_id)
    if phone.type != "phone":
        raise ApiError(
            400, "INVALID_DEVICE_TYPE", "The discovery check source must be a guest phone.",
            fields={"source_id": "Choose a guest phone."},
        )
    if tv.type != "tv":
        raise ApiError(
            400, "INVALID_DEVICE_TYPE", "The discovery check destination must be a smart TV.",
            fields={"destination_id": "Choose a smart TV."},
        )
    what = (
        f"Run the simulated mDNS/cast discovery service from {phone.name} and look for {tv.name}. "
        f"The simulated directory name is {CAST_DIRECTORY_HOST}."
    )
    title = f"Device discovery check: {phone.name} -> {tv.name}"
    duplicates = engine._duplicate_map()
    prereq_checks = [
        _phone_wifi_check(engine, phone),
        _tv_powered_check(tv),
        _tv_network_check(engine, tv),
        _ip_check(engine, phone, "phone_ip", 4, "Phone has a valid IP address", duplicates),
        _ip_check(engine, tv, "tv_ip", 5, "Smart TV has a valid IP address", duplicates),
        _vlan_check(engine, phone, tv),
        _isolation_check(engine, phone, tv),
    ]
    bad = [c for c in prereq_checks if c["status"] != "PASS"]
    if bad:
        first = bad[0]
        detail = f"Discovery is blocked: {first['title']} failed. {first['why']}"
        return {
            "title": title,
            "source_id": phone.id,
            "destination_id": tv.id,
            "target": f"{phone.name} -> {tv.name}",
            "what_checked": what,
            "passed": False,
            "why": detail,
            "likely_cause": first["likely_cause"] or first["why"],
            "recommendations": first["recommendations"],
            "details": {
                "discovery_status": "blocked",
                "code": "DISCOVERY_BLOCKED",
                "prerequisite_failure": {"id": first["id"], "title": first["title"], "why": first["why"]},
                "simulated": True,
            },
        }
    core = _discovery_core(engine, phone, tv)
    passed = core["status"] == "found"
    return {
        "title": title,
        "source_id": phone.id,
        "destination_id": tv.id,
        "target": f"{phone.name} -> {tv.name}",
        "what_checked": what,
        "passed": passed,
        "why": core["detail"],
        "likely_cause": None if passed else core["likely_cause"],
        "recommendations": core["recommendations"],
        "details": {
            "discovery_status": core["status"],
            "code": core["code"],
            "tv_ip": tv.ip_address,
            "phone_vlan": phone.vlan_id,
            "tv_vlan": tv.vlan_id,
            "mdns_enabled": engine.settings.mdns_enabled,
            "allow_cross_vlan_cast": engine.settings.allow_cross_vlan_cast,
            "simulated": True,
        },
    }


def _vlan_diag_core(engine: HotelNetwork, source_id: str, destination_id: str) -> dict[str, Any]:
    source = engine.get_device_state(source_id)
    target = engine.get_device_state(destination_id)
    check = _vlan_check(engine, source, target)
    isolation_note = ""
    cause = check["likely_cause"]
    recs = list(check["recommendations"])
    passed = check["status"] == "PASS"
    why = check["why"]
    if passed and engine.settings.guest_isolation and 20 in (source.vlan_id, target.vlan_id):
        passed = False
        cause = "Guest isolation blocks traffic involving Guest VLAN 20."
        why = (
            f"{check['why']} However, guest isolation is enabled and blocks traffic between Guest VLAN 20 and "
            "other devices/VLANs, so communication is not permitted."
        )
        recs = [
            "Keep guest isolation enabled for guest privacy.",
            "For approved casting, allow only the mDNS reflector and TCP 8009 to the TV VLAN.",
            "In this simulator, disable guest isolation in Network Controls and repeat the check.",
        ]
    return {
        "title": f"VLAN compatibility check: {source.name} -> {target.name}",
        "source_id": source.id,
        "destination_id": target.id,
        "target": f"{source.name} -> {target.name}",
        "what_checked": (
            f"Compare VLANs and IP segments for {source.name} and {target.name}, check inter-VLAN routing "
            "and guest isolation rules."
        ),
        "passed": passed,
        "why": why,
        "likely_cause": None if passed else cause,
        "recommendations": recs,
        "details": {
            "source_vlan": source.vlan_id,
            "source_vlan_name": VLAN_NAMES.get(source.vlan_id) if source.vlan_id else None,
            "destination_vlan": target.vlan_id,
            "destination_vlan_name": VLAN_NAMES.get(target.vlan_id) if target.vlan_id else None,
            "same_vlan": source.vlan_id == target.vlan_id,
            "inter_vlan_routing_enabled": engine.settings.inter_vlan_routing,
            "guest_isolation_enabled": engine.settings.guest_isolation,
            "compatible": passed,
            "code": check["code"] if passed else ("GUEST_ISOLATION" if cause and "isolation" in cause.lower() else check["code"]),
            "simulated": True,
        },
    }


def _port_diag_core(engine: HotelNetwork, source_id: str, destination_id: str, port: int) -> dict[str, Any]:
    source = engine.get_device_state(source_id)
    target = engine.get_device_state(destination_id)
    path = _path(engine, source, target, port=port)
    return {
        "title": f"TCP port check: {source.name} -> {target.name}:{port}",
        "source_id": source.id,
        "destination_id": target.id,
        "target": f"{target.name}:{port}",
        "what_checked": (
            f"Simulate a TCP connection from {source.name} to {target.name} on port {port}. "
            "No real packet is sent."
        ),
        "passed": path["ok"],
        "why": (
            f"Simulated TCP connection to {target.name} port {port} succeeded."
            if path["ok"]
            else path["reason"]
        ),
        "likely_cause": path["likely_cause"],
        "recommendations": path["recommendations"],
        "details": {
            "source_id": source.id,
            "destination_id": target.id,
            "target_ip": target.ip_address,
            "port": port,
            "code": "PORT_OPEN" if path["ok"] else path["code"],
            "checks": path["steps"],
            "simulated": True,
        },
    }


def _dns_diag_core(engine: HotelNetwork, source_id: str, hostname: str | None) -> dict[str, Any]:
    source = engine.get_device_state(source_id)
    host = hostname or CAST_DIRECTORY_HOST
    dns_result = engine.dns_lookup(source.id, host, record=False)
    return {
        "title": f"DNS lookup: {source.name} -> {dns_result['hostname'] or host}",
        "source_id": source.id,
        "destination_id": "dns-service",
        "target": dns_result["hostname"] or host,
        "what_checked": dns_result["what_checked"],
        "passed": dns_result["passed"],
        "why": dns_result["message"],
        "likely_cause": dns_result["likely_cause"],
        "recommendations": dns_result["recommendations"],
        "details": {
            "code": dns_result["code"],
            "device_id": source.id,
            "hostname": dns_result["hostname"],
            "dns_server": dns_result["dns_server"],
            "resolved_ip": dns_result["resolved_ip"],
            "latency_ms": dns_result["latency_ms"],
            "simulated": True,
        },
    }


def _complete(
    engine: HotelNetwork,
    base: dict[str, Any],
    *,
    kind: str,
    operation: str,
    record: bool = True,
    observe: bool = True,
) -> dict[str, Any]:
    passed = bool(base.get("passed"))
    result: dict[str, Any] = {
        "id": _sim_id(),
        "timestamp": _iso_now(),
        "kind": kind,
        "operation": operation,
        "title": base["title"],
        "source_id": base.get("source_id"),
        "destination_id": base.get("destination_id"),
        "target": base.get("target"),
        "status": "PASS" if passed else "FAIL",
        "passed": passed,
        "what_checked": base.get("what_checked", ""),
        "why": base.get("why", ""),
        "likely_cause": base.get("likely_cause"),
        "recommendations": base.get("recommendations", []),
        "details": {**base.get("details", {}), "simulated": True},
        "simulated": True,
    }
    for extra_key in ("phone_id", "tv_id", "success", "summary", "checks", "failed_check"):
        if extra_key in base:
            result[extra_key] = base[extra_key]

    if record:
        history_details = {
            "what_checked": result["what_checked"],
            "why": result["why"],
            "likely_cause": result["likely_cause"],
            "recommendations": result["recommendations"],
            **result["details"],
        }
        engine.add_history(
            kind=kind,
            operation=operation,
            title=result["title"],
            passed=passed,
            summary=result["why"],
            source_id=result.get("source_id"),
            destination_id=result.get("destination_id"),
            details=history_details,
        )

    if observe and kind in {"diagnostic", "casting"}:
        from . import scenarios  # local import avoids a module cycle

        scenarios.observe_result(engine, result)
    return result


# ---------------------------------------------------------------------------
# Public entry points
# ---------------------------------------------------------------------------


def run_ping(
    engine: HotelNetwork,
    source_id: str,
    destination_id: str | None = None,
    target_ip: str | None = None,
    *,
    record: bool = True,
    observe: bool = False,
) -> dict[str, Any]:
    base = _ping_core(engine, source_id, destination_id, target_ip)
    return _complete(engine, base, kind="diagnostic", operation="ping", record=record, observe=observe)


def run_diagnostic(engine: HotelNetwork, request: DiagnosticRequest) -> dict[str, Any]:
    op = request.operation
    source = engine.get_device_state(request.source_id)

    if op == "ping":
        base = _ping_core(engine, request.source_id, request.destination_id, request.target_ip)
    elif op == "ip_config":
        base = _ip_config_core(engine, request.source_id)
    elif op == "gateway":
        base = _gateway_core(engine, request.source_id)
    elif op == "dns":
        base = _dns_diag_core(engine, request.source_id, request.hostname)
    elif op == "discovery":
        if not request.destination_id:
            raise ApiError(
                422, "DESTINATION_REQUIRED", "Choose a destination smart TV for the discovery check.",
                fields={"destination_id": "A smart TV is required."},
            )
        base = _discovery_core_result(engine, request.source_id, request.destination_id)
    elif op == "vlan":
        if not request.destination_id:
            raise ApiError(
                422, "DESTINATION_REQUIRED", "Choose a destination device for the VLAN compatibility check.",
                fields={"destination_id": "A destination device is required."},
            )
        base = _vlan_diag_core(engine, request.source_id, request.destination_id)
    elif op == "port":
        if not request.destination_id:
            raise ApiError(
                422, "DESTINATION_REQUIRED", "Choose a destination device for the TCP port check.",
                fields={"destination_id": "A destination device is required."},
            )
        base = _port_diag_core(engine, request.source_id, request.destination_id, request.port or CAST_PORT)
    else:  # pragma: no cover - Pydantic blocks unknown operations
        raise ApiError(422, "VALIDATION_ERROR", f"Unsupported diagnostic operation '{op}'.")
    _ = source
    return _complete(engine, base, kind="diagnostic", operation=op, record=True, observe=True)


def simulate_ping(
    engine: HotelNetwork,
    source_id: str,
    destination_id: str | None = None,
    target_ip: str | None = None,
) -> dict[str, Any]:
    """Ping for /api/simulate/ping. Returns a ping-shaped result and logs it."""
    result = run_ping(engine, source_id, destination_id, target_ip, record=True, observe=False)
    details = result["details"]
    history = engine.history[0] if engine.history else None
    return {
        "id": result["id"],
        "timestamp": result["timestamp"],
        "success": result["passed"],
        "passed": result["passed"],
        "status": result["status"],
        "title": result["title"],
        "source_id": result["source_id"],
        "destination_id": result["destination_id"],
        "target": result["target"],
        "target_ip": details.get("target_ip"),
        "packets_sent": details.get("packets_sent"),
        "packets_received": details.get("packets_received"),
        "packet_loss_percent": details.get("packet_loss_percent"),
        "rtt_ms": details.get("rtt_ms"),
        "message": result["why"],
        "why": result["why"],
        "what_checked": result["what_checked"],
        "likely_cause": result["likely_cause"],
        "recommendations": result["recommendations"],
        "checks": details.get("checks", []),
        "simulated": True,
        "history_id": history.id if history else None,
    }


def platform_disclaimer() -> str:
    return (
        "Simplified simulation for learning. Real casting protocols (such as Google Cast, Apple AirPlay or "
        "Miracast) and discovery behaviour depend on the TV, the phone and the casting platform. "
        "This simulator does not measure real radio signals or send real network traffic."
    )
