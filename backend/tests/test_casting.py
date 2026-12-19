"""Smart-TV casting simulation tests (success and every failure mode)."""

from __future__ import annotations

import pytest

from app import diagnostics
from app.schemas import ApiError, DeviceUpdateRequest, SettingsUpdateRequest, WifiConnectRequest

CHECK_IDS = [
    "phone_wifi",
    "tv_powered",
    "tv_network",
    "phone_ip",
    "tv_ip",
    "vlan_compatibility",
    "guest_isolation",
    "discovery",
    "communication_rules",
]


def _cast(net, phone="phone-101", tv="tv-101"):
    return diagnostics.run_casting(net, phone, tv)


def _checks(result):
    return {c["id"]: c for c in result["checks"]}


def _error(callable_):
    try:
        callable_()
    except ApiError as exc:
        return exc
    raise AssertionError("Expected ApiError")


class TestCastingSuccess:
    def test_baseline_casting_succeeds(self, net):
        result = _cast(net)
        assert result["success"] is True
        assert result["passed"] is True
        assert result["status"] == "PASS"
        assert result["failed_check"] is None
        assert result["likely_cause"] is None
        assert result["phone_id"] == "phone-101"
        assert result["tv_id"] == "tv-101"
        assert [c["id"] for c in result["checks"]] == CHECK_IDS
        assert [c["step"] for c in result["checks"]] == list(range(1, 10))
        assert all(c["status"] == "PASS" for c in result["checks"])
        assert "Casting works" in result["summary"]
        assert result["recommendations"]
        assert result["simulated"] is True
        assert "differ by TV" in result["details"]["note"]

    def test_every_check_has_required_explanation_fields(self, net):
        result = _cast(net)
        for check in result["checks"]:
            assert set(("id", "title", "status", "passed", "what_checked", "why", "likely_cause", "recommendations")) <= set(check)
            assert check["what_checked"]
            assert check["why"]
            assert isinstance(check["recommendations"], list) and check["recommendations"]

    def test_all_phone_tv_pairs_succeed_at_baseline(self, net):
        for n in range(101, 111):
            result = _cast(net, f"phone-{n}", f"tv-{n}")
            assert result["success"] is True, (n, result["summary"])

    def test_casting_is_recorded_in_history(self, net):
        _cast(net)
        assert net.history[0].kind == "casting"
        assert net.history[0].operation == "casting"
        assert net.history[0].passed is True
        assert net.history[0].details["checks"][0]["id"] == "phone_wifi"

    def test_invalid_device_types(self, net):
        exc = _error(lambda: _cast(net, phone="tv-101", tv="tv-102"))
        assert exc.status_code == 400
        assert exc.code == "INVALID_DEVICE_TYPE"
        exc2 = _error(lambda: _cast(net, phone="phone-101", tv="phone-102"))
        assert exc2.status_code == 400
        exc3 = _error(lambda: _cast(net, phone="phone-999", tv="tv-101"))
        assert exc3.status_code == 404
        assert exc3.code == "DEVICE_NOT_FOUND"


class TestCastingFailures:
    def test_phone_disconnected(self, net):
        net.wifi_disconnect("phone-101")
        result = _cast(net)
        checks = _checks(result)
        assert result["success"] is False
        assert result["failed_check"] == "phone_wifi"
        assert checks["phone_wifi"]["status"] == "FAIL"
        assert "not connected to Wi-Fi" in checks["phone_wifi"]["why"]
        assert checks["discovery"]["status"] == "BLOCKED"
        assert checks["communication_rules"]["status"] == "BLOCKED"
        assert "disconnected from Wi-Fi" in result["likely_cause"]
        assert any("Reconnect" in r for r in result["recommendations"])

    def test_phone_wrong_password_failure_guidance(self, net):
        phone = net.devices["phone-104"]
        phone.wifi_connected = False
        phone.last_failure = "Incorrect Wi-Fi password"
        result = _cast(net, "phone-104", "tv-104")
        checks = _checks(result)
        assert result["failed_check"] == "phone_wifi"
        assert "password" in checks["phone_wifi"]["why"].lower()
        assert "password" in result["likely_cause"].lower()
        assert any("sunrise2026" in r for r in result["recommendations"])

    def test_ap_unavailable_phone_failure_guidance(self, net):
        net.update_device("ap-2", DeviceUpdateRequest(network_connected=False))
        result = _cast(net, "phone-108", "tv-108")
        checks = _checks(result)
        assert result["failed_check"] == "phone_wifi"
        assert "unavailable" in checks["phone_wifi"]["why"].lower()
        assert "access point" in result["likely_cause"].lower()
        # Wired TVs stay online.
        assert checks["tv_powered"]["status"] == "PASS"
        assert checks["tv_network"]["status"] == "PASS"

    def test_weak_signal(self, net):
        net.devices["phone-103"].signal_strength = -88
        result = _cast(net, "phone-103", "tv-103")
        checks = _checks(result)
        assert result["failed_check"] == "phone_wifi"
        assert checks["phone_wifi"]["status"] == "FAIL"
        assert "weak simulated wi-fi signal" in checks["phone_wifi"]["likely_cause"].lower()
        assert "-88 dBm" in checks["phone_wifi"]["why"]
        assert checks["phone_ip"]["status"] == "PASS"
        assert checks["discovery"]["status"] == "BLOCKED"

    def test_tv_powered_off(self, net):
        net.update_device("tv-101", DeviceUpdateRequest(powered_on=False))
        result = _cast(net)
        checks = _checks(result)
        assert result["failed_check"] == "tv_powered"
        assert checks["tv_powered"]["status"] == "FAIL"
        assert "powered off" in checks["tv_powered"]["why"].lower()
        assert checks["tv_network"]["status"] == "FAIL"

    def test_tv_disconnected(self, net):
        net.devices["tv-103"].network_connected = False
        net.devices["tv-103"].last_failure = "Ethernet cable unplugged"
        result = _cast(net, "phone-101", "tv-103")
        checks = _checks(result)
        assert result["failed_check"] == "tv_network"
        assert checks["tv_powered"]["status"] == "PASS"
        assert checks["tv_network"]["status"] == "FAIL"
        assert "Ethernet link" in checks["tv_network"]["likely_cause"]
        assert checks["discovery"]["status"] == "BLOCKED"
        assert checks["communication_rules"]["status"] == "BLOCKED"

    def test_phone_without_ip(self, net):
        net.update_settings(SettingsUpdateRequest(dhcp_enabled=False))
        phone = net.devices["phone-109"]
        phone.ip_address = None
        phone.dhcp_lease = None
        phone.last_failure = "DHCP request timed out"
        result = _cast(net, "phone-109", "tv-109")
        checks = _checks(result)
        assert result["failed_check"] == "phone_ip"
        assert checks["phone_wifi"]["status"] == "PASS"
        assert checks["phone_ip"]["status"] == "FAIL"
        assert "No IP address" in checks["phone_ip"]["why"]
        assert "DHCP" in result["likely_cause"]
        assert any("DHCP" in r for r in result["recommendations"])

    def test_incorrect_subnet_mask(self, net):
        net.devices["phone-102"].subnet_mask = "255.255.255.192"
        result = _cast(net, "phone-102", "tv-102")
        checks = _checks(result)
        assert result["failed_check"] == "phone_ip"
        assert "/26" in checks["phone_ip"]["why"]
        assert "gateway" in checks["phone_ip"]["why"].lower()
        # Checks after the failure are still evaluated on their own, but discovery is blocked.
        assert checks["discovery"]["status"] == "BLOCKED"

    def test_duplicate_ip(self, net):
        phone = net.devices["phone-106"]
        phone.ip_address = "10.10.20.105"
        phone.ip_mode = "static"
        phone.dhcp_lease = None
        result = _cast(net, "phone-106", "tv-106")
        checks = _checks(result)
        assert result["failed_check"] == "phone_ip"
        assert "Duplicate IP address 10.10.20.105" in checks["phone_ip"]["why"]
        assert "Guest Phone 105" in checks["phone_ip"]["why"]
        assert "duplicate" in result["likely_cause"].lower()
        assert net.get_device_public("phone-105")["connection_status"] == "conflict"
        assert net.get_device_public("phone-106")["connection_status"] == "conflict"

    def test_wrong_gateway_on_tv(self, net):
        net.devices["tv-101"].default_gateway = "10.10.30.254"
        result = _cast(net, "phone-101", "tv-101")
        checks = _checks(result)
        assert result["failed_check"] == "tv_ip"
        assert checks["tv_ip"]["status"] == "FAIL"
        assert "10.10.30.254" in checks["tv_ip"]["why"]
        assert "10.10.30.1" in checks["tv_ip"]["why"]
        assert "gateway" in result["recommendations"][0].lower()
        assert checks["discovery"]["status"] == "BLOCKED"

    def test_vlan_separation_blocks_routing_and_discovery(self, net):
        net.update_settings(SettingsUpdateRequest(inter_vlan_routing=False))
        result = _cast(net)
        checks = _checks(result)
        assert result["failed_check"] == "vlan_compatibility"
        assert checks["vlan_compatibility"]["status"] == "FAIL"
        assert "Inter-VLAN routing is disabled" in checks["vlan_compatibility"]["why"]
        assert checks["guest_isolation"]["status"] == "PASS"
        assert checks["discovery"]["status"] == "BLOCKED"
        assert checks["communication_rules"]["status"] == "BLOCKED"
        assert "inter-vlan routing" in result["likely_cause"].lower()
        assert any("Enable inter-VLAN routing" in r for r in result["recommendations"])

    def test_guest_isolation_blocks_casting(self, net):
        net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        result = _cast(net)
        checks = _checks(result)
        assert result["failed_check"] == "guest_isolation"
        assert checks["vlan_compatibility"]["status"] == "PASS"
        assert checks["guest_isolation"]["status"] == "FAIL"
        assert "Guest VLAN 20" in checks["guest_isolation"]["why"]
        assert checks["discovery"]["status"] == "BLOCKED"
        assert "isolation" in result["likely_cause"].lower()
        assert any("privacy" in r.lower() for r in result["recommendations"])

    def test_same_vlan_casting_works_without_reflector(self, net):
        # Move TV-105 to the Guest VLAN: the phone and TV now share VLAN 20.
        net.update_device("tv-105", DeviceUpdateRequest(vlan_id=20))
        net.update_settings(SettingsUpdateRequest(allow_cross_vlan_cast=False))
        result = _cast(net, "phone-105", "tv-105")
        checks = _checks(result)
        assert checks["vlan_compatibility"]["status"] == "PASS"
        assert "same Layer 2 segment" in checks["vlan_compatibility"]["why"]
        assert result["success"] is True, result["summary"]

    def test_same_vlan_still_blocked_by_guest_isolation(self, net):
        net.update_device("tv-105", DeviceUpdateRequest(vlan_id=20))
        net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        result = _cast(net, "phone-105", "tv-105")
        checks = _checks(result)
        assert result["failed_check"] == "guest_isolation"
        assert "client isolation" in checks["guest_isolation"]["why"].lower()

    def test_dns_disabled_blocks_discovery(self, net):
        net.update_settings(SettingsUpdateRequest(dns_enabled=False))
        result = _cast(net)
        checks = _checks(result)
        assert result["failed_check"] == "discovery"
        assert checks["discovery"]["status"] == "BLOCKED"
        assert checks["discovery"]["code"] == "DNS_SERVICE_DISABLED"
        for cid in ("phone_wifi", "tv_powered", "tv_network", "phone_ip", "tv_ip", "vlan_compatibility", "guest_isolation"):
            assert checks[cid]["status"] == "PASS"
        assert checks["communication_rules"]["status"] == "BLOCKED"
        assert "DNS" in result["likely_cause"]
        assert any("DNS" in r for r in result["recommendations"])

    def test_mdns_disabled_means_tv_not_discovered(self, net):
        net.update_settings(SettingsUpdateRequest(mdns_enabled=False))
        result = _cast(net)
        checks = _checks(result)
        assert result["failed_check"] == "discovery"
        assert checks["discovery"]["status"] == "FAIL"
        assert checks["discovery"]["code"] == "MDNS_DISABLED"
        assert "not found" in checks["discovery"]["why"].lower()
        assert checks["communication_rules"]["status"] == "BLOCKED"

    def test_cross_vlan_cast_disabled_blocks_discovery(self, net):
        net.update_settings(SettingsUpdateRequest(allow_cross_vlan_cast=False))
        result = _cast(net)
        checks = _checks(result)
        assert result["failed_check"] == "discovery"
        assert checks["discovery"]["status"] == "BLOCKED"
        assert checks["discovery"]["code"] == "CROSS_VLAN_CAST_DISABLED"
        assert "mDNS reflector" in checks["discovery"]["why"]

    def test_tv_discovery_responder_disabled(self, net):
        net.update_device("tv-101", DeviceUpdateRequest(discovery_enabled=False))
        result = _cast(net)
        checks = _checks(result)
        assert result["failed_check"] == "discovery"
        assert checks["discovery"]["status"] == "FAIL"
        assert checks["discovery"]["code"] == "TV_DISCOVERY_DISABLED"
        assert checks["communication_rules"]["status"] == "BLOCKED"

    def test_cast_port_blocked_after_successful_discovery(self, net):
        net.update_settings(SettingsUpdateRequest(cast_port_open=False))
        result = _cast(net, "phone-109", "tv-109")
        checks = _checks(result)
        assert result["failed_check"] == "communication_rules"
        assert checks["discovery"]["status"] == "PASS"
        assert checks["communication_rules"]["status"] == "FAIL"
        assert checks["communication_rules"]["code"] == "PORT_BLOCKED"
        assert "8009" in checks["communication_rules"]["why"]
        assert "8009" in result["likely_cause"]
        assert any("8009" in r for r in result["recommendations"])

    def test_phone_dns_misconfiguration_blocks_discovery(self, net):
        net.update_device(
            "phone-101",
            DeviceUpdateRequest(
                ip_mode="static", ip_address="10.10.20.101", subnet_mask="255.255.255.0",
                default_gateway="10.10.20.1", dns_server="10.10.10.99",
            ),
        )
        result = _cast(net)
        checks = _checks(result)
        assert checks["phone_ip"]["status"] == "PASS"  # .99 is a valid IPv4 DNS address
        assert result["failed_check"] == "discovery"
        assert checks["discovery"]["status"] == "BLOCKED"
        assert checks["discovery"]["code"] == "DISCOVERY_DNS_FAILED"

    def test_router_offline_blocks_inter_vlan_casting(self, net):
        net.update_device("router", DeviceUpdateRequest(powered_on=False))
        result = _cast(net)
        checks = _checks(result)
        assert result["failed_check"] == "vlan_compatibility"
        assert checks["vlan_compatibility"]["code"] == "ROUTER_DOWN"

    def test_recommendations_are_deduplicated(self, net):
        net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        result = _cast(net)
        assert len(result["recommendations"]) == len(set(result["recommendations"]))


class TestDiscoveryDiagnostic:
    def test_discovery_passes_at_baseline(self, net):
        result = diagnostics.run_diagnostic(
            net,
            __import__("app.schemas", fromlist=["DiagnosticRequest"]).DiagnosticRequest(
                source_id="phone-101", destination_id="tv-101", operation="discovery"
            ),
        )
        assert result["passed"] is True
        assert result["details"]["discovery_status"] == "found"
        assert "was found at 10.10.30.101" in result["why"]

    @pytest.mark.parametrize(
        "change, expected",
        [
            ("vlan", "blocked"),
            ("isolation", "blocked"),
            ("dns", "blocked"),
            ("mdns", "not_found"),
            ("cross_vlan", "blocked"),
            ("tv_discovery", "not_found"),
            ("weak", "blocked"),
        ],
    )
    def test_discovery_failure_modes(self, net, change, expected):
        from app.schemas import DiagnosticRequest

        if change == "vlan":
            net.update_settings(SettingsUpdateRequest(inter_vlan_routing=False))
        elif change == "isolation":
            net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        elif change == "dns":
            net.update_settings(SettingsUpdateRequest(dns_enabled=False))
        elif change == "mdns":
            net.update_settings(SettingsUpdateRequest(mdns_enabled=False))
        elif change == "cross_vlan":
            net.update_settings(SettingsUpdateRequest(allow_cross_vlan_cast=False))
        elif change == "tv_discovery":
            net.devices["tv-101"].discovery_enabled = False
        elif change == "weak":
            net.devices["phone-101"].signal_strength = -90

        result = diagnostics.run_diagnostic(
            net, DiagnosticRequest(source_id="phone-101", destination_id="tv-101", operation="discovery")
        )
        assert result["passed"] is False
        assert result["details"]["discovery_status"] == expected
        assert result["likely_cause"]
        assert result["recommendations"]
        assert result["what_checked"]

    def test_discovery_requires_phone_and_tv(self, net):
        from app.schemas import DiagnosticRequest

        exc = _error(lambda: diagnostics.run_diagnostic(
            net, DiagnosticRequest(source_id="tv-101", destination_id="tv-102", operation="discovery")
        ))
        assert exc.status_code == 400
        assert exc.code == "INVALID_DEVICE_TYPE"
