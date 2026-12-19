"""IPAM, device inventory, configuration updates and topology tests."""

from __future__ import annotations

from app.catalog import SEGMENTS
from app.schemas import ApiError, DeviceUpdateRequest


def _update(net, device_id, **changes):
    return net.update_device(device_id, DeviceUpdateRequest(**changes))


def _error(callable_):
    try:
        callable_()
    except ApiError as exc:
        return exc
    raise AssertionError("Expected ApiError")


class TestBaselineNetwork:
    def test_device_inventory_counts(self, net):
        devices = net.list_devices()
        assert len(devices) == 27
        types = [d["type"] for d in devices]
        assert types.count("router") == 1
        assert types.count("switch") == 2
        assert types.count("access_point") == 2
        assert types.count("tv") == 10
        assert types.count("phone") == 10
        assert types.count("server") == 2

    def test_all_devices_online_at_baseline(self, net):
        devices = net.list_devices()
        assert all(d["connection_status"] == "online" for d in devices)
        summary = net.compute_summary()
        assert summary["totals"]["total_devices"] == 27
        assert summary["totals"]["online_devices"] == 27
        assert summary["totals"]["offline_devices"] == 0
        assert summary["totals"]["active_access_points"] == 2
        assert summary["totals"]["connected_tvs"] == 10
        assert summary["totals"]["current_issues"] == 0
        assert summary["issues"] == []

    def test_each_device_has_required_fields(self, net):
        for d in net.list_devices():
            for field in (
                "id", "name", "type", "ip_address", "subnet_mask", "default_gateway", "dns_server",
                "mac_address", "vlan_id", "connection_status",
            ):
                assert field in d, (d["id"], field)
            assert d["simulated"] is True
            assert d["mac_address"].count(":") == 5

    def test_subnets_and_gateways(self, net):
        phone = net.get_device_public("phone-101")
        assert phone["ip_address"] == "10.10.20.101"
        assert phone["subnet_mask"] == "255.255.255.0"
        assert phone["default_gateway"] == "10.10.20.1"
        assert phone["dns_server"] == "10.10.10.6"
        assert phone["vlan_id"] == 20
        assert phone["ssid"] == "HotelNet-Guest"
        tv = net.get_device_public("tv-101")
        assert tv["ip_address"] == "10.10.30.101"
        assert tv["default_gateway"] == "10.10.30.1"
        assert tv["vlan_id"] == 30
        assert tv["ip_mode"] == "dhcp"
        assert tv["dhcp_lease"]["ip_address"] == "10.10.30.101"
        router = net.get_device_public("router")
        assert router["ip_address"] == "10.10.10.1"
        assert router["wan_ip"] == "203.0.113.10"
        assert router["dns_server"] == "203.0.113.53"

    def test_segments_payload(self, net):
        payload = net.get_segments_payload()
        assert [s["vlan_id"] for s in payload["segments"]] == [10, 20, 30]
        by_vlan = {s["vlan_id"]: s for s in payload["segments"]}
        assert by_vlan[10]["cidr"] == "10.10.10.0/24"
        assert by_vlan[20]["cidr"] == "10.10.20.0/24"
        assert by_vlan[30]["cidr"] == "10.10.30.0/24"
        assert by_vlan[20]["gateway"] == "10.10.20.1"
        assert by_vlan[20]["dhcp_pool"] == {"start": "10.10.20.100", "end": "10.10.20.199", "size": 100}
        assert by_vlan[10]["device_count"] == 7
        assert by_vlan[20]["device_count"] == 10
        assert by_vlan[30]["device_count"] == 10
        assert payload["wan"]["cidr"] == "203.0.113.0/24"
        hosts = {r["hostname"]: r["ip_address"] for r in payload["dns_records"]}
        assert hosts["cast.hotelnet.local"] == "10.10.30.250"
        assert hosts["tv-101.hotelnet.local"] == "10.10.30.101"
        assert hosts["router.hotelnet.local"] == "10.10.10.1"
        assert len(payload["address_plan_notes"]) >= 4

    def test_leases_endpoint_data(self, net):
        leases = net.list_leases()
        assert len(leases) == 20
        by_device = {l["device_id"]: l for l in leases}
        assert by_device["phone-101"]["ip_address"] == "10.10.20.101"
        assert by_device["phone-101"]["hostname"] == "phone-101"
        assert by_device["phone-101"]["server_ip"] == "10.10.10.5"
        assert by_device["phone-101"]["lease_seconds"] == 24 * 3600
        assert 0 < by_device["phone-101"]["seconds_remaining"] <= 24 * 3600


class TestStaticConfigurationValidation:
    def test_valid_static_change_on_dhcp_phone(self, net):
        result = _update(
            net, "phone-101", ip_mode="static", ip_address="10.10.20.50", subnet_mask="255.255.255.0",
            default_gateway="10.10.20.1", dns_server="10.10.10.6",
        )
        assert result["device"]["ip_mode"] == "static"
        assert result["device"]["ip_address"] == "10.10.20.50"
        assert result["device"]["dhcp_lease"] is None
        assert result["warnings"] == []
        assert result["device"]["connection_status"] == "online"

    def test_static_address_inside_pool_warns(self, net):
        result = _update(
            net, "phone-102", ip_mode="static", ip_address="10.10.20.50", subnet_mask="255.255.255.0",
            default_gateway="10.10.20.1", dns_server="10.10.10.6",
        )
        assert result["warnings"] == []
        # .50 is outside .100-.199; use .150 for the warning.
        result2 = _update(
            net, "phone-102", ip_address="10.10.20.150",
        )
        assert any("inside the VLAN 20 DHCP pool" in w for w in result2["warnings"])

    def test_invalid_ip_rejected(self, net):
        exc = _error(lambda: _update(
            net, "phone-101", ip_mode="static", ip_address="10.10.20.999",
            subnet_mask="255.255.255.0", default_gateway="10.10.20.1", dns_server="10.10.10.6",
        ))
        assert exc.status_code == 422
        assert exc.code == "CONFIG_VALIDATION_ERROR"
        assert "ip_address" in exc.fields
        assert net.get_device_public("phone-101")["ip_address"] == "10.10.20.101"

    def test_invalid_mask_rejected(self, net):
        exc = _error(lambda: _update(
            net, "tv-101", ip_mode="static", ip_address="10.10.30.50",
            subnet_mask="255.0.255.0", default_gateway="10.10.30.1", dns_server="10.10.10.6",
        ))
        assert exc.status_code == 422
        assert "subnet_mask" in exc.fields

    def test_mask_not_matching_vlan_rejected(self, net):
        exc = _error(lambda: _update(
            net, "phone-101", ip_mode="static", ip_address="10.10.20.50",
            subnet_mask="255.255.255.128", default_gateway="10.10.20.1", dns_server="10.10.10.6",
        ))
        assert "subnet_mask" in exc.fields

    def test_ip_outside_vlan_rejected(self, net):
        exc = _error(lambda: _update(
            net, "phone-101", ip_mode="static", ip_address="10.10.30.50",
            subnet_mask="255.255.255.0", default_gateway="10.10.20.1", dns_server="10.10.10.6",
        ))
        assert "ip_address" in exc.fields

    def test_gateway_outside_subnet_rejected(self, net):
        exc = _error(lambda: _update(
            net, "phone-101", ip_mode="static", ip_address="10.10.20.50",
            subnet_mask="255.255.255.0", default_gateway="10.10.21.1", dns_server="10.10.10.6",
        ))
        assert "default_gateway" in exc.fields

    def test_wrong_gateway_inside_subnet_is_accepted_with_warning(self, net):
        result = _update(
            net, "tv-101", ip_mode="static", ip_address="10.10.30.101", subnet_mask="255.255.255.0",
            default_gateway="10.10.30.254", dns_server="10.10.10.6",
        )
        assert any("not the router address" in w for w in result["warnings"])
        assert result["device"]["connection_status"] == "degraded"
        assert "gateway" in result["device"]["status_reason"].lower()

    def test_dhcp_fields_cannot_be_edited_directly(self, net):
        exc = _error(lambda: _update(net, "tv-101", default_gateway="10.10.30.254"))
        assert exc.status_code == 422
        assert "IP settings are managed by DHCP" in exc.message

    def test_duplicate_ip_rejected(self, net):
        exc = _error(lambda: _update(
            net, "phone-101", ip_mode="static", ip_address="10.10.20.102",
            subnet_mask="255.255.255.0", default_gateway="10.10.20.1", dns_server="10.10.10.6",
        ))
        assert exc.status_code == 409
        assert exc.code == "DUPLICATE_IP"
        assert "Guest Phone 102" in exc.fields["ip_address"]

    def test_router_configuration_update(self, net):
        result = _update(net, "router", ip_address="10.10.10.20", default_gateway="10.10.10.20")
        assert result["device"]["ip_address"] == "10.10.10.20"
        assert result["device"]["default_gateway"] == "10.10.10.20"
        assert result["device"]["wan_ip"] == "203.0.113.10"

    def test_infrastructure_rejects_dhcp_mode(self, net):
        exc = _error(lambda: _update(net, "core-switch", ip_mode="dhcp"))
        assert exc.status_code == 422

    def test_phone_vlan_cannot_be_changed_directly(self, net):
        exc = _error(lambda: _update(net, "phone-101", vlan_id=30))
        assert exc.status_code == 422
        assert "SSID" in exc.message

    def test_infra_vlan_cannot_be_changed(self, net):
        exc = _error(lambda: _update(net, "core-switch", vlan_id=20))
        assert exc.status_code == 422

    def test_signal_strength_only_for_phones(self, net):
        exc = _error(lambda: _update(net, "tv-101", signal_strength=-50))
        assert exc.status_code == 422
        result = _update(net, "phone-103", signal_strength=-50)
        assert result["device"]["signal_strength"] == -50
        assert result["device"]["connection_status"] == "online"

    def test_discovery_toggle_only_for_tvs(self, net):
        exc = _error(lambda: _update(net, "phone-101", discovery_enabled=False))
        assert exc.status_code == 422
        result = _update(net, "tv-101", discovery_enabled=False)
        assert result["device"]["discovery_enabled"] is False

    def test_phone_network_flag_redirects_to_wifi_endpoints(self, net):
        exc = _error(lambda: _update(net, "phone-101", network_connected=False))
        assert exc.status_code == 422
        assert "Wi-Fi" in exc.message

    def test_null_fields_rejected(self, net):
        exc = _error(lambda: _update(net, "tv-101", powered_on=None))
        assert exc.status_code == 422
        assert "powered_on" in exc.fields

    def test_no_changes_is_harmless(self, net):
        result = net.update_device("tv-101", DeviceUpdateRequest())
        assert result["warnings"] == []
        assert result["device"]["id"] == "tv-101"

    def test_switch_to_static_requires_valid_existing_settings(self, net):
        # Switching to static keeps the DHCP-provided values and validates them.
        result = _update(net, "tv-105", ip_mode="static")
        assert result["device"]["ip_mode"] == "static"
        assert result["device"]["ip_address"] == "10.10.30.105"
        # 10.10.30.105 is inside the DHCP pool, so a caution is returned.
        assert any("DHCP pool" in w for w in result["warnings"])

    def test_switch_back_to_dhcp_renews_lease(self, net):
        _update(net, "phone-101", ip_mode="static", ip_address="10.10.20.50",
                subnet_mask="255.255.255.0", default_gateway="10.10.20.1", dns_server="10.10.10.6")
        result = _update(net, "phone-101", ip_mode="dhcp")
        assert result["device"]["ip_mode"] == "dhcp"
        assert result["device"]["ip_address"] in {f"10.10.20.{n}" for n in range(100, 200)}
        assert result["device"]["dhcp_lease"] is not None
        assert result["device"]["connection_status"] == "online"

    def test_switch_to_static_with_new_vlan_on_phone_rejected(self, net):
        exc = _error(lambda: _update(
            net, "phone-101", ip_mode="static", vlan_id=30,
        ))
        assert exc.status_code == 422
        assert "SSID" in exc.message


class TestVlanMoveAndConnectivity:
    def test_tv_can_be_moved_to_guest_vlan_and_gets_guest_lease(self, net):
        result = _update(net, "tv-105", vlan_id=20)
        tv = result["device"]
        assert tv["vlan_id"] == 20
        assert tv["ip_address"].startswith("10.10.20.")
        assert tv["ip_address"] not in {f"10.10.20.{n}" for n in range(101, 111)}
        assert tv["default_gateway"] == "10.10.20.1"
        assert tv["connection_status"] == "online"
        leases = {l["device_id"]: l for l in net.list_leases()}
        assert leases["tv-105"]["vlan_id"] == 20
        assert leases["tv-105"]["ip_address"] == tv["ip_address"]

    def test_tv_toggle_network_connected_changes_status_and_topology(self, net):
        result = _update(net, "tv-103", network_connected=False)
        assert result["device"]["connection_status"] == "offline"
        topo = net.get_topology()
        edge = next(e for e in topo["edges"] if e["id"] == "access-switch->tv-103")
        assert edge["status"] == "down"
        summary = net.compute_summary()
        assert summary["totals"]["offline_devices"] == 1
        assert summary["totals"]["connected_tvs"] == 9
        _update(net, "tv-103", network_connected=True)
        assert net.get_device_public("tv-103")["connection_status"] == "online"

    def test_tv_power_off(self, net):
        _update(net, "tv-104", powered_on=False)
        assert net.get_device_public("tv-104")["connection_status"] == "offline"
        assert "Powered off" in net.get_device_public("tv-104")["status_reason"]
        _update(net, "tv-104", powered_on=True)
        assert net.get_device_public("tv-104")["connection_status"] == "online"

    def test_access_point_outage_cascades_and_restores(self, net):
        result = _update(net, "ap-2", network_connected=False)
        assert result["device"]["connection_status"] == "offline"
        for n in range(106, 111):
            phone = net.get_device_public(f"phone-{n}")
            assert phone["connection_status"] == "offline"
            assert phone["wifi_connected"] is False
            assert "Access point unavailable" in phone["status_reason"]
        for n in range(101, 106):
            assert net.get_device_public(f"phone-{n}")["connection_status"] == "online"
        _update(net, "ap-2", network_connected=True)
        for n in range(106, 111):
            assert net.get_device_public(f"phone-{n}")["connection_status"] == "online"

    def test_access_switch_outage_cascades_to_tvs(self, net):
        _update(net, "access-switch", network_connected=False)
        for n in range(101, 111):
            assert net.get_device_public(f"tv-{n}")["connection_status"] == "offline"
        # Phones stay online because their path uses the APs.
        assert net.get_device_public("phone-101")["connection_status"] == "online"
        _update(net, "access-switch", network_connected=True)
        for n in range(101, 111):
            assert net.get_device_public(f"tv-{n}")["connection_status"] == "online"

    def test_core_switch_outage_cascades_to_everything_downstream(self, net):
        _update(net, "core-switch", network_connected=False)
        for n in range(101, 111):
            assert net.get_device_public(f"phone-{n}")["connection_status"] == "offline"
            assert net.get_device_public(f"tv-{n}")["connection_status"] == "offline"
        assert net.get_device_public("ap-1")["connection_status"] == "offline"
        _update(net, "core-switch", network_connected=True)
        for n in range(101, 111):
            assert net.get_device_public(f"phone-{n}")["connection_status"] == "online"
            assert net.get_device_public(f"tv-{n}")["connection_status"] == "online"

    def test_manual_disconnect_not_auto_restored_by_ap_restore(self, net):
        net.wifi_disconnect("phone-103")
        _update(net, "ap-1", network_connected=False)
        _update(net, "ap-1", network_connected=True)
        phone = net.get_device_public("phone-103")
        assert phone["wifi_connected"] is False
        assert "Disconnected by user" in phone["status_reason"]
        assert net.get_device_public("phone-101")["connection_status"] == "online"

    def test_router_power_off_does_not_change_switching_links_but_blocks_casting(self, net):
        _update(net, "router", powered_on=False)
        assert net.get_device_public("router")["connection_status"] == "offline"
        assert net.get_device_public("tv-101")["connection_status"] == "online"
        # Gateway check from a phone fails, while gateway check on the TV succeeds on-link.
        phones_gw = net.update_device  # noqa: F841
        from app import diagnostics
        from app.schemas import DiagnosticRequest

        res = diagnostics.run_diagnostic(
            net, DiagnosticRequest(source_id="phone-101", operation="gateway")
        )
        assert res["passed"] is False
        cast = diagnostics.run_casting(net, "phone-101", "tv-101")
        assert cast["success"] is False
        assert cast["failed_check"] == "vlan_compatibility"


class TestTopology:
    def test_topology_nodes_and_edges(self, net):
        topo = net.get_topology()
        node_ids = {n["id"] for n in topo["nodes"]}
        assert "internet" in node_ids
        assert len(node_ids) == 28  # 27 managed devices + simulated Internet
        edges = {e["id"]: e for e in topo["edges"]}
        for expected in (
            "internet->router", "router->core-switch", "core-switch->access-switch",
            "core-switch->ap-1", "core-switch->ap-2", "access-switch->tv-101",
            "ap-1->phone-101", "ap-2->phone-106",
        ):
            assert expected in edges, expected
        assert all(e["status"] == "up" for e in topo["edges"])
        assert edges["internet->router"]["kind"] == "wan"
        assert edges["ap-1->phone-101"]["kind"] == "wifi"
        assert "dBm" in edges["ap-1->phone-101"]["label"]

    def test_topology_reflects_faults(self, net):
        net.wifi_disconnect("phone-101")
        net.settings.internet_online = False
        edges = {e["id"]: e for e in net.get_topology()["edges"]}
        assert edges["ap-1->phone-101"]["status"] == "down"
        assert edges["internet->router"]["status"] == "down"
        internet = next(n for n in net.get_topology()["nodes"] if n["id"] == "internet")
        assert internet["connection_status"] == "offline"


class TestSettings:
    def test_settings_update_and_issues(self, net):
        from app.schemas import SettingsUpdateRequest

        assert net.compute_summary()["issues"] == []
        result = net.update_settings(SettingsUpdateRequest(guest_isolation=True, lease_hours=12))
        summary = result["summary"]
        assert summary["settings"]["guest_isolation"] is True
        assert summary["settings"]["lease_hours"] == 12
        ids = {i["id"] for i in summary["issues"]}
        assert "setting:guest_isolation" in ids
        assert summary["totals"]["current_issues"] == 1
        assert "guest_isolation" in summary["settings"]["explanations"]
        assert summary["settings"]["explanations"]["guest_isolation"]["description"]

    def test_reset_restores_baseline_and_clears_history(self, net):
        from app.schemas import SettingsUpdateRequest

        net.update_settings(SettingsUpdateRequest(dns_enabled=False))
        assert net.history
        net.reset()
        assert net.history == []
        assert net.settings.dns_enabled is True
        assert net.compute_summary()["totals"]["online_devices"] == 27
