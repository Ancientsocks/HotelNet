"""DHCP and DNS simulation tests."""

from __future__ import annotations

from app import diagnostics
from app.catalog import SEGMENTS
from app.schemas import ApiError, SettingsUpdateRequest, WifiConnectRequest


def _error(callable_):
    try:
        callable_()
    except ApiError as exc:
        return exc
    raise AssertionError("Expected ApiError")


class TestDhcp:
    def test_renew_existing_lease(self, net):
        old = net.get_device_public("phone-101")["dhcp_lease"]
        result = net.dhcp_allocate("phone-101")
        assert result["lease"]["ip_address"] == "10.10.20.101"
        assert result["lease"]["lease_seconds"] == 24 * 3600
        new = result["device"]["dhcp_lease"]
        assert new["expires_at"] >= old["expires_at"]
        assert result["device"]["connection_status"] == "online"
        assert net.history[0].kind == "dhcp"
        assert net.history[0].passed is True

    def test_allocate_new_lease_after_static_config(self, net):
        from app.schemas import DeviceUpdateRequest

        net.update_device(
            "phone-101",
            DeviceUpdateRequest(
                ip_mode="static", ip_address="10.10.20.50", subnet_mask="255.255.255.0",
                default_gateway="10.10.20.1", dns_server="10.10.10.6",
            ),
        )
        result = net.dhcp_allocate("phone-101")
        assert result["device"]["ip_mode"] == "dhcp"
        assert result["lease"]["ip_address"] in {f"10.10.20.{n}" for n in range(100, 200)}
        assert result["lease"]["ip_address"] not in {"10.10.20.102", "10.10.20.103"}
        assert result["device"]["connection_status"] == "online"

    def test_dhcp_disabled(self, net):
        net.update_settings(SettingsUpdateRequest(dhcp_enabled=False))
        exc = _error(lambda: net.dhcp_allocate("phone-101"))
        assert exc.status_code == 503
        assert exc.code == "DHCP_UNAVAILABLE"

    def test_dhcp_client_offline(self, net):
        net.wifi_disconnect("phone-101")
        exc = _error(lambda: net.dhcp_allocate("phone-101"))
        assert exc.status_code == 409
        assert exc.code == "CLIENT_OFFLINE"

    def test_dhcp_not_supported_for_router(self, net):
        exc = _error(lambda: net.dhcp_allocate("router"))
        assert exc.status_code == 400
        assert exc.code == "DHCP_NOT_SUPPORTED"

    def test_dhcp_server_offline(self, net):
        from app.schemas import DeviceUpdateRequest

        net.update_device("dhcp-service", DeviceUpdateRequest(powered_on=False))
        exc = _error(lambda: net.dhcp_allocate("phone-101"))
        assert exc.status_code == 503
        assert exc.code == "DHCP_UNAVAILABLE"

    def test_dhcp_pool_exhaustion(self, net, monkeypatch):
        monkeypatch.setitem(SEGMENTS[20], "dhcp_pool_start", "10.10.20.101")
        monkeypatch.setitem(SEGMENTS[20], "dhcp_pool_end", "10.10.20.102")
        # Phone 109's current lease is outside the shrunk pool, so it needs a new address.
        exc = _error(lambda: net.dhcp_allocate("phone-109"))
        assert exc.status_code == 409
        assert exc.code == "DHCP_POOL_EXHAUSTED"

    def test_dhcp_blocked_when_inter_vlan_routing_disabled(self, net):
        net.update_settings(SettingsUpdateRequest(inter_vlan_routing=False))
        exc = _error(lambda: net.dhcp_allocate("tv-105"))
        assert exc.status_code == 503
        assert "Inter-VLAN routing" in exc.message

    def test_lease_time_setting_is_used(self, net):
        net.update_settings(SettingsUpdateRequest(lease_hours=4))
        result = net.dhcp_allocate("phone-101")
        assert result["lease"]["lease_seconds"] == 4 * 3600


class TestDns:
    def test_resolve_cast_directory(self, net):
        result = net.dns_lookup("phone-101", "cast.hotelnet.local")
        assert result["passed"] is True
        assert result["status"] == "PASS"
        assert result["resolved_ip"] == "10.10.30.250"
        assert result["dns_server"] == "10.10.10.6"
        assert result["latency_ms"] is not None
        assert "resolved to 10.10.30.250" in result["message"]
        assert net.history[0].operation == "dns"

    def test_resolve_tv_hostname_case_insensitive(self, net):
        result = net.dns_lookup("phone-101", "TV-101.HotelNet.Local.")
        assert result["passed"] is True
        assert result["resolved_ip"] == "10.10.30.101"
        assert result["hostname"] == "tv-101.hotelnet.local"

    def test_dns_from_tv_to_hostname(self, net):
        result = net.dns_lookup("tv-101", "router.hotelnet.local")
        assert result["passed"] is True
        assert result["resolved_ip"] == "10.10.10.1"

    def test_unknown_hostname(self, net):
        result = net.dns_lookup("phone-101", "missing.hotelnet.local")
        assert result["passed"] is False
        assert result["code"] == "NXDOMAIN"
        assert "does not exist" in result["message"]
        assert result["recommendations"]

    def test_invalid_hostname(self, net):
        result = net.dns_lookup("phone-101", "bad host name")
        assert result["passed"] is False
        assert result["code"] == "INVALID_HOSTNAME"

    def test_dns_service_disabled(self, net):
        net.update_settings(SettingsUpdateRequest(dns_enabled=False))
        result = net.dns_lookup("phone-101", "cast.hotelnet.local")
        assert result["passed"] is False
        assert result["code"] == "DNS_SERVICE_DISABLED"
        assert result["likely_cause"]

    def test_dns_server_offline(self, net):
        from app.schemas import DeviceUpdateRequest

        net.update_device("dns-service", DeviceUpdateRequest(powered_on=False))
        result = net.dns_lookup("phone-101", "cast.hotelnet.local")
        assert result["passed"] is False
        assert result["code"] == "DNS_SERVER_OFFLINE"

    def test_wrong_dns_server_on_client(self, net):
        from app.schemas import DeviceUpdateRequest

        net.update_device("tv-102", DeviceUpdateRequest(ip_mode="static", dns_server="10.10.10.99"))
        result = net.dns_lookup("tv-102", "cast.hotelnet.local")
        assert result["passed"] is False
        assert result["code"] == "DNS_SERVER_UNREACHABLE"

    def test_dns_fails_when_inter_vlan_routing_disabled(self, net):
        net.update_settings(SettingsUpdateRequest(inter_vlan_routing=False))
        result = net.dns_lookup("phone-101", "cast.hotelnet.local")
        assert result["passed"] is False
        assert result["code"] == "ROUTING_DISABLED"
        # DNS server itself can still resolve local names.
        local = net.dns_lookup("dns-service", "cast.hotelnet.local")
        assert local["passed"] is True

    def test_dns_source_offline(self, net):
        net.wifi_disconnect("phone-101")
        result = net.dns_lookup("phone-101", "cast.hotelnet.local")
        assert result["passed"] is False
        assert result["code"] == "SOURCE_OFFLINE"

    def test_dns_source_without_ip(self, net):
        net.update_settings(SettingsUpdateRequest(dhcp_enabled=False))
        net.wifi_disconnect("phone-109")
        with_ip_none = net.devices["phone-109"]
        with_ip_none.ip_address = None
        with_ip_none.dhcp_lease = None
        with_ip_none.wifi_connected = True
        result = net.dns_lookup("phone-109", "cast.hotelnet.local")
        assert result["passed"] is False
        assert result["code"] == "SOURCE_IP_CONFIG"

    def test_dns_service_is_not_blocked_by_guest_isolation(self, net):
        net.update_settings(SettingsUpdateRequest(guest_isolation=True))
        result = net.dns_lookup("phone-101", "cast.hotelnet.local")
        assert result["passed"] is True


class TestWifiConnectHelpersForDhcp:
    def test_staff_ssid_moves_phone_to_management_vlan_and_pool(self, net):
        result = net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Staff", password="staff-2026")
        )
        phone = result["device"]
        assert phone["vlan_id"] == 10
        assert phone["ssid"] == "HotelNet-Staff"
        assert phone["ip_address"].startswith("10.10.10.")
        assert 100 <= int(phone["ip_address"].split(".")[-1]) <= 199
        assert phone["default_gateway"] == "10.10.10.1"
        assert phone["connection_status"] == "online"

    def test_dhcp_failure_when_connecting_after_dhcp_disabled(self, net):
        net.update_settings(SettingsUpdateRequest(dhcp_enabled=False))
        # Move to staff SSID: association succeeds, DHCP lease fails.
        result = net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Staff", password="staff-2026")
        )
        assert result["warning"] is not None
        assert "DHCP" in result["warning"]
        phone = result["device"]
        assert phone["wifi_connected"] is True
        assert phone["ip_address"] is None
        assert phone["connection_status"] == "degraded"
        assert "DHCP" in phone["status_reason"]

    def test_dhcp_after_connecting_back_to_guest(self, net):
        net.wifi_connect("phone-101", WifiConnectRequest(ssid="HotelNet-Staff", password="staff-2026"))
        result = net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026")
        )
        phone = result["device"]
        assert phone["vlan_id"] == 20
        assert phone["ip_address"].startswith("10.10.20.")
        assert phone["ssid"] == "HotelNet-Guest"

    def test_casting_still_works_from_staff_vlan(self, net):
        net.wifi_connect("phone-101", WifiConnectRequest(ssid="HotelNet-Staff", password="staff-2026"))
        result = diagnostics.run_casting(net, "phone-101", "tv-101")
        assert result["success"] is True
