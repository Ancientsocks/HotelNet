"""Wi-Fi simulation tests."""

from __future__ import annotations

from app import diagnostics
from app.schemas import ApiError, DeviceUpdateRequest, WifiConnectRequest


def _error(callable_):
    try:
        callable_()
    except ApiError as exc:
        return exc
    raise AssertionError("Expected ApiError")


class TestWifiNetworks:
    def test_network_catalogue(self, net):
        payload = net.get_wifi_networks()
        assert payload["simulated"] is True
        assert "does not measure real radio" in payload["note"]
        assert payload["weak_signal_threshold_dbm"] == -75
        names = [n["ssid"] for n in payload["networks"]]
        assert names == ["HotelNet-Guest", "HotelNet-Staff"]
        guest = payload["networks"][0]
        assert guest["vlan_id"] == 20
        assert guest["bands"] == ["2.4 GHz", "5 GHz"]
        assert guest["connected_device_count"] == 10
        assert len(guest["access_points"]) == 2
        for ap in guest["access_points"]:
            assert ap["ap_status"] == "online"
            assert len(ap["bands"]) == 2
            assert ap["bands"][0]["channel"] == 6
            assert ap["bands"][1]["channel"] == 36
        ap1 = guest["access_points"][0]
        assert ap1["ap_id"] == "ap-1"
        ap1_total = sum(b["connected_count"] for b in ap1["bands"])
        ap2_total = sum(b["connected_count"] for b in guest["access_points"][1]["bands"])
        assert ap1_total == 5
        assert ap2_total == 5
        all_devices = [d for ap in guest["access_points"] for b in ap["bands"] for d in b["connected_devices"]]
        assert len(all_devices) == 10
        assert all(d["signal_ok"] for d in all_devices)
        staff = payload["networks"][1]
        assert staff["vlan_id"] == 10
        assert staff["connected_device_count"] == 0

    def test_catalogue_reflects_disconnect_and_ap_outage(self, net):
        net.wifi_disconnect("phone-101")
        net.update_device("ap-2", DeviceUpdateRequest(network_connected=False))
        guest = net.get_wifi_networks()["networks"][0]
        assert guest["connected_device_count"] == 4
        ap2 = guest["access_points"][1]
        assert ap2["ap_status"] == "offline"
        assert sum(b["connected_count"] for b in ap2["bands"]) == 0


class TestWifiConnect:
    def test_disconnect_and_reconnect(self, net):
        result = net.wifi_disconnect("phone-101")
        phone = result["device"]
        assert phone["wifi_connected"] is False
        assert phone["connection_status"] == "offline"
        assert "Disconnected by user" in phone["status_reason"]
        # IP settings and lease are kept.
        assert phone["ip_address"] == "10.10.20.101"
        assert phone["dhcp_lease"]["ip_address"] == "10.10.20.101"

        joined = net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026")
        )
        phone = joined["device"]
        assert phone["wifi_connected"] is True
        assert phone["connection_status"] == "online"
        assert phone["last_failure"] is None
        assert joined["warning"] is None

    def test_disconnect_is_idempotent(self, net):
        net.wifi_disconnect("phone-101")
        second = net.wifi_disconnect("phone-101")
        assert "already disconnected" in second["message"]
        assert second["device"]["last_failure"] == "Disconnected by user"

    def test_wrong_password_rejected(self, net):
        net.wifi_disconnect("phone-102")
        exc = _error(lambda: net.wifi_connect(
            "phone-102", WifiConnectRequest(ssid="HotelNet-Guest", password="wrong-password")
        ))
        assert exc.status_code == 401
        assert exc.code == "WIFI_AUTH_FAILED"
        assert "rejected" in exc.message
        phone = net.get_device_public("phone-102")
        assert phone["wifi_connected"] is False
        assert phone["last_failure"] == "Incorrect Wi-Fi password"
        # Failed Wi-Fi joins are written to the log.
        assert net.history[0].kind == "wifi"
        assert net.history[0].passed is False

    def test_wrong_password_when_already_connected_keeps_connection(self, net):
        exc = _error(lambda: net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Guest", password="nope")
        ))
        assert exc.code == "WIFI_AUTH_FAILED"
        phone = net.get_device_public("phone-101")
        assert phone["wifi_connected"] is True
        assert phone["connection_status"] == "online"

    def test_correct_password_after_failure_clears_failure(self, net):
        net.wifi_disconnect("phone-104")
        _error(lambda: net.wifi_connect("phone-104", WifiConnectRequest(ssid="HotelNet-Guest", password="bad")))
        assert net.get_device_public("phone-104")["last_failure"] == "Incorrect Wi-Fi password"
        result = net.wifi_connect("phone-104", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026"))
        assert result["device"]["connection_status"] == "online"
        assert result["device"]["last_failure"] is None

    def test_unknown_ssid_and_unknown_ap(self, net):
        exc = _error(lambda: net.wifi_connect("phone-101", WifiConnectRequest(ssid="FreeWiFi", password="x")))
        assert exc.status_code == 404
        assert exc.code == "SSID_NOT_FOUND"
        exc2 = _error(lambda: net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026", ap_id="ap-99")
        ))
        assert exc2.status_code == 404
        assert exc2.code == "AP_NOT_FOUND"

    def test_only_phones_can_join(self, net):
        exc = _error(lambda: net.wifi_connect(
            "tv-101", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026")
        ))
        assert exc.status_code == 400
        assert exc.code == "NOT_A_PHONE"
        exc2 = _error(lambda: net.wifi_disconnect("tv-101"))
        assert exc2.code == "NOT_A_PHONE"

    def test_powered_off_phone_cannot_join(self, net):
        net.update_device("phone-101", DeviceUpdateRequest(powered_on=False))
        exc = _error(lambda: net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026")
        ))
        assert exc.status_code == 409
        assert exc.code == "PHONE_POWERED_OFF"

    def test_ap_unavailable(self, net):
        net.update_device("ap-2", DeviceUpdateRequest(network_connected=False))
        exc = _error(lambda: net.wifi_connect(
            "phone-108", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026", ap_id="ap-2")
        ))
        assert exc.status_code == 503
        assert exc.code == "AP_UNAVAILABLE"
        # Without an explicit AP, the join falls back to an online AP (AP1) when it is not pinned.
        ok = net.wifi_connect(
            "phone-108", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026")
        )
        assert ok["device"]["ap_id"] == "ap-1"
        assert ok["device"]["connection_status"] == "online"

    def test_all_aps_unavailable(self, net):
        net.update_device("ap-1", DeviceUpdateRequest(network_connected=False))
        net.update_device("ap-2", DeviceUpdateRequest(network_connected=False))
        exc = _error(lambda: net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026")
        ))
        assert exc.status_code == 503
        assert exc.code == "AP_UNAVAILABLE"

    def test_switching_ap_changes_simulated_signal_and_band(self, net):
        result = net.wifi_connect(
            "phone-101",
            WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026", ap_id="ap-2", band="2.4 GHz"),
        )
        phone = result["device"]
        assert phone["ap_id"] == "ap-2"
        assert phone["band"] == "2.4 GHz"
        assert phone["signal_strength"] != -54
        assert phone["signal_strength"] >= -75
        assert phone["connection_status"] == "online"

    def test_same_ap_reconnect_keeps_weak_signal_and_warns(self, net):
        net.devices["phone-103"].signal_strength = -88
        assert net.get_device_public("phone-103")["connection_status"] == "degraded"
        result = net.wifi_connect(
            "phone-103", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026", ap_id="ap-1")
        )
        assert result["device"]["signal_strength"] == -88
        assert result["warning"] is not None
        assert "weak" in result["warning"].lower()
        # Moving to AP2 improves the simulated signal enough for casting.
        moved = net.wifi_connect(
            "phone-103", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026", ap_id="ap-2")
        )
        assert moved["device"]["signal_strength"] >= -75
        assert moved["warning"] is None
        assert diagnostics.run_casting(net, "phone-103", "tv-103")["success"] is True

    def test_staff_ssid_vlan_and_dhcp_pool(self, net):
        result = net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Staff", password="staff-2026")
        )
        phone = result["device"]
        assert phone["vlan_id"] == 10
        assert phone["vlan_name"] == "Management"
        assert phone["ip_address"] == "10.10.10.100"
        assert phone["subnet_mask"] == "255.255.255.0"
        assert phone["default_gateway"] == "10.10.10.1"
        assert phone["dhcp_lease"]["ip_address"] == "10.10.10.100"
        assert result["message"].count("VLAN") >= 1
        # The old Guest lease is gone; the new lease is in the Management pool.
        leases = {l["device_id"]: l for l in net.list_leases()}
        assert leases["phone-101"]["vlan_id"] == 10
        # Reconnecting to guest moves the phone back to VLAN 20 and the guest pool.
        back = net.wifi_connect(
            "phone-101", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026")
        )
        assert back["device"]["vlan_id"] == 20
        assert back["device"]["ip_address"].startswith("10.10.20.")

    def test_wrong_staff_password(self, net):
        net.wifi_disconnect("phone-105")
        exc = _error(lambda: net.wifi_connect(
            "phone-105", WifiConnectRequest(ssid="HotelNet-Staff", password="sunrise2026")
        ))
        assert exc.code == "WIFI_AUTH_FAILED"
        assert "sunrise2026" not in exc.message  # message does not include the wrong password

    def test_phone_without_ip_after_dhcp_failure_can_recover_when_dhcp_returns(self, net):
        from app.schemas import SettingsUpdateRequest

        # Phone 109 has no lease (as after a failed DHCP exchange) and DHCP is down.
        phone = net.devices["phone-109"]
        phone.ip_address = None
        phone.dhcp_lease = None
        phone.wifi_connected = False
        net.update_settings(SettingsUpdateRequest(dhcp_enabled=False))
        res = net.wifi_connect("phone-109", WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026"))
        assert res["warning"] is not None
        assert "DHCP" in res["warning"]
        assert res["device"]["ip_address"] is None
        assert res["device"]["connection_status"] == "degraded"
        net.update_settings(SettingsUpdateRequest(dhcp_enabled=True))
        dhcp = net.dhcp_allocate("phone-109")
        assert dhcp["device"]["connection_status"] == "online"
        # A fresh lease gets the first free address in the Guest pool.
        assert dhcp["device"]["ip_address"] == "10.10.20.100"
        assert dhcp["device"]["ip_address"] == dhcp["lease"]["ip_address"]
