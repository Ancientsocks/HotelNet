"""REST API tests: routes, status codes, structured errors and end-to-end flows."""

from __future__ import annotations

from app.main import engine


def _error(response):
    body = response.json()
    assert "error" in body, body
    err = body["error"]
    assert {"code", "message", "fields", "details"} <= set(err)
    return err


class TestGeneralAndOverview:
    def test_health(self, client):
        response = client.get("/api/health")
        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "ok"
        assert body["simulated"] is True
        assert "not" in body["simulation_note"].lower() or "software" in body["simulation_note"].lower()

    def test_summary(self, client):
        body = client.get("/api/network/summary").json()
        totals = body["totals"]
        assert totals["total_devices"] == 27
        assert totals["online_devices"] == 27
        assert totals["offline_devices"] == 0
        assert totals["active_access_points"] == 2
        assert totals["connected_tvs"] == 10
        assert totals["current_issues"] == 0
        assert body["issues"] == []
        assert body["services"]["dhcp"]["status"] == "running"
        assert body["services"]["dns"]["status"] == "running"
        assert body["settings"]["explanations"]["dhcp_enabled"]["label"]
        assert body["simulated"] is True
        assert body["cast"]["control_port"] == 8009

    def test_topology(self, client):
        body = client.get("/api/network/topology").json()
        assert len(body["nodes"]) == 28
        ids = {e["id"] for e in body["edges"]}
        assert {"internet->router", "router->core-switch", "core-switch->access-switch",
                "core-switch->ap-1", "core-switch->ap-2", "access-switch->tv-110",
                "ap-2->phone-110"} <= ids
        assert body["simulated"] is True

    def test_segments(self, client):
        body = client.get("/api/network/segments").json()
        assert [s["vlan_id"] for s in body["segments"]] == [10, 20, 30]
        assert body["segments"][1]["dhcp_pool"]["size"] == 100
        assert body["wan"]["cidr"] == "203.0.113.0/24"
        assert any(r["hostname"] == "cast.hotelnet.local" for r in body["dns_records"])

    def test_settings_get_and_update(self, client):
        settings = client.get("/api/network/settings").json()
        assert settings["guest_isolation"] is False
        assert settings["lease_hours"] == 24
        assert "explanations" in settings
        response = client.put("/api/network/settings", json={"guest_isolation": True, "lease_hours": 8})
        assert response.status_code == 200
        body = response.json()
        assert body["summary"]["settings"]["guest_isolation"] is True
        assert body["summary"]["settings"]["lease_hours"] == 8
        assert body["summary"]["totals"]["current_issues"] == 1
        # Reset puts everything back.
        reset = client.post("/api/network/reset")
        assert reset.status_code == 200
        assert reset.json()["summary"]["settings"]["guest_isolation"] is False
        assert reset.json()["summary"]["totals"]["current_issues"] == 0

    def test_settings_validation(self, client):
        response = client.put("/api/network/settings", json={"lease_hours": 0})
        assert response.status_code == 422
        err = _error(response)
        assert err["code"] == "VALIDATION_ERROR"
        assert "lease_hours" in err["fields"]

        response2 = client.put("/api/network/settings", json={"unknown_setting": True})
        assert response2.status_code == 422
        assert _error(response2)["code"] == "VALIDATION_ERROR"

        response3 = client.put("/api/network/settings", json={"guest_isolation": None})
        assert response3.status_code == 422
        assert "guest_isolation" in _error(response3)["fields"]

    def test_unknown_route_is_structured(self, client):
        response = client.get("/api/does-not-exist")
        assert response.status_code == 404
        assert _error(response)["code"] == "NOT_FOUND"


class TestDevicesApi:
    def test_list_devices(self, client):
        body = client.get("/api/devices").json()
        assert body["count"] == 27
        assert len(body["devices"]) == 27
        assert all("connection_status" in d for d in body["devices"])

    def test_get_device_and_404(self, client):
        response = client.get("/api/devices/tv-101")
        assert response.status_code == 200
        assert response.json()["name"] == "TV-101"
        missing = client.get("/api/devices/tv-999")
        assert missing.status_code == 404
        assert _error(missing)["code"] == "DEVICE_NOT_FOUND"

    def test_update_device_success(self, client):
        response = client.put(
            "/api/devices/phone-101",
            json={
                "ip_mode": "static",
                "ip_address": "10.10.20.50",
                "subnet_mask": "255.255.255.0",
                "default_gateway": "10.10.20.1",
                "dns_server": "10.10.10.6",
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert body["device"]["ip_address"] == "10.10.20.50"
        assert body["warnings"] == []
        # The change is reflected in the next GET and in the summary.
        assert client.get("/api/devices/phone-101").json()["ip_mode"] == "static"

    def test_update_device_validation_errors(self, client):
        response = client.put("/api/devices/phone-101", json={"ip_mode": "static", "ip_address": "not-an-ip"})
        assert response.status_code == 422
        err = _error(response)
        assert err["code"] == "CONFIG_VALIDATION_ERROR"
        assert "ip_address" in err["fields"]

        duplicate = client.put(
            "/api/devices/phone-101",
            json={
                "ip_mode": "static", "ip_address": "10.10.20.102", "subnet_mask": "255.255.255.0",
                "default_gateway": "10.10.20.1", "dns_server": "10.10.10.6",
            },
        )
        assert duplicate.status_code == 409
        err = _error(duplicate)
        assert err["code"] == "DUPLICATE_IP"
        assert "10.10.20.102" in err["fields"]["ip_address"]

    def test_extra_field_and_bad_types_rejected(self, client):
        extra = client.put("/api/devices/tv-101", json={"mac_address": "AA:BB:CC:DD:EE:FF"})
        assert extra.status_code == 422
        assert _error(extra)["code"] == "VALIDATION_ERROR"
        assert "mac_address" in _error(extra)["fields"]

        bad_type = client.put("/api/devices/tv-101", json={"powered_on": "maybe"})
        assert bad_type.status_code == 422
        err = _error(bad_type)
        assert err["code"] == "VALIDATION_ERROR"
        assert "powered_on" in err["fields"]

        bad_signal = client.put("/api/devices/phone-101", json={"signal_strength": 10})
        assert bad_signal.status_code == 422

    def test_update_unknown_device(self, client):
        response = client.put("/api/devices/nope", json={"powered_on": False})
        assert response.status_code == 404
        assert _error(response)["code"] == "DEVICE_NOT_FOUND"

    def test_malformed_json_rejected(self, client):
        response = client.put(
            "/api/devices/tv-101", content="{not json", headers={"Content-Type": "application/json"}
        )
        assert response.status_code == 422
        assert _error(response)["code"] == "VALIDATION_ERROR"

    def test_tv_config_change_shows_effect_on_summary_and_diagnostics(self, client):
        response = client.put("/api/devices/tv-103", json={"network_connected": False})
        assert response.status_code == 200
        assert response.json()["device"]["connection_status"] == "offline"
        summary = client.get("/api/network/summary").json()
        assert summary["totals"]["online_devices"] == 26
        assert summary["totals"]["offline_devices"] == 1
        assert summary["totals"]["connected_tvs"] == 9
        assert any(i["id"] == "device:tv-103" for i in summary["issues"])
        cast = client.post("/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-103"}).json()
        assert cast["success"] is False
        assert cast["failed_check"] == "tv_network"


class TestWifiApi:
    def test_network_list(self, client):
        body = client.get("/api/wifi/networks").json()
        assert len(body["networks"]) == 2
        assert body["networks"][0]["connected_device_count"] == 10
        assert body["weak_signal_threshold_dbm"] == -75

    def test_connect_disconnect_flow(self, client):
        disconnect = client.post("/api/devices/phone-101/wifi/disconnect")
        assert disconnect.status_code == 200
        assert disconnect.json()["device"]["wifi_connected"] is False

        wrong = client.post(
            "/api/devices/phone-101/wifi/connect",
            json={"ssid": "HotelNet-Guest", "password": "wrong"},
        )
        assert wrong.status_code == 401
        err = _error(wrong)
        assert err["code"] == "WIFI_AUTH_FAILED"

        right = client.post(
            "/api/devices/phone-101/wifi/connect",
            json={"ssid": "HotelNet-Guest", "password": "sunrise2026"},
        )
        assert right.status_code == 200
        body = right.json()
        assert body["device"]["wifi_connected"] is True
        assert body["device"]["connection_status"] == "online"
        assert body["simulated"] is True

    def test_connect_validation(self, client):
        missing = client.post("/api/devices/phone-101/wifi/connect", json={"password": "x"})
        assert missing.status_code == 422
        assert "ssid" in _error(missing)["fields"]

        bad_band = client.post(
            "/api/devices/phone-101/wifi/connect",
            json={"ssid": "HotelNet-Guest", "password": "sunrise2026", "band": "6 GHz"},
        )
        assert bad_band.status_code == 422

        not_phone = client.post(
            "/api/devices/tv-101/wifi/disconnect",
        )
        assert not_phone.status_code == 400
        assert _error(not_phone)["code"] == "NOT_A_PHONE"

    def test_unknown_device_wifi(self, client):
        response = client.post("/api/devices/phone-999/wifi/disconnect")
        assert response.status_code == 404
        assert _error(response)["code"] == "DEVICE_NOT_FOUND"


class TestSimulationApi:
    def test_leases(self, client):
        body = client.get("/api/ipam/leases").json()
        assert body["count"] == 20
        assert body["leases"][0]["device_id"].startswith(("phone-", "tv-"))

    def test_dhcp_simulation(self, client):
        response = client.post("/api/simulate/dhcp", json={"device_id": "phone-101"})
        assert response.status_code == 200
        body = response.json()
        assert body["lease"]["ip_address"] == "10.10.20.101"
        assert body["device"]["simulated"] is True

        client.put("/api/network/settings", json={"dhcp_enabled": False})
        failed = client.post("/api/simulate/dhcp", json={"device_id": "phone-101"})
        assert failed.status_code == 503
        err = _error(failed)
        assert err["code"] == "DHCP_UNAVAILABLE"

        missing = client.post("/api/simulate/dhcp", json={})
        assert missing.status_code == 422
        assert "device_id" in _error(missing)["fields"]

    def test_dns_simulation(self, client):
        ok = client.post("/api/simulate/dns", json={"device_id": "phone-101", "hostname": "cast.hotelnet.local"})
        assert ok.status_code == 200
        body = ok.json()
        assert body["passed"] is True
        assert body["resolved_ip"] == "10.10.30.250"
        assert body["simulated"] is True

        nx = client.post("/api/simulate/dns", json={"device_id": "phone-101", "hostname": "missing.hotelnet.local"})
        assert nx.status_code == 200
        assert nx.json()["passed"] is False
        assert nx.json()["code"] == "NXDOMAIN"

        missing = client.post("/api/simulate/dns", json={"device_id": "phone-101"})
        assert missing.status_code == 422
        assert "hostname" in _error(missing)["fields"]

        unknown = client.post("/api/simulate/dns", json={"device_id": "nope", "hostname": "cast.hotelnet.local"})
        assert unknown.status_code == 404

    def test_dns_simulation_disabled_service(self, client):
        client.put("/api/network/settings", json={"dns_enabled": False})
        body = client.post("/api/simulate/dns", json={"device_id": "phone-107", "hostname": "cast.hotelnet.local"}).json()
        assert body["passed"] is False
        assert body["code"] == "DNS_SERVICE_DISABLED"

    def test_ping_simulation(self, client):
        response = client.post("/api/simulate/ping", json={"source_id": "phone-101", "destination_id": "tv-101"})
        assert response.status_code == 200
        body = response.json()
        assert body["success"] is True
        assert body["packets_sent"] == 4
        assert body["packets_received"] == 4
        assert body["packet_loss_percent"] == 0
        assert isinstance(body["rtt_ms"], int)
        assert body["simulated"] is True
        assert body["likely_cause"] is None
        assert body["recommendations"]
        assert body["history_id"]

        by_ip = client.post("/api/simulate/ping", json={"source_id": "phone-101", "target_ip": "203.0.113.1"}).json()
        assert by_ip["success"] is True

        failed = client.post("/api/simulate/ping", json={"source_id": "phone-101", "target_ip": "10.10.30.254"}).json()
        assert failed["success"] is False
        assert failed["packets_received"] == 0
        assert failed["packet_loss_percent"] == 100
        assert failed["rtt_ms"] is None
        assert failed["likely_cause"]
        _ = engine

    def test_ping_validation(self, client):
        no_target = client.post("/api/simulate/ping", json={"source_id": "phone-101"})
        assert no_target.status_code == 422
        assert _error(no_target)["code"] == "TARGET_REQUIRED"
        unknown_source = client.post(
            "/api/simulate/ping", json={"source_id": "nope", "destination_id": "tv-101"}
        )
        assert unknown_source.status_code == 404
        extra = client.post(
            "/api/simulate/ping",
            json={"source_id": "phone-101", "destination_id": "tv-101", "packet_size": 9999},
        )
        assert extra.status_code == 422
        assert _error(extra)["code"] == "VALIDATION_ERROR"


class TestDiagnosticsApi:
    def test_each_diagnostic_operation(self, client):
        cases = [
            ({"source_id": "phone-101", "destination_id": "tv-101", "operation": "ping"}, True),
            ({"source_id": "phone-101", "operation": "ip_config"}, True),
            ({"source_id": "phone-101", "operation": "dns", "hostname": "cast.hotelnet.local"}, True),
            ({"source_id": "phone-101", "operation": "gateway"}, True),
            ({"source_id": "phone-101", "destination_id": "tv-101", "operation": "discovery"}, True),
            ({"source_id": "phone-101", "destination_id": "tv-101", "operation": "vlan"}, True),
            ({"source_id": "phone-101", "destination_id": "tv-101", "operation": "port", "port": 8009}, True),
        ]
        for payload, expected_pass in cases:
            response = client.post("/api/diagnostics/run", json=payload)
            assert response.status_code == 200, payload
            body = response.json()
            assert body["passed"] is expected_pass, (payload, body)
            assert body["status"] == "PASS"
            assert body["simulated"] is True
            assert body["what_checked"]
            assert body["why"]
            assert body["recommendations"]
            assert body["operation"] == payload["operation"]
            assert body["id"]
            assert body["timestamp"]

    def test_diagnostic_validation_errors(self, client):
        bad_op = client.post("/api/diagnostics/run", json={"source_id": "phone-101", "operation": "scan"})
        assert bad_op.status_code == 422
        err = _error(bad_op)
        assert err["code"] == "VALIDATION_ERROR"
        assert "operation" in err["fields"]

        missing_dest = client.post("/api/diagnostics/run", json={"source_id": "phone-101", "operation": "vlan"})
        assert missing_dest.status_code == 422
        assert _error(missing_dest)["code"] == "DESTINATION_REQUIRED"

        bad_port = client.post(
            "/api/diagnostics/run",
            json={"source_id": "phone-101", "destination_id": "tv-101", "operation": "port", "port": 70000},
        )
        assert bad_port.status_code == 422
        assert _error(bad_port)["code"] == "VALIDATION_ERROR"

        missing_source = client.post("/api/diagnostics/run", json={"operation": "gateway"})
        assert missing_source.status_code == 422

        unknown = client.post("/api/diagnostics/run", json={"source_id": "nope", "operation": "gateway"})
        assert unknown.status_code == 404
        assert _error(unknown)["code"] == "DEVICE_NOT_FOUND"

    def test_casting_api_success_and_failure(self, client):
        ok = client.post("/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-101"})
        assert ok.status_code == 200
        body = ok.json()
        assert body["success"] is True
        assert len(body["checks"]) == 9
        assert body["failed_check"] is None
        assert body["simulated"] is True
        assert body["summary"]
        assert body["details"]["simulated"] is True

        # Simulate the "TV online but cast port blocked" fault.
        client.put("/api/network/settings", json={"cast_port_open": False})
        failed = client.post("/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-101"})
        assert failed.status_code == 200
        body = failed.json()
        assert body["success"] is False
        assert body["status"] == "FAIL"
        checks = {c["id"]: c for c in body["checks"]}
        assert checks["tv_powered"]["status"] == "PASS"
        assert checks["tv_network"]["status"] == "PASS"
        assert checks["discovery"]["status"] == "PASS"
        assert checks["communication_rules"]["status"] == "FAIL"
        assert body["failed_check"] == "communication_rules"
        assert body["likely_cause"]
        assert body["recommendations"]
        for check in body["checks"]:
            assert check["what_checked"]
            assert check["why"]

    def test_casting_api_errors(self, client):
        unknown = client.post("/api/diagnostics/casting", json={"phone_id": "phone-999", "tv_id": "tv-101"})
        assert unknown.status_code == 404
        wrong_type = client.post("/api/diagnostics/casting", json={"phone_id": "tv-101", "tv_id": "tv-102"})
        assert wrong_type.status_code == 400
        assert _error(wrong_type)["code"] == "INVALID_DEVICE_TYPE"
        missing = client.post("/api/diagnostics/casting", json={"phone_id": "phone-101"})
        assert missing.status_code == 422
        assert "tv_id" in _error(missing)["fields"]
        extra = client.post(
            "/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-101", "force": True}
        )
        assert extra.status_code == 422

    def test_history_api(self, client):
        client.post("/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-101"})
        client.post("/api/diagnostics/run", json={"source_id": "phone-101", "destination_id": "tv-101", "operation": "ping"})
        client.post("/api/diagnostics/run", json={"source_id": "phone-101", "operation": "ip_config"})
        response = client.get("/api/diagnostics/history")
        assert response.status_code == 200
        body = response.json()
        assert body["count"] == 3
        assert body["items"][0]["operation"] == "ip_config"
        assert body["items"][1]["operation"] == "ping"
        assert body["items"][2]["kind"] == "casting"

        filtered = client.get("/api/diagnostics/history?kind=casting").json()
        assert filtered["count"] == 1
        assert filtered["items"][0]["kind"] == "casting"

        limited = client.get("/api/diagnostics/history?limit=1").json()
        assert limited["count"] == 1

        bad_kind = client.get("/api/diagnostics/history?kind=unknown")
        assert bad_kind.status_code == 422
        assert _error(bad_kind)["code"] == "VALIDATION_ERROR"

        bad_limit = client.get("/api/diagnostics/history?limit=0")
        assert bad_limit.status_code == 422

        cleared = client.delete("/api/diagnostics/history")
        assert cleared.status_code == 200
        assert cleared.json()["cleared"] == 3
        assert client.get("/api/diagnostics/history").json()["count"] == 0

    def test_history_shows_latest_first_after_reset(self, client):
        client.post("/api/diagnostics/run", json={"source_id": "phone-101", "operation": "gateway"})
        client.post("/api/network/reset")
        assert client.get("/api/diagnostics/history").json()["count"] == 0


class TestScenariosApi:
    def test_list_scenarios(self, client):
        body = client.get("/api/scenarios").json()
        assert len(body["scenarios"]) == 12
        assert len(body["modes"]) == 2
        first = body["scenarios"][0]
        assert first["number"] == 1
        assert first["affected_devices"][0]["id"] == "tv-103"
        assert "root_cause" not in first

    def test_active_when_none(self, client):
        body = client.get("/api/scenarios/active").json()
        assert body == {"active": False, "state": None}

    def test_full_scenario_flow_via_api(self, client):
        started = client.post("/api/scenarios/tv-disconnected/execute", json={"mode": "training"})
        assert started.status_code == 200
        state = started.json()
        assert state["scenario"]["id"] == "tv-disconnected"
        assert state["mode"] == "training"
        assert state["diagnosed"] is False
        assert state["root_cause"] is None
        assert len(state["test_presets"]) == 3

        active = client.get("/api/scenarios/active").json()
        assert active["active"] is True
        assert active["state"]["scenario"]["id"] == "tv-disconnected"

        # Reveal too early.
        too_early = client.post("/api/scenarios/active/reveal")
        assert too_early.status_code == 409
        assert _error(too_early)["code"] == "NOT_DIAGNOSED"

        # Run the guided tests.
        preset = state["test_presets"][0]
        d1 = client.post(
            "/api/diagnostics/run",
            json={"source_id": preset["source_id"], "operation": preset["operation"]},
        )
        assert d1.status_code == 200
        assert d1.json()["passed"] is False

        ipreset = state["test_presets"][1]
        d2 = client.post(
            "/api/diagnostics/run",
            json={
                "source_id": ipreset["source_id"],
                "destination_id": ipreset["destination_id"],
                "operation": ipreset["operation"],
            },
        )
        assert d2.json()["passed"] is False

        cpreset = state["test_presets"][2]
        cast = client.post(
            "/api/diagnostics/casting",
            json={"phone_id": cpreset["source_id"], "tv_id": cpreset["destination_id"]},
        ).json()
        assert cast["success"] is False
        assert cast["failed_check"] == "tv_network"

        diagnosed = client.get("/api/scenarios/active").json()["state"]
        assert diagnosed["diagnosed"] is True
        assert diagnosed["root_cause"] is None
        assert len(diagnosed["completed_tests"]) == 3

        # Fix before reveal is rejected.
        fix_early = client.post("/api/scenarios/active/fix")
        assert fix_early.status_code == 409
        assert _error(fix_early)["code"] == "REVEAL_REQUIRED"

        revealed = client.post("/api/scenarios/active/reveal")
        assert revealed.status_code == 200
        rstate = revealed.json()
        assert rstate["root_cause_revealed"] is True
        assert "Ethernet link" in rstate["root_cause"]
        assert len(rstate["solution"]) >= 3
        assert rstate["learning"]

        fix = client.post("/api/scenarios/active/fix")
        assert fix.status_code == 200
        fbody = fix.json()
        assert fbody["resolved"] is True
        assert fbody["verification"]["success"] is True
        assert fbody["state"]["resolved"] is True

        # Network is healthy again.
        summary = client.get("/api/network/summary").json()
        assert summary["totals"]["online_devices"] == 27
        assert summary["totals"]["current_issues"] == 0

        exited = client.post("/api/scenarios/active/exit")
        assert exited.status_code == 200
        assert exited.json()["was_active"] is True
        assert client.get("/api/scenarios/active").json()["active"] is False

    def test_execute_without_body_defaults_to_training(self, client):
        response = client.post("/api/scenarios/weak-wifi-signal/execute")
        assert response.status_code == 200
        assert response.json()["mode"] == "training"

    def test_challenge_mode_via_api(self, client):
        state = client.post("/api/scenarios/guest-isolation/execute", json={"mode": "challenge"}).json()
        assert state["mode"] == "challenge"
        assert state["training_steps"] == []
        assert state["test_presets"] == []
        assert state["challenge_note"]
        shot = client.post("/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-101"}).json()
        assert shot["failed_check"] == "guest_isolation"
        revealed = client.post("/api/scenarios/active/reveal").json()
        assert "Guest isolation is enabled" in revealed["root_cause"]

    def test_scenario_api_errors(self, client):
        unknown = client.post("/api/scenarios/not-real/execute", json={"mode": "training"})
        assert unknown.status_code == 404
        assert _error(unknown)["code"] == "SCENARIO_NOT_FOUND"

        bad_mode = client.post("/api/scenarios/tv-disconnected/execute", json={"mode": "expert"})
        assert bad_mode.status_code == 422
        err = _error(bad_mode)
        assert err["code"] == "VALIDATION_ERROR"
        assert "mode" in err["fields"]

        extra = client.post("/api/scenarios/tv-disconnected/execute", json={"mode": "training", "hints": False})
        assert extra.status_code == 422

        no_active_reveal = client.post("/api/scenarios/active/reveal")
        assert no_active_reveal.status_code == 409
        assert _error(no_active_reveal)["code"] == "NO_ACTIVE_SCENARIO"
        no_active_fix = client.post("/api/scenarios/active/fix")
        assert no_active_fix.status_code == 409

    def test_reset_during_scenario_clears_active_scenario(self, client):
        client.post("/api/scenarios/dns-failure/execute", json={"mode": "training"})
        client.post("/api/network/reset")
        assert client.get("/api/scenarios/active").json()["active"] is False


class TestCrossFeatureWorkflows:
    def test_configure_network_to_fix_casting(self, client):
        """Change device and network settings through the API, then verify casting works."""
        # 1. Break discovery with guest isolation.
        client.put("/api/network/settings", json={"guest_isolation": True})
        failed = client.post("/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-101"}).json()
        assert failed["success"] is False
        assert failed["failed_check"] == "guest_isolation"

        # 2. Move TV-101 to the Guest VLAN via the device configuration endpoint.
        moved = client.put("/api/devices/tv-101", json={"vlan_id": 20})
        assert moved.status_code == 200
        tv = moved.json()["device"]
        assert tv["vlan_id"] == 20
        assert tv["ip_address"].startswith("10.10.20.")
        assert tv["default_gateway"] == "10.10.20.1"

        # 3. Same VLAN now, but guest isolation (client isolation) still blocks casting.
        same_vlan = client.post("/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-101"}).json()
        assert same_vlan["success"] is False
        assert same_vlan["failed_check"] == "guest_isolation"

        # 4. Disable guest isolation and casting succeeds on the same VLAN without a reflector.
        client.put("/api/network/settings", json={"guest_isolation": False, "allow_cross_vlan_cast": False})
        ok = client.post("/api/diagnostics/casting", json={"phone_id": "phone-101", "tv_id": "tv-101"}).json()
        assert ok["success"] is True
        assert ok["failed_check"] is None

    def test_static_assignment_then_dhcp_recovery(self, client):
        # Assign a free static address outside the pool.
        res = client.put(
            "/api/devices/tv-102",
            json={
                "ip_mode": "static", "ip_address": "10.10.30.50", "subnet_mask": "255.255.255.0",
                "default_gateway": "10.10.30.1", "dns_server": "10.10.10.6",
            },
        )
        assert res.status_code == 200
        assert res.json()["warnings"] == []
        assert res.json()["device"]["ip_mode"] == "static"
        assert res.json()["device"]["dhcp_lease"] is None

        # Diagnostics still pass for that TV.
        cast = client.post("/api/diagnostics/casting", json={"phone_id": "phone-102", "tv_id": "tv-102"}).json()
        assert cast["success"] is True

        # Return to DHCP: a lease is allocated from the TV pool.
        back = client.put("/api/devices/tv-102", json={"ip_mode": "dhcp"})
        assert back.status_code == 200
        dev = back.json()["device"]
        assert dev["ip_mode"] == "dhcp"
        assert dev["dhcp_lease"] is not None
        assert dev["ip_address"] == dev["dhcp_lease"]["ip_address"]
        assert dev["ip_address"].startswith("10.10.30.")
        assert dev["connection_status"] == "online"

    def test_wifi_staff_join_changes_vlan_and_keeps_casting_working(self, client):
        res = client.post(
            "/api/devices/phone-105/wifi/connect",
            json={"ssid": "HotelNet-Staff", "password": "staff-2026"},
        )
        assert res.status_code == 200
        phone = res.json()["device"]
        assert phone["vlan_id"] == 10
        assert phone["ip_address"].startswith("10.10.10.")
        cast = client.post("/api/diagnostics/casting", json={"phone_id": "phone-105", "tv_id": "tv-105"}).json()
        assert cast["success"] is True
        checks = {c["id"]: c for c in cast["checks"]}
        assert checks["vlan_compatibility"]["status"] == "PASS"
