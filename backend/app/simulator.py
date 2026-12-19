"""Core HotelNet simulator: state, IPAM, DHCP, DNS, Wi-Fi, topology and summary.

This module contains pure software simulation. It never calls the operating
system network stack (no sockets, no ping, no radio APIs).
"""

from __future__ import annotations

import ipaddress
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from . import validators
from .catalog import (
    ACCESS_POINTS,
    BAND_CHANNELS,
    BANDS,
    BASE_SIGNALS,
    CAST_DIRECTORY_HOST,
    CAST_DIRECTORY_IP,
    CAST_PORT,
    DEFAULT_LEASE_HOURS,
    DHCP_SERVER_IP,
    DNS_SERVER_IP,
    PHONE_APS,
    PHONE_BANDS,
    SEGMENTS,
    SETTING_EXPLANATIONS,
    SIMULATION_NOTE,
    SSIDS,
    STATIC_DNS_RECORDS,
    VLAN_NAMES,
    WAN,
    WEAK_SIGNAL_THRESHOLD_DBM,
    segment_public,
)
from .models import (
    ActiveScenarioState,
    DeviceState,
    HistoryEntry,
    LeaseInfo,
    SettingsState,
)
from .schemas import ApiError, DeviceUpdateRequest, SettingsUpdateRequest, WifiConnectRequest

MAX_HISTORY = 200
PHONE_TYPES = {"phone"}
END_DEVICE_TYPES = {"phone", "tv"}
AP_DOWN_REASONS = {
    "Access point unavailable",
    "Access point powered off",
    "Core Switch unavailable",
}
SWITCH_DOWN_REASONS = {
    "Access switch unavailable",
    "Access switch powered off",
    "Core Switch unavailable",
}
CORE_REASON = "Core Switch unavailable"

TYPE_LABELS = {
    "router": "Router",
    "switch": "Switch",
    "access_point": "Wireless Access Point",
    "tv": "Smart TV",
    "phone": "Guest Mobile Device",
    "server": "Network Service",
    "internet": "Simulated Internet",
}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: datetime) -> str:
    return value.isoformat()


def _make_lease(device: DeviceState, ip: str, lease_hours: int, now: datetime | None = None) -> LeaseInfo:
    now = now or utcnow()
    seconds = lease_hours * 3600
    return LeaseInfo(
        ip_address=ip,
        hostname=device.id,
        mac_address=device.mac_address,
        server_ip=DHCP_SERVER_IP,
        leased_at=now,
        expires_at=now + timedelta(seconds=seconds),
        lease_seconds=seconds,
    )


class HotelNetwork:
    """In-memory hotel network simulation."""

    def __init__(self) -> None:
        self.devices: dict[str, DeviceState] = {}
        self.settings = SettingsState()
        self.history: list[HistoryEntry] = []
        self.active_scenario: ActiveScenarioState | None = None
        self.reset()

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    def reset(self, clear_history: bool = True) -> None:
        self.settings = SettingsState(lease_hours=DEFAULT_LEASE_HOURS)
        self.active_scenario = None
        if clear_history:
            self.history = []
        self.devices = self._build_baseline_devices()

    # ------------------------------------------------------------------
    # History
    # ------------------------------------------------------------------

    def add_history(
        self,
        *,
        kind: str,
        title: str,
        passed: bool,
        summary: str,
        operation: str | None = None,
        source_id: str | None = None,
        destination_id: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> HistoryEntry:
        entry = HistoryEntry(
            id=uuid.uuid4().hex[:12],
            timestamp=utcnow(),
            kind=kind,
            operation=operation,
            title=title,
            status="PASS" if passed else "FAIL",
            passed=passed,
            summary=summary,
            source_id=source_id,
            destination_id=destination_id,
            details=details or {},
        )
        self.history.insert(0, entry)
        if len(self.history) > MAX_HISTORY:
            self.history = self.history[:MAX_HISTORY]
        return entry

    def get_history(self, limit: int = 50, kind: str | None = None) -> list[dict[str, Any]]:
        items = self.history
        if kind:
            items = [h for h in items if h.kind == kind]
        return [h.model_dump(mode="json") for h in items[: max(1, min(limit, MAX_HISTORY))]]

    def clear_history(self) -> int:
        count = len(self.history)
        self.history = []
        return count

    # ------------------------------------------------------------------
    # Baseline network
    # ------------------------------------------------------------------

    def _build_baseline_devices(self) -> dict[str, DeviceState]:
        now = utcnow()
        hours = self.settings.lease_hours
        mask = SEGMENTS[10]["subnet_mask"]
        devices: dict[str, DeviceState] = {}

        def add(**kwargs: Any) -> None:
            device = DeviceState(**kwargs)
            devices[device.id] = device

        mgmt = SEGMENTS[10]
        add(
            id="router",
            name="Router",
            type="router",
            mac_address="00:1A:2B:10:00:01",
            ip_address=mgmt["gateway"],
            subnet_mask=mask,
            default_gateway=mgmt["gateway"],
            dns_server=WAN["public_dns_ip"],
            vlan_id=10,
            ip_mode="static",
            powered_on=True,
            network_connected=True,
            discovery_enabled=False,
            wan_ip=WAN["router_wan_ip"],
            location="Server room",
            description=(
                "Default gateway for all three VLANs. Performs inter-VLAN routing and simulated NAT "
                "to the fake Internet. Its LAN IP is the Management VLAN gateway."
            ),
        )
        add(
            id="core-switch",
            name="Core Switch",
            type="switch",
            mac_address="00:1A:2B:10:00:02",
            ip_address="10.10.10.2",
            subnet_mask=mask,
            default_gateway=mgmt["gateway"],
            dns_server=DNS_SERVER_IP,
            vlan_id=10,
            ip_mode="static",
            powered_on=True,
            network_connected=True,
            discovery_enabled=False,
            location="Server room",
            description=(
                "Layer 2 core switch. Connects the router, the Access Switch and both access points "
                "with 802.1Q trunks (simulated)."
            ),
        )
        add(
            id="access-switch",
            name="Access Switch",
            type="switch",
            mac_address="00:1A:2B:10:00:03",
            ip_address="10.10.10.3",
            subnet_mask=mask,
            default_gateway=mgmt["gateway"],
            dns_server=DNS_SERVER_IP,
            vlan_id=10,
            ip_mode="static",
            powered_on=True,
            network_connected=True,
            discovery_enabled=False,
            location="TV distribution closet",
            description=(
                "Layer 2 access switch for the smart TVs. TV ports are untagged in VLAN 30; the uplink "
                "to the Core Switch is a trunk."
            ),
        )
        add(
            id="dhcp-service",
            name="DHCP Service",
            type="server",
            mac_address="00:1A:2B:10:00:05",
            ip_address=DHCP_SERVER_IP,
            subnet_mask=mask,
            default_gateway=mgmt["gateway"],
            dns_server=DNS_SERVER_IP,
            vlan_id=10,
            ip_mode="static",
            powered_on=True,
            network_connected=True,
            discovery_enabled=False,
            location="Server room",
            description=(
                "Simulated DHCP server. Gives phones and TVs an IP address, mask, gateway and DNS "
                "server from the pool of their VLAN. The router relays requests from other VLANs."
            ),
        )
        add(
            id="dns-service",
            name="DNS Service",
            type="server",
            mac_address="00:1A:2B:10:00:06",
            ip_address=DNS_SERVER_IP,
            subnet_mask=mask,
            default_gateway=mgmt["gateway"],
            dns_server=DNS_SERVER_IP,
            vlan_id=10,
            ip_mode="static",
            powered_on=True,
            network_connected=True,
            discovery_enabled=False,
            location="Server room",
            description=(
                "Simulated DNS server for hotel names such as cast.hotelnet.local and "
                "tv-101.hotelnet.local."
            ),
        )
        for ap_id in ("ap-1", "ap-2"):
            ap = ACCESS_POINTS[ap_id]
            add(
                id=ap_id,
                name=ap["name"],
                type="access_point",
                mac_address=ap["mac_address"],
                ip_address=ap["ip_address"],
                subnet_mask=mask,
                default_gateway=mgmt["gateway"],
                dns_server=DNS_SERVER_IP,
                vlan_id=10,
                ip_mode="static",
                powered_on=True,
                network_connected=True,
                discovery_enabled=False,
                location=ap["location"],
                description=(
                    "Simulated dual-band access point (2.4 GHz and 5 GHz). Bridges Wi-Fi clients to "
                    "the wired network and tags guest traffic with its SSID VLAN."
                ),
            )

        for n in range(101, 111):
            tv_id = f"tv-{n}"
            tv_ip = f"10.10.30.{n}"
            tv_mac = f"00:1A:2B:30:00:{n - 100:02X}"
            add(
                id=tv_id,
                name=f"TV-{n}",
                type="tv",
                mac_address=tv_mac,
                ip_address=tv_ip,
                subnet_mask=SEGMENTS[30]["subnet_mask"],
                default_gateway=SEGMENTS[30]["gateway"],
                dns_server=DNS_SERVER_IP,
                vlan_id=30,
                ip_mode="dhcp",
                powered_on=True,
                network_connected=True,
                wifi_connected=False,
                ssid=None,
                ap_id=None,
                discovery_enabled=True,
                room=str(n),
                location=f"Room {n}",
                description=(
                    "Smart TV with a simulated cast receiver. It is wired to the Access Switch on "
                    "VLAN 30 and uses DHCP for its IP settings."
                ),
            )
            tv = devices[tv_id]
            tv.dhcp_lease = _make_lease(tv, tv_ip, hours, now)

            phone_id = f"phone-{n}"
            phone_ip = f"10.10.20.{n}"
            phone_mac = f"00:1A:2B:20:00:{n - 100:02X}"
            ap_id = PHONE_APS[phone_id]
            add(
                id=phone_id,
                name=f"Guest Phone {n}",
                type="phone",
                mac_address=phone_mac,
                ip_address=phone_ip,
                subnet_mask=SEGMENTS[20]["subnet_mask"],
                default_gateway=SEGMENTS[20]["gateway"],
                dns_server=DNS_SERVER_IP,
                vlan_id=20,
                ip_mode="dhcp",
                powered_on=True,
                network_connected=True,
                wifi_connected=True,
                ssid="HotelNet-Guest",
                ap_id=ap_id,
                band=PHONE_BANDS[phone_id],
                signal_strength=BASE_SIGNALS[phone_id],
                discovery_enabled=False,
                room=str(n),
                location=f"Guest room {n}",
                description=(
                    "Guest mobile phone. Joins the simulated HotelNet-Guest Wi-Fi on Guest VLAN 20 "
                    "and uses DHCP."
                ),
            )
            phone = devices[phone_id]
            phone.dhcp_lease = _make_lease(phone, phone_ip, hours, now)

        return devices

    # ------------------------------------------------------------------
    # Lookups
    # ------------------------------------------------------------------

    def get_device_state(self, device_id: str) -> DeviceState:
        device = self.devices.get(device_id)
        if device is None:
            raise ApiError(404, "DEVICE_NOT_FOUND", f"Device '{device_id}' does not exist in the simulation.")
        return device

    def _core_up(self) -> bool:
        core = self.devices.get("core-switch")
        return bool(core and core.powered_on and core.network_connected)

    def _access_switch_up(self) -> bool:
        sw = self.devices.get("access-switch")
        return bool(sw and sw.powered_on and sw.network_connected and self._core_up())

    def _ap_up(self, ap_id: str | None) -> bool:
        if not ap_id:
            return False
        ap = self.devices.get(ap_id)
        return bool(
            ap
            and ap.type == "access_point"
            and ap.powered_on
            and ap.network_connected
            and self._core_up()
        )

    def _router_up(self) -> bool:
        r = self.devices.get("router")
        return bool(r and r.powered_on and r.network_connected)

    def _attached(self, device: DeviceState) -> bool:
        """True when the device has a working Layer 2 link in the simulation."""
        if not device.powered_on:
            return False
        if device.type == "phone":
            return bool(device.wifi_connected and self._ap_up(device.ap_id))
        if device.type == "tv":
            return bool(device.network_connected and self._access_switch_up())
        if device.type == "access_point":
            return bool(device.network_connected and self._core_up())
        if device.type == "switch" and device.id == "access-switch":
            return bool(device.network_connected and self._core_up())
        return bool(device.network_connected)

    def _flags_up(self, device: DeviceState) -> bool:
        """Own power/link flags, ignoring upstream devices (used for change detection)."""
        return bool(device.powered_on and device.network_connected)

    # ------------------------------------------------------------------
    # Status and IP validation
    # ------------------------------------------------------------------

    def _duplicate_map(self) -> dict[str, list[DeviceState]]:
        by_ip: dict[str, list[DeviceState]] = {}
        for device in self.devices.values():
            if device.ip_address and self._attached(device):
                by_ip.setdefault(device.ip_address, []).append(device)
        return {ip: items for ip, items in by_ip.items() if len(items) > 1}

    def _ip_config_errors(
        self,
        device: DeviceState,
        duplicates: dict[str, list[DeviceState]] | None = None,
    ) -> list[str]:
        """Return blocking IPv4 configuration problems for a device in its current state."""
        errors: list[str] = []
        if not device.ip_address:
            return ["No IP address is assigned (DHCP failed or no static address is configured)."]

        result = validators.validate_device_ipv4(
            ip_address=device.ip_address,
            subnet_mask=device.subnet_mask,
            default_gateway=device.default_gateway,
            dns_server=device.dns_server,
            vlan_id=device.vlan_id,
            is_router=device.type == "router",
            device_type=device.type,
        )
        errors.extend(result["errors"].values())

        if device.type != "router" and device.default_gateway and str(device.default_gateway) not in errors:
            # Non-router segment gateway mismatch is a connectivity error, not a syntax error.
            segment = SEGMENTS.get(device.vlan_id or -1)
            if (
                segment is not None
                and validators.is_valid_ipv4(device.default_gateway)
                and validators.is_valid_ipv4(device.ip_address)
                and validators.is_valid_subnet_mask(device.subnet_mask)
                and str(device.default_gateway) != segment["gateway"]
                and "default_gateway" not in result["errors"]
            ):
                errors.append(
                    f"Default gateway {device.default_gateway} is not the router address for "
                    f"VLAN {segment['vlan_id']} ({segment['gateway']})."
                )

        if duplicates is None:
            duplicates = self._duplicate_map()
        if device.ip_address in duplicates and len(duplicates[device.ip_address]) > 1:
            others = [
                d.name for d in duplicates[device.ip_address] if d.id != device.id
            ]
            errors.append(
                f"Duplicate IP address {device.ip_address}: also used by {', '.join(others)}."
            )

        # Keep order, remove repeats.
        seen: set[str] = set()
        unique: list[str] = []
        for err in errors:
            if err not in seen:
                seen.add(err)
                unique.append(err)
        return unique

    def _status_info(
        self,
        device: DeviceState,
        duplicates: dict[str, list[DeviceState]] | None = None,
    ) -> tuple[str, str]:
        if not device.powered_on:
            return "offline", "Powered off"

        if device.type == "phone":
            ap = self.devices.get(device.ap_id or "")
            if not device.wifi_connected:
                if device.last_failure:
                    return "offline", f"Not connected to Wi-Fi: {device.last_failure}"
                return "offline", "Not connected to Wi-Fi"
            if ap is None or ap.type != "access_point" or not self._ap_up(ap.id):
                reason = device.last_failure or "Access point unavailable"
                return "offline", f"Offline: {reason}"
        elif device.type == "tv":
            if not device.network_connected:
                return "offline", device.last_failure or "Disconnected from network"
            if not self._access_switch_up():
                return "offline", device.last_failure or "Access switch unavailable"
        elif device.type == "access_point":
            if not device.network_connected or not self._core_up():
                return "offline", device.last_failure or "Access point unavailable"
        elif device.type == "switch" and device.id == "access-switch":
            if not device.network_connected or not self._core_up():
                return "offline", device.last_failure or "Access switch unavailable"
        else:
            if not device.network_connected:
                return "offline", device.last_failure or "Network link down"

        if duplicates is None:
            duplicates = self._duplicate_map()
        if device.ip_address and len(duplicates.get(device.ip_address, [])) > 1:
            others = [d.name for d in duplicates[device.ip_address] if d.id != device.id]
            return "conflict", f"Duplicate IP address {device.ip_address}: also used by {', '.join(others)}"

        errors = self._ip_config_errors(device, duplicates)
        if errors:
            return "degraded", f"IP configuration problem: {errors[0]}"

        if (
            device.type == "phone"
            and device.signal_strength is not None
            and device.signal_strength < WEAK_SIGNAL_THRESHOLD_DBM
        ):
            return (
                "degraded",
                f"Weak Wi-Fi signal: {device.signal_strength} dBm "
                f"(reliable casting needs {WEAK_SIGNAL_THRESHOLD_DBM} dBm or stronger)",
            )
        return "online", "Connected"

    def public_device(
        self,
        device: DeviceState,
        duplicates: dict[str, list[DeviceState]] | None = None,
    ) -> dict[str, Any]:
        status, reason = self._status_info(device, duplicates)
        ap = self.devices.get(device.ap_id or "")
        lease = device.dhcp_lease.model_dump(mode="json") if device.dhcp_lease else None
        return {
            "id": device.id,
            "name": device.name,
            "type": device.type,
            "type_label": TYPE_LABELS.get(device.type, device.type),
            "ip_address": device.ip_address,
            "subnet_mask": device.subnet_mask,
            "default_gateway": device.default_gateway,
            "dns_server": device.dns_server,
            "mac_address": device.mac_address,
            "vlan_id": device.vlan_id,
            "vlan_name": VLAN_NAMES.get(device.vlan_id) if device.vlan_id else None,
            "connection_status": status,
            "status_reason": reason,
            "powered_on": device.powered_on,
            "network_connected": device.network_connected,
            "wifi_connected": device.wifi_connected,
            "ssid": device.ssid,
            "ap_id": device.ap_id,
            "ap_name": ap.name if ap and ap.type == "access_point" else None,
            "band": device.band,
            "signal_strength": device.signal_strength if device.type == "phone" else None,
            "signal_ok": (
                device.signal_strength is not None
                and device.signal_strength >= WEAK_SIGNAL_THRESHOLD_DBM
                if device.type == "phone"
                else None
            ),
            "ip_mode": device.ip_mode,
            "dhcp_lease": lease,
            "discovery_enabled": device.discovery_enabled,
            "wan_ip": device.wan_ip,
            "room": device.room,
            "location": device.location,
            "description": device.description,
            "last_failure": device.last_failure,
            "simulated": True,
        }

    def list_devices(self) -> list[dict[str, Any]]:
        duplicates = self._duplicate_map()
        order = {
            "router": 0,
            "switch": 1,
            "access_point": 2,
            "server": 3,
            "tv": 4,
            "phone": 5,
        }
        devices = sorted(
            self.devices.values(),
            key=lambda d: (order.get(d.type, 9), self._device_sort_key(d)),
        )
        return [self.public_device(d, duplicates) for d in devices]

    @staticmethod
    def _device_sort_key(device: DeviceState) -> tuple[int, str]:
        suffix = device.id.split("-")[-1]
        return (int(suffix) if suffix.isdigit() else 0, device.id)

    def get_device_public(self, device_id: str) -> dict[str, Any]:
        device = self.get_device_state(device_id)
        return self.public_device(device)

    # ------------------------------------------------------------------
    # Summary and issues
    # ------------------------------------------------------------------

    def _setting_issues(self) -> list[dict[str, Any]]:
        s = self.settings
        issues: list[dict[str, Any]] = []
        if s.guest_isolation:
            issues.append(
                {
                    "id": "setting:guest_isolation",
                    "severity": "warning",
                    "source": "setting",
                    "title": "Guest isolation is enabled",
                    "detail": (
                        "Guest VLAN 20 clients cannot reach other VLANs or other guests. "
                        "Casting from a guest phone to a TV is blocked."
                    ),
                    "device_ids": [],
                }
            )
        if not s.inter_vlan_routing:
            issues.append(
                {
                    "id": "setting:inter_vlan_routing",
                    "severity": "critical",
                    "source": "setting",
                    "title": "Inter-VLAN routing is disabled",
                    "detail": "VLAN 20 guests cannot reach VLAN 30 TVs through the router.",
                    "device_ids": [],
                }
            )
        if not s.mdns_enabled:
            issues.append(
                {
                    "id": "setting:mdns_enabled",
                    "severity": "warning",
                    "source": "setting",
                    "title": "Simulated mDNS discovery service is disabled",
                    "detail": "Phones cannot discover smart TVs for casting.",
                    "device_ids": [],
                }
            )
        if not s.allow_cross_vlan_cast:
            issues.append(
                {
                    "id": "setting:allow_cross_vlan_cast",
                    "severity": "warning",
                    "source": "setting",
                    "title": "Cross-VLAN cast discovery is disabled",
                    "detail": "The mDNS reflector rule between Guest VLAN 20 and TV VLAN 30 is off.",
                    "device_ids": [],
                }
            )
        if not s.cast_port_open:
            issues.append(
                {
                    "id": "setting:cast_port_open",
                    "severity": "critical",
                    "source": "setting",
                    "title": f"Simulated firewall blocks TCP {CAST_PORT}",
                    "detail": "TVs can be discovered, but the cast control connection fails.",
                    "device_ids": [],
                }
            )
        if not s.dhcp_enabled:
            issues.append(
                {
                    "id": "setting:dhcp_enabled",
                    "severity": "critical",
                    "source": "setting",
                    "title": "DHCP service is disabled",
                    "detail": "Phones and TVs cannot get new IP leases.",
                    "device_ids": [],
                }
            )
        if not s.dns_enabled:
            issues.append(
                {
                    "id": "setting:dns_enabled",
                    "severity": "critical",
                    "source": "setting",
                    "title": "DNS service is disabled",
                    "detail": "Hotel names such as cast.hotelnet.local do not resolve.",
                    "device_ids": [],
                }
            )
        if not s.internet_online:
            issues.append(
                {
                    "id": "setting:internet_online",
                    "severity": "warning",
                    "source": "setting",
                    "title": "Simulated Internet link is offline",
                    "detail": "Traffic to the fake WAN fails. Hotel-internal traffic is not affected.",
                    "device_ids": [],
                }
            )
        return issues

    def compute_summary(self) -> dict[str, Any]:
        public = self.list_devices()
        issues = self._setting_issues()
        for d in public:
            status = d["connection_status"]
            if status != "online":
                severity = "critical" if status in {"offline", "conflict"} else "warning"
                issues.append(
                    {
                        "id": f"device:{d['id']}",
                        "severity": severity,
                        "source": "device",
                        "title": f"{d['name']} is {status}",
                        "detail": d["status_reason"],
                        "device_ids": [d["id"]],
                    }
                )

        online = sum(1 for d in public if d["connection_status"] == "online")
        offline = sum(1 for d in public if d["connection_status"] == "offline")
        degraded = sum(1 for d in public if d["connection_status"] == "degraded")
        conflict = sum(1 for d in public if d["connection_status"] == "conflict")
        aps = [d for d in public if d["type"] == "access_point"]
        tvs = [d for d in public if d["type"] == "tv"]
        phones = [d for d in public if d["type"] == "phone"]
        vlan_counts = {
            str(vlan): sum(1 for d in public if d["vlan_id"] == vlan) for vlan in sorted(SEGMENTS)
        }
        return {
            "simulated": True,
            "simulation_note": SIMULATION_NOTE,
            "totals": {
                "total_devices": len(public),
                "online_devices": online,
                "offline_devices": offline,
                "degraded_devices": degraded,
                "conflict_devices": conflict,
                "need_attention": degraded + conflict,
                "active_access_points": sum(1 for d in aps if d["connection_status"] == "online"),
                "total_access_points": len(aps),
                "connected_tvs": sum(1 for d in tvs if d["connection_status"] == "online"),
                "total_tvs": len(tvs),
                "connected_phones": sum(1 for d in phones if d["connection_status"] == "online"),
                "total_phones": len(phones),
                "current_issues": len(issues),
            },
            "status_breakdown": [
                {"name": "Online", "value": online, "color": "#14b8a6"},
                {"name": "Degraded", "value": degraded, "color": "#f59e0b"},
                {"name": "Offline", "value": offline, "color": "#ef4444"},
                {"name": "IP conflict", "value": conflict, "color": "#a855f7"},
            ],
            "vlan_counts": vlan_counts,
            "issues": issues,
            "services": {
                "dhcp": {
                    "enabled": self.settings.dhcp_enabled,
                    "server_online": self._attached(self.devices["dhcp-service"]),
                    "status": "running"
                    if self.settings.dhcp_enabled and self._attached(self.devices["dhcp-service"])
                    else "stopped",
                },
                "dns": {
                    "enabled": self.settings.dns_enabled,
                    "server_online": self._attached(self.devices["dns-service"]),
                    "status": "running"
                    if self.settings.dns_enabled and self._attached(self.devices["dns-service"])
                    else "stopped",
                },
            },
            "settings": self.settings_public(),
            "cast": {
                "directory_host": CAST_DIRECTORY_HOST,
                "directory_ip": CAST_DIRECTORY_IP,
                "control_port": CAST_PORT,
                "weak_signal_threshold_dbm": WEAK_SIGNAL_THRESHOLD_DBM,
            },
            "wan": WAN,
            "recent_events": self.get_history(limit=6),
        }

    # ------------------------------------------------------------------
    # Settings
    # ------------------------------------------------------------------

    def settings_public(self) -> dict[str, Any]:
        data = self.settings.model_dump()
        return {
            **data,
            "explanations": SETTING_EXPLANATIONS,
            "defaults": SettingsState().model_dump(),
        }

    def update_settings(self, payload: SettingsUpdateRequest) -> dict[str, Any]:
        changes = payload.model_dump(exclude_unset=True)
        if not changes:
            return {"message": "No settings changed.", "summary": self.compute_summary()}
        changed: list[str] = []
        for key, value in changes.items():
            if value is None:
                raise ApiError(
                    422,
                    "VALIDATION_ERROR",
                    f"Setting '{key}' cannot be null.",
                    fields={key: "This setting cannot be null."},
                )
            if getattr(self.settings, key) != value:
                setattr(self.settings, key, value)
                changed.append(f"{key}={value}")
        if changed:
            self.add_history(
                kind="config",
                operation="settings",
                title="Network settings updated",
                passed=True,
                summary="Changed: " + ", ".join(changed),
                details={"changes": changes},
            )
        return {
            "message": "Network settings updated." if changed else "No settings changed.",
            "summary": self.compute_summary(),
        }

    # ------------------------------------------------------------------
    # DHCP
    # ------------------------------------------------------------------

    def _lease_for_candidate(self, candidate: DeviceState, force: bool = False) -> LeaseInfo:
        """Compute and assign a lease for a candidate device without committing it."""
        if candidate.type not in END_DEVICE_TYPES:
            raise ApiError(
                400,
                "DHCP_NOT_SUPPORTED",
                "DHCP is simulated only for smart TVs and guest phones.",
            )
        if not self.settings.dhcp_enabled:
            raise ApiError(
                503,
                "DHCP_UNAVAILABLE",
                "DHCP service is disabled. Enable it before requesting a lease.",
            )
        dhcp_server = self.devices["dhcp-service"]
        if not self._attached(dhcp_server):
            raise ApiError(503, "DHCP_UNAVAILABLE", "The DHCP server is offline.")
        segment = SEGMENTS.get(candidate.vlan_id or -1)
        if segment is None:
            raise ApiError(422, "CONFIG_VALIDATION_ERROR", "The device must be in VLAN 10, 20 or 30.",
                           fields={"vlan_id": "VLAN must be 10, 20 or 30."})
        if candidate.vlan_id != 10:
            if not self._core_up():
                raise ApiError(503, "DHCP_UNAVAILABLE", "The Core Switch is offline, so the DHCP server cannot be reached.")
            if not self._router_up():
                raise ApiError(503, "DHCP_UNAVAILABLE", "The Router is offline, so the DHCP relay cannot reach the DHCP server.")
            if not self.settings.inter_vlan_routing:
                raise ApiError(
                    503,
                    "DHCP_UNAVAILABLE",
                    "Inter-VLAN routing is disabled, so the DHCP relay cannot reach the server from this VLAN.",
                )

        start = int(ipaddress.IPv4Address(segment["dhcp_pool_start"]))
        end = int(ipaddress.IPv4Address(segment["dhcp_pool_end"]))
        used: set[str] = {CAST_DIRECTORY_IP}
        for other in self.devices.values():
            if other.id == candidate.id:
                continue
            if other.ip_address:
                used.add(other.ip_address)
            if other.dhcp_lease:
                used.add(other.dhcp_lease.ip_address)

        chosen: str | None = None
        existing = candidate.dhcp_lease
        if (
            not force
            and existing is not None
            and ipaddress.IPv4Address(start) <= ipaddress.IPv4Address(existing.ip_address) <= ipaddress.IPv4Address(end)
            and existing.ip_address not in used
        ):
            chosen = existing.ip_address
        else:
            for value in range(start, end + 1):
                text = str(ipaddress.IPv4Address(value))
                if text not in used:
                    chosen = text
                    break
        if chosen is None:
            raise ApiError(
                409,
                "DHCP_POOL_EXHAUSTED",
                f"No free addresses remain in the DHCP pool for VLAN {candidate.vlan_id} "
                f"({segment['dhcp_pool_start']} - {segment['dhcp_pool_end']}).",
            )

        lease = _make_lease(candidate, chosen, self.settings.lease_hours)
        candidate.ip_address = chosen
        candidate.subnet_mask = segment["subnet_mask"]
        candidate.default_gateway = segment["gateway"]
        candidate.dns_server = DNS_SERVER_IP
        candidate.ip_mode = "dhcp"
        candidate.dhcp_lease = lease
        return lease

    def _allocate_lease_for(self, device: DeviceState, force: bool = False) -> LeaseInfo:
        lease = self._lease_for_candidate(device, force=force)
        if device.last_failure == "DHCP request timed out":
            device.last_failure = None
        return lease

    def dhcp_allocate(self, device_id: str) -> dict[str, Any]:
        device = self.get_device_state(device_id)
        if device.type not in END_DEVICE_TYPES:
            raise ApiError(
                400,
                "DHCP_NOT_SUPPORTED",
                "DHCP is simulated only for smart TVs and guest phones.",
            )
        if not self._attached(device):
            raise ApiError(
                409,
                "CLIENT_OFFLINE",
                f"{device.name} is not connected to the network, so it cannot send a DHCP request.",
            )
        force = device.ip_mode != "dhcp" or device.dhcp_lease is None
        lease = self._allocate_lease_for(device, force=force)
        message = f"{device.name} received {lease.ip_address} from the VLAN {device.vlan_id} DHCP pool (simulated lease)."
        self.add_history(
            kind="dhcp",
            operation="dhcp",
            title=f"DHCP lease: {device.name}",
            passed=True,
            summary=message,
            source_id=device.id,
            details={"lease": lease.model_dump(mode="json"), "device_id": device.id},
        )
        return {
            "message": message,
            "lease": lease.model_dump(mode="json"),
            "device": self.public_device(device),
            "simulated": True,
        }

    def list_leases(self) -> list[dict[str, Any]]:
        now = utcnow()
        leases: list[dict[str, Any]] = []
        for device in self.devices.values():
            if device.dhcp_lease is None:
                continue
            lease = device.dhcp_lease
            remaining = max(0, int((lease.expires_at - now).total_seconds()))
            leases.append(
                {
                    **lease.model_dump(mode="json"),
                    "device_id": device.id,
                    "device_name": device.name,
                    "device_type": device.type,
                    "vlan_id": device.vlan_id,
                    "seconds_remaining": remaining,
                }
            )
        leases.sort(key=lambda x: (x["vlan_id"] or 0, ipaddress.IPv4Address(x["ip_address"])))
        return leases

    # ------------------------------------------------------------------
    # Segments
    # ------------------------------------------------------------------

    def get_segments_payload(self) -> dict[str, Any]:
        segments = []
        for vlan in sorted(SEGMENTS):
            data = segment_public(vlan)
            members = [d.name for d in self.devices.values() if d.vlan_id == vlan]
            data["device_count"] = len(members)
            data["devices"] = members
            segments.append(data)
        dns_records = self._dns_records()
        return {
            "simulated": True,
            "segments": segments,
            "wan": {
                **WAN,
                "router_wan_ip": self.devices["router"].wan_ip or WAN["router_wan_ip"],
            },
            "cast_directory": {
                "hostname": CAST_DIRECTORY_HOST,
                "ip_address": CAST_DIRECTORY_IP,
                "control_port": CAST_PORT,
                "note": "Documentation-only addresses (RFC 1918 / RFC 5737). No real traffic is sent.",
            },
            "dns_records": [
                {"hostname": host, "ip_address": ip, "type": "A", "simulated": True}
                for host, ip in sorted(dns_records.items())
            ],
            "address_plan_notes": [
                "VLAN 10 Management: 10.10.10.0/24. Router .1, Core Switch .2, Access Switch .3, DHCP .5, DNS .6, AP1 .11, AP2 .12. DHCP pool .100-.199 for staff Wi-Fi clients.",
                "VLAN 20 Guest: 10.10.20.0/24. Gateway .1 (router subinterface). Phones .101-.110; DHCP pool .100-.199.",
                "VLAN 30 TV: 10.10.30.0/24. Gateway .1 (router subinterface). TVs .101-.110; DHCP pool .100-.199. Address .250 is the virtual cast directory.",
                f"WAN (simulated Internet): {WAN['cidr']} from the RFC 5737 documentation range. Router WAN {WAN['router_wan_ip']}; fake Internet host {WAN['internet_host_ip']}.",
                "All three gateways (.1) are router subinterfaces. Switches and access points are Layer 2 and use Management VLAN 10 for management traffic.",
            ],
        }

    # ------------------------------------------------------------------
    # DNS
    # ------------------------------------------------------------------

    def _dns_records(self) -> dict[str, str]:
        records = dict(STATIC_DNS_RECORDS)
        for device in self.devices.values():
            if device.type == "tv" and device.ip_address:
                records[f"{device.name.lower()}.hotelnet.local"] = device.ip_address
        return records

    def dns_lookup(self, device_id: str, hostname: str, *, record: bool = True) -> dict[str, Any]:
        device = self.get_device_state(device_id)
        normalized = validators.normalize_hostname(hostname)
        result: dict[str, Any] = {
            "passed": False,
            "status": "FAIL",
            "code": "",
            "hostname": normalized,
            "device_id": device.id,
            "device_name": device.name,
            "dns_server": device.dns_server,
            "resolved_ip": None,
            "latency_ms": None,
            "message": "",
            "what_checked": f"Resolve '{normalized}' using the DNS server configured on {device.name}.",
            "likely_cause": None,
            "recommendations": [],
            "simulated": True,
        }

        def fail(code: str, message: str, cause: str, steps: list[str]) -> dict[str, Any]:
            result.update(
                {
                    "passed": False,
                    "status": "FAIL",
                    "code": code,
                    "message": message,
                    "likely_cause": cause,
                    "recommendations": steps,
                }
            )
            if record:
                self.add_history(
                    kind="diagnostic",
                    operation="dns",
                    title=f"DNS lookup: {device.name} -> {normalized or '(empty)'}",
                    passed=False,
                    summary=message,
                    source_id=device.id,
                    destination_id=None,
                    details=result.copy(),
                )
            return result

        hostname_error = validators.validate_hostname(hostname)
        if hostname_error:
            return fail(
                "INVALID_HOSTNAME",
                hostname_error,
                "The hostname is not a valid DNS name.",
                ["Enter a name such as cast.hotelnet.local."],
            )
        if not self._attached(device):
            return fail(
                "SOURCE_OFFLINE",
                f"{device.name} is offline, so it cannot send a DNS query.",
                f"{device.name} has no working network connection.",
                ["Restore the device's network connection first.", "Then repeat the DNS lookup."],
            )
        ip_errors = self._ip_config_errors(device)
        if ip_errors:
            return fail(
                "SOURCE_IP_CONFIG",
                f"{device.name} cannot send a DNS query: {ip_errors[0]}",
                "The source device does not have a usable IPv4 configuration.",
                ["Correct the device IP configuration or renew its DHCP lease.", "Repeat the DNS lookup."],
            )
        dns_server = device.dns_server
        if not dns_server or not validators.is_valid_ipv4(dns_server):
            return fail(
                "NO_DNS_SERVER",
                f"{device.name} has no valid DNS server configured.",
                "The DNS server field is empty or not a valid IPv4 address.",
                [f"Set the DNS server to {DNS_SERVER_IP}.", "Repeat the DNS lookup."],
            )
        if str(dns_server) != DNS_SERVER_IP:
            return fail(
                "DNS_SERVER_UNREACHABLE",
                f"No response from DNS server {dns_server}. {device.name} is configured to use the wrong DNS server.",
                f"The device sends DNS queries to {dns_server}, but the hotel DNS server is {DNS_SERVER_IP}.",
                [f"Set the DNS server on {device.name} to {DNS_SERVER_IP}.", "Repeat the DNS lookup."],
            )
        if not self.settings.dns_enabled:
            return fail(
                "DNS_SERVICE_DISABLED",
                f"DNS server {DNS_SERVER_IP} did not answer: the simulated DNS service is disabled.",
                "The DNS service is turned off.",
                ["Enable the DNS service in Network Controls (or check the DNS server).", "Repeat the DNS lookup."],
            )
        dns_host = self.devices["dns-service"]
        if not self._attached(dns_host):
            return fail(
                "DNS_SERVER_OFFLINE",
                f"DNS server {DNS_SERVER_IP} is offline.",
                "The simulated DNS server has no working network connection or is powered off.",
                ["Restore power and network connectivity for the DNS Service.", "Repeat the DNS lookup."],
            )
        if device.vlan_id != dns_host.vlan_id:
            if not self._core_up():
                return fail(
                    "ROUTING_FAILED",
                    "The DNS query could not reach the DNS server because the Core Switch is offline.",
                    "The path to Management VLAN 10 is down.",
                    ["Restore the Core Switch uplink.", "Repeat the DNS lookup."],
                )
            if not self._router_up():
                return fail(
                    "ROUTER_DOWN",
                    "The DNS query could not leave the local VLAN because the Router is offline.",
                    "The router is the only path to the DNS server in Management VLAN 10.",
                    ["Restore the Router.", "Repeat the DNS lookup."],
                )
            if not self.settings.inter_vlan_routing:
                return fail(
                    "ROUTING_DISABLED",
                    "The DNS query could not reach the DNS server because inter-VLAN routing is disabled.",
                    "Traffic from this VLAN cannot cross the router to Management VLAN 10.",
                    ["Enable inter-VLAN routing on the router.", "Repeat the DNS lookup."],
                )

        records = self._dns_records()
        if normalized not in records:
            return fail(
                "NXDOMAIN",
                f"{normalized} does not exist in the simulated hotel DNS zone.",
                "No A record matches this name in the simulated DNS server.",
                ["Check the spelling of the name.", "Try cast.hotelnet.local or tv-101.hotelnet.local."],
            )

        resolved = records[normalized]
        latency = 6 + (sum(ord(ch) for ch in normalized) % 11)
        result.update(
            {
                "passed": True,
                "status": "PASS",
                "code": "RESOLVED",
                "resolved_ip": resolved,
                "latency_ms": latency,
                "message": (
                    f"{normalized} resolved to {resolved} via {DNS_SERVER_IP} "
                    f"({latency} ms, simulated)."
                ),
                "likely_cause": None,
                "recommendations": [
                    "No action is needed. Continue with the next diagnostic step."
                ],
            }
        )
        if record:
            self.add_history(
                kind="diagnostic",
                operation="dns",
                title=f"DNS lookup: {device.name} -> {normalized}",
                passed=True,
                summary=result["message"],
                source_id=device.id,
                details=result.copy(),
            )
        return result

    # ------------------------------------------------------------------
    # Wi-Fi
    # ------------------------------------------------------------------

    def _default_signal(self, phone: DeviceState, ap_id: str) -> int:
        suffix = phone.id.split("-")[-1]
        n = int(suffix) if suffix.isdigit() else 0
        if ap_id == "ap-1":
            return -52 - (n % 6)
        return -59 - (n % 4)

    def get_wifi_networks(self) -> dict[str, Any]:
        duplicates = self._duplicate_map()
        aps = [self.devices["ap-1"], self.devices["ap-2"]]
        ap_public = {ap.id: self.public_device(ap, duplicates) for ap in aps}
        networks: list[dict[str, Any]] = []
        for ssid in SSIDS:
            ap_entries: list[dict[str, Any]] = []
            total_connected = 0
            for ap in aps:
                ap_status = ap_public[ap.id]
                bands: list[dict[str, Any]] = []
                for band in BANDS:
                    connected = []
                    for phone in sorted(
                        (d for d in self.devices.values() if d.type == "phone"),
                        key=self._device_sort_key,
                    ):
                        if (
                            phone.wifi_connected
                            and phone.ssid == ssid["name"]
                            and phone.ap_id == ap.id
                            and phone.band == band
                            and ap_status["connection_status"] != "offline"
                        ):
                            connected.append(
                                {
                                    "id": phone.id,
                                    "name": phone.name,
                                    "signal_strength": phone.signal_strength,
                                    "signal_ok": (
                                        phone.signal_strength is not None
                                        and phone.signal_strength >= WEAK_SIGNAL_THRESHOLD_DBM
                                    ),
                                    "band": phone.band,
                                    "ip_address": phone.ip_address,
                                    "connection_status": self._status_info(phone, duplicates)[0],
                                }
                            )
                    total_connected += len(connected)
                    bands.append(
                        {
                            "band": band,
                            "channel": BAND_CHANNELS[band],
                            "connected_devices": connected,
                            "connected_count": len(connected),
                        }
                    )
                ap_entries.append(
                    {
                        "ap_id": ap.id,
                        "ap_name": ap.name,
                        "ap_status": ap_status["connection_status"],
                        "ap_status_reason": ap_status["status_reason"],
                        "ap_ip": ap.ip_address,
                        "bands": bands,
                    }
                )
            networks.append(
                {
                    "ssid": ssid["name"],
                    "vlan_id": ssid["vlan_id"],
                    "vlan_name": VLAN_NAMES[ssid["vlan_id"]],
                    "security": ssid["security"],
                    "password": ssid["password"],
                    "description": ssid["description"],
                    "bands": BANDS,
                    "access_points": ap_entries,
                    "connected_device_count": total_connected,
                }
            )
        return {
            "simulated": True,
            "note": (
                "Signal strength values are simulated client-side numbers in dBm. "
                "This application does not measure real radio signals."
            ),
            "weak_signal_threshold_dbm": WEAK_SIGNAL_THRESHOLD_DBM,
            "networks": networks,
        }

    def _phone_dhcp_after_join(self, phone: DeviceState) -> str | None:
        """Try to give a newly joined phone an address. Returns a warning or None."""
        try:
            self._allocate_lease_for(phone, force=phone.ip_mode != "dhcp" or phone.dhcp_lease is None)
            return None
        except ApiError as exc:
            phone.ip_address = None
            phone.dhcp_lease = None
            phone.last_failure = "DHCP request timed out"
            return f"Wi-Fi associated, but DHCP failed: {exc.message}"

    def wifi_connect(self, device_id: str, payload: WifiConnectRequest) -> dict[str, Any]:
        phone = self.get_device_state(device_id)
        if phone.type != "phone":
            raise ApiError(400, "NOT_A_PHONE", "Wi-Fi join and disconnect controls apply only to guest phones.")
        if not phone.powered_on:
            raise ApiError(409, "PHONE_POWERED_OFF", "The phone is powered off. Power it on before joining Wi-Fi.")
        ssid_data = next((s for s in SSIDS if s["name"].lower() == payload.ssid.strip().lower()), None)
        if ssid_data is None:
            raise ApiError(
                404,
                "SSID_NOT_FOUND",
                f"SSID '{payload.ssid}' is not broadcast by the simulated hotel access points.",
                details=[f"Available SSIDs: {', '.join(s['name'] for s in SSIDS)}."],
            )

        if payload.ap_id:
            ap = self.devices.get(payload.ap_id)
            if ap is None or ap.type != "access_point":
                raise ApiError(404, "AP_NOT_FOUND", f"Access point '{payload.ap_id}' does not exist.")
            if not self._ap_up(ap.id):
                raise ApiError(
                    503,
                    "AP_UNAVAILABLE",
                    f"{ap.name} is unavailable. Choose an access point that is online.",
                )
        else:
            current = self.devices.get(phone.ap_id or "")
            if phone.ap_id and current and self._ap_up(phone.ap_id):
                ap = current
            else:
                online_aps = [self.devices[i] for i in ("ap-1", "ap-2") if self._ap_up(i)]
                if not online_aps:
                    raise ApiError(503, "AP_UNAVAILABLE", "No simulated access point is available.")
                ap = online_aps[0]

        if payload.password != ssid_data["password"]:
            if not phone.wifi_connected:
                phone.last_failure = "Incorrect Wi-Fi password"
            message = (
                f"Incorrect Wi-Fi password for {ssid_data['name']}. "
                "The simulated access point rejected the association request."
            )
            self.add_history(
                kind="wifi",
                operation="wifi_connect",
                title=f"Wi-Fi join failed: {phone.name} -> {ssid_data['name']}",
                passed=False,
                summary=message,
                source_id=phone.id,
                details={"ssid": ssid_data["name"], "ap_id": ap.id, "reason": "incorrect_password"},
            )
            raise ApiError(
                401,
                "WIFI_AUTH_FAILED",
                message,
                details=[f"Hint for this simulator: the {ssid_data['name']} password is '{ssid_data['password']}'."],
            )

        old_ap = phone.ap_id
        old_band = phone.band
        phone.wifi_connected = True
        phone.ssid = ssid_data["name"]
        phone.ap_id = ap.id
        phone.band = payload.band or old_band or "5 GHz"
        if old_ap != ap.id or phone.signal_strength is None:
            phone.signal_strength = self._default_signal(phone, ap.id)
        phone.last_failure = None

        warning: str | None = None
        if phone.vlan_id != ssid_data["vlan_id"]:
            old_vlan = phone.vlan_id
            phone.vlan_id = ssid_data["vlan_id"]
            phone.ip_mode = "dhcp"
            phone.ip_address = None
            phone.dhcp_lease = None
            phone.subnet_mask = SEGMENTS[ssid_data["vlan_id"]]["subnet_mask"]
            phone.default_gateway = SEGMENTS[ssid_data["vlan_id"]]["gateway"]
            phone.dns_server = DNS_SERVER_IP
            warning = self._phone_dhcp_after_join(phone)
            if warning is None:
                message = (
                    f"{phone.name} joined {ssid_data['name']} via {ap.name}. "
                    f"VLAN changed from {old_vlan} to {ssid_data['vlan_id']}; DHCP assigned {phone.ip_address}."
                )
            else:
                message = f"{phone.name} associated with {ssid_data['name']} via {ap.name}, but has no IP address yet."
        else:
            if phone.ip_address is None:
                warning = self._phone_dhcp_after_join(phone)
            message = f"{phone.name} joined {ssid_data['name']} via {ap.name} on {phone.band}."
            if warning:
                message = f"{phone.name} associated with {ssid_data['name']} via {ap.name}, but has no IP address yet."
            elif phone.signal_strength is not None and phone.signal_strength < WEAK_SIGNAL_THRESHOLD_DBM:
                warning = (
                    f"Signal is weak ({phone.signal_strength} dBm). Reliable casting needs "
                    f"{WEAK_SIGNAL_THRESHOLD_DBM} dBm or stronger."
                )

        self.add_history(
            kind="wifi",
            operation="wifi_connect",
            title=f"Wi-Fi join: {phone.name} -> {ssid_data['name']}",
            passed=True,
            summary=message,
            source_id=phone.id,
            details={
                "ssid": ssid_data["name"],
                "ap_id": ap.id,
                "band": phone.band,
                "vlan_id": phone.vlan_id,
                "warning": warning,
            },
        )
        return {
            "message": message,
            "warning": warning,
            "device": self.public_device(phone),
            "simulated": True,
        }

    def wifi_disconnect(self, device_id: str) -> dict[str, Any]:
        phone = self.get_device_state(device_id)
        if phone.type != "phone":
            raise ApiError(400, "NOT_A_PHONE", "Wi-Fi join and disconnect controls apply only to guest phones.")
        was_connected = phone.wifi_connected
        phone.wifi_connected = False
        if was_connected:
            phone.last_failure = "Disconnected by user"
            message = f"{phone.name} disconnected from Wi-Fi. Its IP settings and DHCP lease are kept for the next join."
        else:
            message = f"{phone.name} is already disconnected from Wi-Fi."
        self.add_history(
            kind="wifi",
            operation="wifi_disconnect",
            title=f"Wi-Fi disconnect: {phone.name}",
            passed=True,
            summary=message,
            source_id=phone.id,
            details={"was_connected": was_connected},
        )
        return {"message": message, "device": self.public_device(phone), "simulated": True}

    # ------------------------------------------------------------------
    # Cascades for simulated infrastructure changes
    # ------------------------------------------------------------------

    def _cascade_ap_clients(self, ap_id: str, *, down: bool, reason: str) -> None:
        for device in self.devices.values():
            if device.type != "phone" or device.ap_id != ap_id:
                continue
            if down:
                if device.wifi_connected:
                    device.wifi_connected = False
                    device.last_failure = reason
            else:
                if (
                    not device.wifi_connected
                    and device.last_failure == reason
                    and device.powered_on
                ):
                    device.wifi_connected = True
                    device.last_failure = None
                    if device.ip_address is None:
                        try:
                            self._allocate_lease_for(device, force=True)
                        except ApiError:
                            device.last_failure = "DHCP request timed out"

    def _cascade_access_switch_clients(self, *, down: bool, reason: str) -> None:
        for device in self.devices.values():
            if device.type != "tv":
                continue
            if down:
                if device.network_connected:
                    device.network_connected = False
                    device.last_failure = reason
            else:
                if not device.network_connected and device.last_failure == reason:
                    device.network_connected = True
                    device.last_failure = None

    def _cascade_core(self, *, down: bool) -> None:
        core = self.devices["core-switch"]
        access = self.devices["access-switch"]
        aps = [self.devices["ap-1"], self.devices["ap-2"]]
        if down:
            if access.powered_on and access.network_connected:
                access.network_connected = False
                access.last_failure = CORE_REASON
                self._cascade_access_switch_clients(down=True, reason=CORE_REASON)
            for ap in aps:
                if ap.powered_on and ap.network_connected:
                    ap.network_connected = False
                    ap.last_failure = CORE_REASON
                    self._cascade_ap_clients(ap.id, down=True, reason=CORE_REASON)
        else:
            if access.powered_on and (access.network_connected or access.last_failure == CORE_REASON):
                if access.last_failure == CORE_REASON:
                    access.network_connected = True
                    access.last_failure = None
                self._cascade_access_switch_clients(down=False, reason=CORE_REASON)
            for ap in aps:
                if ap.powered_on and (ap.network_connected or ap.last_failure == CORE_REASON):
                    if ap.last_failure == CORE_REASON:
                        ap.network_connected = True
                        ap.last_failure = None
                    self._cascade_ap_clients(ap.id, down=False, reason=CORE_REASON)
        _ = core

    # ------------------------------------------------------------------
    # Device configuration updates
    # ------------------------------------------------------------------

    def _validate_static_candidate(self, candidate: DeviceState) -> tuple[dict[str, str], list[str]]:
        result = validators.validate_device_ipv4(
            ip_address=candidate.ip_address,
            subnet_mask=candidate.subnet_mask,
            default_gateway=candidate.default_gateway,
            dns_server=candidate.dns_server,
            vlan_id=candidate.vlan_id,
            is_router=candidate.type == "router",
            device_type=candidate.type,
        )
        errors: dict[str, str] = dict(result["errors"])
        warnings: list[str] = list(result["warnings"])

        segment = SEGMENTS.get(candidate.vlan_id or -1)
        if candidate.type == "router" and candidate.ip_address and candidate.default_gateway:
            if candidate.default_gateway != candidate.ip_address and "default_gateway" not in errors:
                errors["default_gateway"] = "The router's default gateway must equal its own LAN IP address."

        # Duplicate detection against every other configured device (active or not).
        if candidate.ip_address and "ip_address" not in errors:
            for other in self.devices.values():
                if other.id == candidate.id:
                    continue
                if other.ip_address == candidate.ip_address:
                    raise ApiError(
                        409,
                        "DUPLICATE_IP",
                        f"IP address {candidate.ip_address} is already assigned to {other.name}.",
                        fields={
                            "ip_address": (
                                f"{candidate.ip_address} is already used by {other.name}. "
                                "Choose a free address."
                            )
                        },
                    )

        if (
            not errors
            and segment is not None
            and candidate.type in END_DEVICE_TYPES
            and candidate.ip_mode == "static"
            and candidate.ip_address is not None
            and validators.ip_in_dhcp_pool(candidate.ip_address, segment)
        ):
            warnings.append(
                f"{candidate.ip_address} is inside the VLAN {segment['vlan_id']} DHCP pool "
                f"({segment['dhcp_pool_start']} - {segment['dhcp_pool_end']}). Static addresses "
                "should be outside the pool to avoid future conflicts."
            )
        return errors, warnings

    def update_device(self, device_id: str, payload: DeviceUpdateRequest) -> dict[str, Any]:
        device = self.get_device_state(device_id)
        changes = payload.model_dump(exclude_unset=True)
        if not changes:
            return {
                "message": "No changes were sent.",
                "device": self.public_device(device),
                "warnings": [],
                "simulated": True,
            }

        for key, value in changes.items():
            if value is None:
                raise ApiError(
                    422,
                    "CONFIG_VALIDATION_ERROR",
                    f"Field '{key}' cannot be null.",
                    fields={key: "This field cannot be empty."},
                )

        if "signal_strength" in changes and device.type != "phone":
            raise ApiError(
                422,
                "CONFIG_VALIDATION_ERROR",
                "Signal strength can only be changed for guest phones.",
                fields={"signal_strength": "Only applies to guest phones in this simulation."},
            )
        if "discovery_enabled" in changes and device.type != "tv":
            raise ApiError(
                422,
                "CONFIG_VALIDATION_ERROR",
                "The discovery responder can only be changed for smart TVs.",
                fields={"discovery_enabled": "Only applies to smart TVs in this simulation."},
            )
        if "network_connected" in changes and device.type == "phone":
            raise ApiError(
                422,
                "CONFIG_VALIDATION_ERROR",
                "Use the Wi-Fi connect and disconnect controls to change a phone's Wi-Fi connection.",
                fields={"network_connected": "Use Wi-Fi connect/disconnect for phones."},
            )
        if "vlan_id" in changes and changes["vlan_id"] != device.vlan_id:
            if device.type == "tv":
                if changes["vlan_id"] not in SEGMENTS:
                    raise ApiError(
                        422,
                        "CONFIG_VALIDATION_ERROR",
                        "VLAN must be 10 (Management), 20 (Guest) or 30 (TV).",
                        fields={"vlan_id": "Choose VLAN 10, 20 or 30."},
                    )
            elif device.type == "phone":
                raise ApiError(
                    422,
                    "CONFIG_VALIDATION_ERROR",
                    "A phone's VLAN comes from the Wi-Fi network it joins. Connect it to a different SSID to change its VLAN.",
                    fields={"vlan_id": "Join HotelNet-Staff to use VLAN 10; HotelNet-Guest uses VLAN 20."},
                )
            else:
                raise ApiError(
                    422,
                    "CONFIG_VALIDATION_ERROR",
                    "VLAN can only be changed for smart TVs in this simulation.",
                    fields={"vlan_id": "Infrastructure VLANs are fixed in this training model."},
                )
        if "ip_mode" in changes:
            if device.type not in END_DEVICE_TYPES and changes["ip_mode"] != "static":
                raise ApiError(
                    422,
                    "CONFIG_VALIDATION_ERROR",
                    "Infrastructure devices (router, switches, access points and servers) use static addressing in this simulation.",
                    fields={"ip_mode": "Infrastructure devices are always static."},
                )
            if changes["ip_mode"] == "dhcp" and device.type not in END_DEVICE_TYPES:
                raise ApiError(
                    422,
                    "CONFIG_VALIDATION_ERROR",
                    "DHCP is simulated only for smart TVs and guest phones.",
                    fields={"ip_mode": "Only smart TVs and guest phones can use DHCP."},
                )

        candidate = device.model_copy(deep=True)
        warnings: list[str] = []
        direct_ip_fields = {
            key: changes[key]
            for key in ("ip_address", "subnet_mask", "default_gateway", "dns_server", "vlan_id")
            if key in changes
        }
        ip_related = bool(direct_ip_fields) or "ip_mode" in changes

        # Apply boolean / scalar flags that do not affect addressing first.
        for key in ("powered_on", "network_connected", "signal_strength", "discovery_enabled"):
            if key in changes:
                setattr(candidate, key, changes[key])

        switching_to_static = (
            device.type in END_DEVICE_TYPES
            and changes.get("ip_mode") == "static"
            and device.ip_mode != "static"
        )
        switching_to_dhcp = (
            device.type in END_DEVICE_TYPES
            and changes.get("ip_mode") == "dhcp"
            and device.ip_mode != "dhcp"
        )

        if ip_related:
            if device.type not in END_DEVICE_TYPES:
                # Infrastructure: always static addressing.
                if direct_ip_fields:
                    for key, value in direct_ip_fields.items():
                        setattr(candidate, key, value)
                    if candidate.type == "router" and "ip_address" in direct_ip_fields:
                        candidate.default_gateway = candidate.ip_address
                    errors, warnings = self._validate_static_candidate(candidate)
                    if errors:
                        raise ApiError(
                            422,
                            "CONFIG_VALIDATION_ERROR",
                            "Configuration is invalid: " + next(iter(errors.values())),
                            fields=errors,
                        )
                candidate.ip_mode = "static"
                candidate.dhcp_lease = None
            elif switching_to_static:
                for key, value in direct_ip_fields.items():
                    setattr(candidate, key, value)
                candidate.ip_mode = "static"
                candidate.dhcp_lease = None
                errors, warnings = self._validate_static_candidate(candidate)
                if errors:
                    raise ApiError(
                        422,
                        "CONFIG_VALIDATION_ERROR",
                        "Static configuration is invalid: " + next(iter(errors.values())),
                        fields=errors,
                    )
            elif switching_to_dhcp:
                if direct_ip_fields:
                    # Only a TV VLAN move may accompany a switch to DHCP.
                    if candidate.type != "tv" or set(direct_ip_fields) != {"vlan_id"}:
                        raise ApiError(
                            422,
                            "CONFIG_VALIDATION_ERROR",
                            "IP settings are managed by DHCP. Remove manual IP fields when switching to DHCP.",
                            fields={key: "Managed by DHCP." for key in direct_ip_fields},
                        )
                    if changes["vlan_id"] not in SEGMENTS:
                        raise ApiError(
                            422,
                            "CONFIG_VALIDATION_ERROR",
                            "VLAN must be 10 (Management), 20 (Guest) or 30 (TV).",
                            fields={"vlan_id": "Choose VLAN 10, 20 or 30."},
                        )
                    candidate.vlan_id = changes["vlan_id"]
                segment = SEGMENTS.get(candidate.vlan_id or -1)
                if segment is None:
                    raise ApiError(422, "CONFIG_VALIDATION_ERROR", "The device must be in VLAN 10, 20 or 30.")
                candidate.ip_mode = "dhcp"
                candidate.dhcp_lease = None
                candidate.ip_address = None
                candidate.subnet_mask = segment["subnet_mask"]
                candidate.default_gateway = segment["gateway"]
                candidate.dns_server = DNS_SERVER_IP
                self._lease_for_candidate(candidate, force=True)
            elif device.ip_mode == "static":
                # Static client staying static: every change must keep a valid configuration.
                for key, value in direct_ip_fields.items():
                    setattr(candidate, key, value)
                candidate.ip_mode = "static"
                errors, warnings = self._validate_static_candidate(candidate)
                if errors:
                    raise ApiError(
                        422,
                        "CONFIG_VALIDATION_ERROR",
                        "Static configuration is invalid: " + next(iter(errors.values())),
                        fields=errors,
                    )
            else:
                # Client already in DHCP mode and staying in DHCP mode.
                if direct_ip_fields:
                    allowed_vlan_only = (
                        candidate.type == "tv"
                        and set(direct_ip_fields) == {"vlan_id"}
                        and "ip_mode" not in changes
                    )
                    if not allowed_vlan_only:
                        msg = (
                            "IP settings are managed by DHCP. Switch to static mode to enter them "
                            "manually, or renew the DHCP lease."
                        )
                        raise ApiError(
                            422,
                            "CONFIG_VALIDATION_ERROR",
                            msg,
                            fields={key: "Managed by DHCP." for key in direct_ip_fields},
                        )
                    if changes["vlan_id"] not in SEGMENTS:
                        raise ApiError(
                            422,
                            "CONFIG_VALIDATION_ERROR",
                            "VLAN must be 10 (Management), 20 (Guest) or 30 (TV).",
                            fields={"vlan_id": "Choose VLAN 10, 20 or 30."},
                        )
                    candidate.vlan_id = changes["vlan_id"]
                    candidate.ip_address = None
                    candidate.dhcp_lease = None
                    candidate.subnet_mask = SEGMENTS[candidate.vlan_id]["subnet_mask"]
                    candidate.default_gateway = SEGMENTS[candidate.vlan_id]["gateway"]
                    candidate.dns_server = DNS_SERVER_IP
                    self._lease_for_candidate(candidate, force=True)
                elif "ip_mode" in changes and candidate.ip_address is None:
                    candidate.ip_mode = "dhcp"
                    self._lease_for_candidate(candidate, force=True)

        # Remember previous lifecycle flags before committing.
        old_core_flags = self._flags_up(self.devices["core-switch"])
        old_access_flags = self._flags_up(self.devices["access-switch"])
        old_ap_flags = {ap_id: self._flags_up(self.devices[ap_id]) for ap_id in ("ap-1", "ap-2")}
        old_last_failure = device.last_failure
        old_ap_reason = self.devices[device.id].last_failure

        # Commit candidate.
        self.devices[device_id] = candidate

        # Clear stale link failure labels on TVs / generic devices when reconnected.
        if candidate.type == "tv":
            if changes.get("network_connected") is True or changes.get("powered_on") is True:
                if candidate.network_connected and candidate.last_failure in {
                    "Ethernet link down",
                    "Ethernet cable unplugged",
                    "Disconnected from network",
                    "Access switch unavailable",
                    "Access switch powered off",
                }:
                    candidate.last_failure = None
        elif candidate.type in {"router", "server"}:
            if changes.get("powered_on") is True and candidate.last_failure in {"Powered off", "Network link down"}:
                candidate.last_failure = None
            if changes.get("network_connected") is True and candidate.last_failure == "Network link down":
                candidate.last_failure = None
            if changes.get("network_connected") is False:
                candidate.last_failure = "Network link down"
            if changes.get("powered_on") is False:
                candidate.last_failure = None

        if candidate.type == "access_point":
            new_flags = self._flags_up(candidate)
            if old_ap_flags[candidate.id] and not new_flags:
                reason = "Access point powered off" if not candidate.powered_on else "Access point unavailable"
                candidate.last_failure = reason
                self._cascade_ap_clients(candidate.id, down=True, reason=reason)
            elif not old_ap_flags[candidate.id] and new_flags:
                reason = old_last_failure if old_last_failure in AP_DOWN_REASONS else "Access point unavailable"
                candidate.last_failure = None
                self._cascade_ap_clients(candidate.id, down=False, reason=reason)

        if candidate.type == "switch" and candidate.id == "core-switch":
            new_flags = self._flags_up(candidate)
            if old_core_flags and not new_flags:
                candidate.last_failure = "Core Switch powered off" if not candidate.powered_on else "Core Switch unavailable"
                self._cascade_core(down=True)
            elif not old_core_flags and new_flags:
                candidate.last_failure = None
                self._cascade_core(down=False)

        if candidate.type == "switch" and candidate.id == "access-switch":
            new_flags = self._flags_up(candidate)
            if old_access_flags and not new_flags:
                reason = "Access switch powered off" if not candidate.powered_on else "Access switch unavailable"
                candidate.last_failure = reason
                self._cascade_access_switch_clients(down=True, reason=reason)
            elif not old_access_flags and new_flags:
                reason = old_last_failure if old_last_failure in SWITCH_DOWN_REASONS else "Access switch unavailable"
                candidate.last_failure = None
                self._cascade_access_switch_clients(down=False, reason=reason)

        changed_summary: list[str] = []
        for key, value in changes.items():
            old_value = getattr(device, key, None)
            if old_value != value:
                changed_summary.append(f"{key}: {old_value} -> {value}")
        summary = (
            f"Updated {candidate.name}: " + "; ".join(changed_summary)
            if changed_summary
            else f"Configuration saved for {candidate.name} (no effective change)."
        )
        if warnings:
            summary += " Warning: " + warnings[0]
        self.add_history(
            kind="config",
            operation="device_update",
            title=f"Configuration saved: {candidate.name}",
            passed=True,
            summary=summary,
            source_id=candidate.id,
            details={"device_id": candidate.id, "changes": changes, "warnings": warnings},
        )
        _ = old_ap_reason
        return {
            "message": f"Configuration saved for {candidate.name}.",
            "device": self.public_device(candidate),
            "warnings": warnings,
            "simulated": True,
        }

    # ------------------------------------------------------------------
    # Topology
    # ------------------------------------------------------------------

    def get_topology(self) -> dict[str, Any]:
        duplicates = self._duplicate_map()
        public = {d.id: self.public_device(d, duplicates) for d in self.devices.values()}
        router = self.devices["router"]
        core = self.devices["core-switch"]
        access = self.devices["access-switch"]

        nodes: list[dict[str, Any]] = [
            {
                "id": "internet",
                "name": "Internet (simulated)",
                "type": "internet",
                "type_label": TYPE_LABELS["internet"],
                "connection_status": "online" if self.settings.internet_online else "offline",
                "status_reason": "Simulated WAN link is up" if self.settings.internet_online else "Simulated WAN link is offline",
                "ip_address": WAN["internet_host_ip"],
                "vlan_id": None,
                "vlan_name": None,
                "subnet_mask": WAN["subnet_mask"],
                "default_gateway": None,
                "dns_server": None,
                "mac_address": None,
                "external": True,
                "simulated": True,
            }
        ]
        for d in public.values():
            nodes.append({**d, "external": False})

        edges: list[dict[str, Any]] = []

        def add_edge(source: str, target: str, kind: str, label: str, status: str, detail: str = "") -> None:
            edges.append(
                {
                    "id": f"{source}->{target}",
                    "source": source,
                    "target": target,
                    "kind": kind,
                    "label": label,
                    "status": status,
                    "detail": detail,
                }
            )

        wan_up = self.settings.internet_online and public["router"]["connection_status"] == "online"
        add_edge(
            "internet",
            "router",
            "wan",
            f"WAN {WAN['router_wan_ip']}",
            "up" if wan_up else "down",
            "Simulated Internet uplink with NAT",
        )

        core_router_up = (
            public["router"]["connection_status"] == "online" and self._core_up()
        )
        add_edge(
            "router",
            "core-switch",
            "ethernet",
            "802.1Q trunk",
            "up" if core_router_up else "down",
            "Carries VLAN 10, 20 and 30 between router and core",
        )

        for leaf, target, label_text, detail in (
            ("core-switch", "access-switch", "Trunk (VLAN 10, 30)", "Uplink to the TV access switch"),
            ("core-switch", "ap-1", "Trunk (VLAN 10, 20)", "Uplink to AP1"),
            ("core-switch", "ap-2", "Trunk (VLAN 10, 20)", "Uplink to AP2"),
        ):
            up = self._core_up() and public[target]["connection_status"] != "offline"
            add_edge(
                leaf,
                target,
                "ethernet",
                label_text if up else "Uplink down",
                "up" if up else "down",
                detail,
            )

        for svc_id, svc_label in (("dhcp-service", "VLAN 10 · DHCP"), ("dns-service", "VLAN 10 · DNS")):
            svc_up = self._core_up() and public[svc_id]["connection_status"] != "offline"
            add_edge(
                "core-switch",
                svc_id,
                "ethernet",
                svc_label if svc_up else "Service link down",
                "up" if svc_up else "down",
                "Management VLAN server link",
            )

        access_ok = self._access_switch_up()
        for n in range(101, 111):
            tv_id = f"tv-{n}"
            tv = self.devices[tv_id]
            up = access_ok and tv.powered_on and tv.network_connected
            add_edge(
                "access-switch",
                tv_id,
                "ethernet",
                "Ethernet - VLAN 30" if up else (tv.last_failure or "Link down"),
                "up" if up else "down",
                "Wired TV connection",
            )

        for n in range(101, 111):
            phone_id = f"phone-{n}"
            phone = self.devices[phone_id]
            ap_id = phone.ap_id
            if ap_id not in ("ap-1", "ap-2"):
                continue
            up = self._ap_up(ap_id) and phone.wifi_connected and phone.powered_on
            if up and phone.signal_strength is not None and phone.signal_strength < WEAK_SIGNAL_THRESHOLD_DBM:
                status = "degraded"
                label = f"Wi-Fi {phone.signal_strength} dBm (weak)"
            elif up:
                status = "up"
                label = f"Wi-Fi {phone.signal_strength} dBm"
            else:
                status = "down"
                label = phone.last_failure if not phone.wifi_connected and phone.last_failure else "Not connected"
            add_edge(ap_id, phone_id, "wifi", label, status, "Simulated wireless association")

        return {
            "simulated": True,
            "note": SIMULATION_NOTE,
            "nodes": nodes,
            "edges": edges,
        }
