"""Diagnostic tool tests: ping, IP config, DNS, gateway, discovery, VLAN and TCP port."""

from __future__ import annotations

from app import diagnostics
from app.schemas import ApiError, DeviceUpdateRequest, DiagnosticRequest, SettingsUpdateRequest, WifiConnectRequest

REQUIRED_KEYS = {
    "id", "timestamp", "kind", "operation", "title", "source_id", "destination_id", "target",
    "status", "passed", "what_checked", "why", "likely_cause", "recommendations", "details", "simulated",
}


def _run(net, **kwargs):
    return diagnostics.run_diagnostic(net, DiagnosticRequest(**kwargs))


def _error(callable_):
    try:
        callable_()
    except ApiError as exc:
        return exc
    raise AssertionError("Expected ApiError")


class TestPing:
    def test_ping_between_phone_and_tv(self, net):
        result = diagnostics.run_ping(net, "phone-101", "tv-101", observe=False)
        assert result["passed"] is True
        assert result["status"] == "PASS"
        assert result["operation"] == "ping"
        assert REQUIRED_KEYS <= set(result)
        details = result["details"]
        assert details["packets_sent"] == 4
        assert details["packets_received"] == 4
        assert details["packet_loss_percent"] == 0
        assert isinstance(details["rtt_ms"], int)
        assert details["simulated"] is True
        assert "Simulated ping succeeded" in result["why"]
        steps = {s["check"]: s["status"] for s in details["checks"]}
        assert steps["Source connectivity"] == "PASS"
        assert steps["Destination connectivity"] == "PASS"
        assert steps["VLAN and routing"] == "PASS"

    def test_ping_by_target_ip_resolves_device(self, net):
        result = diagnostics.run_ping(net, "phone-101", None, "10.10.30.101", observe=False)
        assert result["passed"] is True
        assert result["destination_id"] == "tv-101"
        assert result["details"]["target_ip"] == "10.10.30.101"

    def test_ping_unknown_ip_fails(self, net):
        result = diagnostics.run_ping(net, "phone-101", None, "10.10.30.254", observe=False)
        assert result["passed"] is False
        assert result["details"]["packets_received"] == 0
        assert result["details"]["packet_loss_percent"] == 100
        assert result["details"]["rtt_ms"] is None
        assert "No simulated device has IP address 10.10.30.254" in result["why"]
        assert "10.10.30.1" in result["why"]  # helpful hint for a .254 mistake
        assert result["likely_cause"]
        assert result["recommendations"]

    def test_ping_invalid_ip_fails(self, net):
        result = diagnostics.run_ping(net, "phone-101", None, "300.1.1.1", observe=False)
        assert result["passed"] is False
        assert "not a valid IPv4 address" in result["why"]

    def test_ping_requires_a_target(self, net):
        exc = _error(lambda: diagnostics.run_ping(net, "phone-101"))
        assert exc.status_code == 422
        assert exc.code == "TARGET_REQUIRED"

    def test_ping_offline_source_and_target(self, net):
        net.wifi_disconnect("phone-101")
        result = diagnostics.run_ping(net, "phone-101", "tv-101", observe=False)
        assert result["passed"] is False
        assert "offline" in result["why"]
        result2 = diagnostics.run_ping(net, "phone-102", "tv-103", observe=False)
        net.devices["tv-103"].network_connected = False
        result3 = diagnostics.run_ping(net, "phone-102", "tv-103", observe=False)
        assert result3["passed"] is False
        assert "TV-103 is offline" in result3["why"]
        _ = result2

    def test_ping_across_disabled_inter_vlan_routing(self, net):
        net.update_settings(SettingsUpdateRequest(inter_vlan_routing=False))
        result = diagnostics.run_ping(net, "phone-101", "tv-101", observe=False)
        assert result["passed"] is False
        assert "Inter-VLAN routing is disabled" in result["why"]
        assert any("inter-VLAN routing" in r for r in result["recommendations"])

    def test_ping_blocked_by_guest_isolation(self, net):
        net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        result = diagnostics.run_ping(net, "phone-101", "tv-101", observe=False)
        assert result["passed"] is False
        assert "Guest isolation" in result["why"]
        # Guest-to-guest traffic on VLAN 20 is also blocked, but guest to the gateway is allowed.
        net.wifi_disconnect("phone-102")
        net.wifi_connect("phone-102", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026"))
        phone_to_phone = diagnostics.run_ping(net, "phone-101", "phone-102", observe=False)
        assert phone_to_phone["passed"] is False
        assert "Guest isolation" in phone_to_phone["why"]
        to_gateway = diagnostics.run_ping(net, "phone-101", "router", observe=False)
        assert to_gateway["passed"] is True

    def test_guest_isolation_still_allows_internet_and_dns_server_from_tv(self, net):
        net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        internet = diagnostics.run_ping(net, "phone-101", None, "203.0.113.1", observe=False)
        assert internet["passed"] is True
        assert "fake Internet" in internet["why"]
        tv_to_dns = diagnostics.run_ping(net, "tv-101", "dns-service", observe=False)
        assert tv_to_dns["passed"] is True

    def test_ping_to_router_gateway(self, net):
        result = diagnostics.run_ping(net, "phone-101", "router", observe=False)
        assert result["passed"] is True
        assert "router" in result["title"].lower()

    def test_internet_ping(self, net):
        result = diagnostics.run_ping(net, "phone-101", None, "203.0.113.1", observe=False)
        assert result["passed"] is True
        steps = {s["check"]: s["status"] for s in result["details"]["checks"]}
        assert steps["WAN link"] == "PASS"
        assert "NAT" in result["why"] or "fake Internet" in result["why"]

    def test_internet_offline(self, net):
        net.update_settings(SettingsUpdateRequest(internet_online=False))
        result = diagnostics.run_ping(net, "phone-101", None, "203.0.113.53", observe=False)
        assert result["passed"] is False
        assert "simulated Internet link is offline" in result["why"]

    def test_internet_ping_fails_when_router_offline(self, net):
        net.update_device("router", DeviceUpdateRequest(powered_on=False))
        result = diagnostics.run_ping(net, "phone-101", None, "203.0.113.1", observe=False)
        assert result["passed"] is False
        assert "gateway" in result["why"].lower() or "Router" in result["why"]


class TestIpConfigInspection:
    def test_valid_device(self, net):
        result = _run(net, source_id="phone-101", operation="ip_config")
        assert result["passed"] is True
        assert result["operation"] == "ip_config"
        assert "valid IPv4 configuration" in result["why"]
        assert result["details"]["prefix_length"] == 24
        assert result["details"]["errors"] == []
        assert result["likely_cause"] is None

    def test_router_configuration(self, net):
        result = _run(net, source_id="router", operation="ip_config")
        assert result["passed"] is True
        assert result["details"]["wan_ip"] if "wan_ip" in result["details"] else True

    def test_offline_device_reports_offline(self, net):
        net.devices["tv-103"].network_connected = False
        net.devices["tv-103"].last_failure = "Ethernet cable unplugged"
        result = _run(net, source_id="tv-103", operation="ip_config")
        assert result["passed"] is False
        assert "offline" in result["why"].lower()
        assert "Ethernet cable unplugged" in result["why"]
        assert result["likely_cause"]

    def test_duplicate_ip_detected(self, net):
        net.devices["phone-106"].ip_address = "10.10.20.105"
        net.devices["phone-106"].dhcp_lease = None
        result = _run(net, source_id="phone-106", operation="ip_config")
        assert result["passed"] is False
        assert "Duplicate IP address" in result["why"]
        assert "Guest Phone 105" in result["why"]
        assert "duplicate" in result["likely_cause"].lower()

    def test_wrong_mask_and_gateway_detected(self, net):
        net.devices["phone-102"].subnet_mask = "255.255.255.192"
        result = _run(net, source_id="phone-102", operation="ip_config")
        assert result["passed"] is False
        assert "/26" in result["why"]
        assert "gateway" in result["why"].lower()
        assert result["details"]["errors"]
        assert result["recommendations"]

    def test_missing_ip_detected(self, net):
        net.devices["phone-109"].ip_address = None
        net.devices["phone-109"].dhcp_lease = None
        result = _run(net, source_id="phone-109", operation="ip_config")
        assert result["passed"] is False
        assert "No IP address" in result["why"]
        assert result["details"]["ip_address"] is None


class TestGateway:
    def test_phone_gateway_passes(self, net):
        result = _run(net, source_id="phone-101", operation="gateway")
        assert result["passed"] is True
        assert result["details"]["configured_gateway"] == "10.10.20.1"
        assert result["details"]["expected_gateway"] == "10.10.20.1"
        assert "gateway" in result["title"].lower()

    def test_router_is_its_own_gateway(self, net):
        result = _run(net, source_id="router", operation="gateway")
        assert result["passed"] is True
        assert "Router" in result["why"]

    def test_wrong_gateway_fails(self, net):
        net.devices["tv-101"].default_gateway = "10.10.30.254"
        result = _run(net, source_id="tv-101", operation="gateway")
        assert result["passed"] is False
        assert "10.10.30.254" in result["why"]
        assert "10.10.30.1" in result["why"]
        assert "gateway" in result["likely_cause"].lower()
        assert any("10.10.30.1" in r for r in result["recommendations"])

    def test_gateway_outside_subnet_fails(self, net):
        net.devices["phone-102"].subnet_mask = "255.255.255.192"
        result = _run(net, source_id="phone-102", operation="gateway")
        assert result["passed"] is False
        assert "outside" in result["why"]
        assert "subnet mask" in result["likely_cause"].lower()

    def test_gateway_check_fails_when_router_offline(self, net):
        net.update_device("router", DeviceUpdateRequest(powered_on=False))
        result = _run(net, source_id="phone-101", operation="gateway")
        assert result["passed"] is False
        assert "Router is offline" in result["why"] or "Router" in result["why"]

    def test_gateway_check_fails_when_source_offline(self, net):
        net.wifi_disconnect("phone-101")
        result = _run(net, source_id="phone-101", operation="gateway")
        assert result["passed"] is False
        assert "offline" in result["why"].lower()

    def test_gateway_still_reachable_when_inter_vlan_routing_disabled(self, net):
        net.update_settings(SettingsUpdateRequest(inter_vlan_routing=False))
        result = _run(net, source_id="phone-101", operation="gateway")
        assert result["passed"] is True


class TestVlanDiagnostic:
    def test_different_vlans_with_routing_pass(self, net):
        result = _run(net, source_id="phone-101", destination_id="tv-101", operation="vlan")
        assert result["passed"] is True
        details = result["details"]
        assert details["source_vlan"] == 20
        assert details["destination_vlan"] == 30
        assert details["same_vlan"] is False
        assert details["inter_vlan_routing_enabled"] is True
        assert details["compatible"] is True

    def test_routing_disabled_fails(self, net):
        net.update_settings(SettingsUpdateRequest(inter_vlan_routing=False))
        result = _run(net, source_id="phone-101", destination_id="tv-101", operation="vlan")
        assert result["passed"] is False
        assert result["details"]["compatible"] is False
        assert result["details"]["inter_vlan_routing_enabled"] is False
        assert "Inter-VLAN routing is disabled" in result["why"]
        assert result["likely_cause"]

    def test_guest_isolation_makes_check_fail(self, net):
        net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        result = _run(net, source_id="phone-101", destination_id="tv-101", operation="vlan")
        assert result["passed"] is False
        assert result["details"]["inter_vlan_routing_enabled"] is True
        assert result["details"]["guest_isolation_enabled"] is True
        assert "guest isolation" in result["why"].lower()
        assert result["likely_cause"]

    def test_same_vlan_passes(self, net):
        result = _run(net, source_id="phone-101", destination_id="phone-102", operation="vlan")
        assert result["passed"] is True
        assert result["details"]["same_vlan"] is True
        assert "same Layer 2 segment" in result["why"]

    def test_requires_destination(self, net):
        exc = _error(lambda: _run(net, source_id="phone-101", operation="vlan"))
        assert exc.status_code == 422
        assert exc.code == "DESTINATION_REQUIRED"


class TestPortDiagnostic:
    def test_cast_port_open(self, net):
        result = _run(net, source_id="phone-101", destination_id="tv-101", operation="port")
        assert result["passed"] is True
        assert result["details"]["port"] == 8009
        assert result["details"]["code"] == "PORT_OPEN"
        assert "8009" in result["why"]

    def test_cast_port_blocked(self, net):
        net.update_settings(SettingsUpdateRequest(cast_port_open=False))
        result = _run(net, source_id="phone-109", destination_id="tv-109", operation="port", port=8009)
        assert result["passed"] is False
        assert result["details"]["code"] == "PORT_BLOCKED"
        assert "8009" in result["why"]
        assert "firewall" in result["likely_cause"].lower()
        assert result["recommendations"]

    def test_closed_port(self, net):
        result = _run(net, source_id="phone-101", destination_id="tv-101", operation="port", port=9999)
        assert result["passed"] is False
        assert result["details"]["code"] == "PORT_CLOSED"
        assert "No simulated service" in result["why"]

    def test_port_dns_open_and_stopped(self, net):
        result = _run(net, source_id="phone-101", destination_id="dns-service", operation="port", port=53)
        assert result["passed"] is True
        net.update_settings(SettingsUpdateRequest(dns_enabled=False))
        result2 = _run(net, source_id="phone-101", destination_id="dns-service", operation="port", port=53)
        assert result2["passed"] is False
        assert result2["details"]["code"] == "SERVICE_STOPPED"

    def test_blocked_by_isolation_before_port(self, net):
        net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        result = _run(net, source_id="phone-101", destination_id="tv-101", operation="port", port=8009)
        assert result["passed"] is False
        assert result["details"]["code"] == "GUEST_ISOLATION"

    def test_requires_destination(self, net):
        exc = _error(lambda: _run(net, source_id="phone-101", operation="port", port=8009))
        assert exc.code == "DESTINATION_REQUIRED"


class TestDnsDiagnostic:
    def test_dns_operation_default_hostname(self, net):
        result = _run(net, source_id="phone-101", operation="dns")
        assert result["passed"] is True
        assert result["target"] == "cast.hotelnet.local"
        assert result["details"]["resolved_ip"] == "10.10.30.250"
        assert result["operation"] == "dns"
        # Exactly one history entry is recorded for this diagnostic.
        assert sum(1 for h in net.history if h.operation == "dns") == 1

    def test_dns_operation_custom_hostname(self, net):
        result = _run(net, source_id="phone-101", operation="dns", hostname="tv-105.hotelnet.local")
        assert result["passed"] is True
        assert result["details"]["resolved_ip"] == "10.10.30.105"

    def test_dns_operation_failure(self, net):
        result = _run(net, source_id="phone-101", operation="dns", hostname="nope.hotelnet.local")
        assert result["passed"] is False
        assert result["details"]["code"] == "NXDOMAIN"
        assert result["likely_cause"]


class TestHistoryAndUnknownDevices:
    def test_history_records_and_filters(self, net):
        _run(net, source_id="phone-101", destination_id="tv-101", operation="ping")
        _run(net, source_id="phone-101", operation="ip_config")
        diagnostics.run_casting(net, "phone-101", "tv-101")
        items = net.get_history()
        assert len(items) == 3
        assert items[0]["kind"] == "casting"
        assert items[1]["operation"] == "ip_config"
        assert items[2]["operation"] == "ping"
        only_casting = net.get_history(kind="casting")
        assert len(only_casting) == 1
        limited = net.get_history(limit=1)
        assert len(limited) == 1
        assert limited[0]["kind"] == "casting"
        assert net.clear_history() == 3
        assert net.history == []

    def test_unknown_device(self, net):
        exc = _error(lambda: _run(net, source_id="nope", operation="ping", target_ip="10.10.30.101"))
        assert exc.status_code == 404
        assert exc.code == "DEVICE_NOT_FOUND"
