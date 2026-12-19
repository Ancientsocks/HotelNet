"""All 12 troubleshooting scenarios: training and challenge behaviour."""

from __future__ import annotations

import pytest

from app import diagnostics, scenarios
from app.catalog import SEGMENTS
from app.schemas import ApiError, DiagnosticRequest, ScenarioExecuteRequest, SettingsUpdateRequest


def _error(callable_):
    try:
        callable_()
    except ApiError as exc:
        return exc
    raise AssertionError("Expected ApiError")


def test_twelve_scenarios_are_defined():
    assert len(scenarios.SCENARIOS) == 12
    assert [s["number"] for s in scenarios.SCENARIOS] == list(range(1, 13))
    ids = [s["id"] for s in scenarios.SCENARIOS]
    assert len(set(ids)) == 12
    expected = {
        "tv-disconnected", "wifi-wrong-password", "incorrect-ip-config", "duplicate-ip",
        "dhcp-failure", "dns-failure", "wrong-gateway", "weak-wifi-signal", "ap-unavailable",
        "vlan-separation", "guest-isolation", "cast-port-blocked",
    }
    assert set(ids) == expected


@pytest.mark.parametrize("scenario", scenarios.SCENARIOS, ids=[s["id"] for s in scenarios.SCENARIOS])
def test_training_flow_for_each_scenario(net, scenario):
    state = scenarios.execute_scenario(net, scenario["id"], "training")

    # Problem, affected devices, guided steps and tests before diagnosis.
    assert state["scenario"]["id"] == scenario["id"]
    assert state["scenario"]["number"] == scenario["number"]
    assert state["scenario"]["title"] == scenario["title"]
    assert state["scenario"]["problem"] == scenario["problem"]
    assert state["scenario"]["affected_devices"], "affected devices must be listed"
    for affected in state["scenario"]["affected_devices"]:
        assert affected["id"] in scenario["affected_device_ids"]
        assert affected["name"]
        assert affected["connection_status"]
    assert state["mode"] == "training"
    assert state["mode_label"] == "Beginner training"
    assert state["training_steps"] == scenario["training_steps"]
    assert len(state["test_presets"]) == len(scenario["tests"])
    assert state["diagnosed"] is False
    assert state["root_cause_revealed"] is False
    assert state["resolved"] is False
    assert state["root_cause"] is None
    assert state["solution"] is None
    assert state["learning"] is None
    assert state["challenge_note"] is None

    # The fault must reproduce the expected failing casting check.
    cast = diagnostics.run_casting(net, scenario["phone_id"], scenario["tv_id"])
    assert cast["success"] is False, f"scenario {scenario['id']} should fail"
    failing_ids = [c["id"] for c in cast["checks"] if c["status"] != "PASS"]
    assert scenario["failing_check"] == failing_ids[0]
    assert cast["failed_check"] == scenario["failing_check"]
    assert cast["likely_cause"]
    assert cast["recommendations"]
    # Blocked downstream discovery/communication is reflected by BLOCKED statuses.
    checks = {c["id"]: c for c in cast["checks"]}
    if scenario["failing_check"] != "communication_rules":
        assert checks["communication_rules"]["status"] == "BLOCKED"

    # Diagnosis unlocks reveal. Root cause is still hidden until reveal is called.
    active = scenarios.get_active_state(net)
    assert active["active"] is True
    assert active["state"]["diagnosed"] is True
    assert active["state"]["completed_tests"]
    assert active["state"]["root_cause"] is None
    assert any(t["kind"] == "casting" for t in active["state"]["completed_tests"])

    revealed = scenarios.reveal_root_cause(net)
    assert revealed["root_cause_revealed"] is True
    assert revealed["diagnosed"] is True
    assert revealed["root_cause"] == scenario["root_cause"]
    assert revealed["solution"] == scenario["solution"]
    assert revealed["learning"] == scenario["learning"]

    # Fix + verification resolves the scenario and restores a healthy baseline.
    fix = scenarios.apply_fix_and_verify(net)
    assert fix["resolved"] is True
    assert fix["verification"]["success"] is True
    assert all(c["status"] == "PASS" for c in fix["verification"]["checks"])
    final_state = fix["state"]
    assert final_state["resolved"] is True
    assert final_state["root_cause_revealed"] is True
    summary = net.compute_summary()
    assert summary["totals"]["online_devices"] == 27
    assert summary["totals"]["offline_devices"] == 0
    assert summary["totals"]["degraded_devices"] == 0
    assert summary["totals"]["conflict_devices"] == 0
    assert summary["issues"] == [], summary["issues"]
    assert summary["totals"]["current_issues"] == 0

    # History contains the scenario lifecycle and the casting test.
    kinds = [(h.kind, h.operation) for h in net.history]
    assert ("scenario", "execute") in kinds
    assert ("casting", "casting") in kinds
    assert ("scenario", "reveal") in kinds
    assert ("scenario", "fix") in kinds

    # Exiting restores the baseline and clears the active scenario.
    exit_result = scenarios.exit_scenario(net)
    assert exit_result["was_active"] is True
    assert scenarios.get_active_state(net)["active"] is False
    assert net.compute_summary()["totals"]["online_devices"] == 27


@pytest.mark.parametrize("scenario", scenarios.SCENARIOS, ids=[s["id"] for s in scenarios.SCENARIOS])
def test_recommended_tests_run_for_each_scenario(net, scenario):
    """Every guided test preset must be executable without an internal error."""
    state = scenarios.execute_scenario(net, scenario["id"], "training")
    for preset in state["test_presets"]:
        if preset["kind"] == "casting":
            result = diagnostics.run_casting(net, preset["source_id"], preset["destination_id"])
            assert result["title"]
            assert len(result["checks"]) == 9
        else:
            req = DiagnosticRequest(
                source_id=preset["source_id"],
                destination_id=preset["destination_id"],
                operation=preset["operation"],
                hostname=preset["hostname"],
                port=preset["port"],
            )
            result = diagnostics.run_diagnostic(net, req)
            assert result["what_checked"]
            assert result["why"]
            assert isinstance(result["recommendations"], list)
            assert result["title"]
    # The casting preset is always the last guided test and diagnoses the scenario.
    assert scenarios.get_active_state(net)["state"]["diagnosed"] is True


class TestScenarioMechanics:
    def test_list_hides_root_cause_and_solution(self, net):
        payload = scenarios.list_scenarios(net)
        assert payload["simulated"] is True
        assert len(payload["scenarios"]) == 12
        assert [m["id"] for m in payload["modes"]] == ["training", "challenge"]
        for item in payload["scenarios"]:
            assert "root_cause" not in item
            assert "solution" not in item
            assert "learning" not in item
            assert item["affected_devices"]
            assert item["problem"]
            assert item["modes"] == ["training", "challenge"]
        assert "training" in payload["modes"][0]["description"].lower()

    def test_reveal_before_diagnosis_is_rejected(self, net):
        scenarios.execute_scenario(net, "vlan-separation", "training")
        exc = _error(lambda: scenarios.reveal_root_cause(net))
        assert exc.status_code == 409
        assert exc.code == "NOT_DIAGNOSED"
        assert "casting diagnostic" in exc.message
        assert scenarios.get_active_state(net)["state"]["root_cause_revealed"] is False

    def test_fix_before_reveal_is_rejected(self, net):
        state = scenarios.execute_scenario(net, "vlan-separation", "training")
        diagnostics.run_casting(net, state["scenario"]["affected_devices"][0]["id"], "tv-101")
        # The affected list starts with phone-101 for this scenario, so the key test ran.
        assert scenarios.get_active_state(net)["state"]["diagnosed"] is True
        exc = _error(lambda: scenarios.apply_fix_and_verify(net))
        assert exc.status_code == 409
        assert exc.code == "REVEAL_REQUIRED"
        # Nothing was changed by the rejected fix.
        assert net.settings.inter_vlan_routing is False

    def test_challenge_mode_hides_hints_and_only_key_pair_diagnoses(self, net):
        scenario = scenarios.SCENARIO_BY_ID["vlan-separation"]
        state = scenarios.execute_scenario(net, "vlan-separation", "challenge")
        assert state["mode"] == "challenge"
        assert state["mode_label"] == "Technician challenge"
        assert state["training_steps"] == []
        assert state["test_presets"] == []
        assert state["challenge_note"]
        assert state["root_cause"] is None
        assert state["scenario"]["affected_devices"]

        # A test on the wrong TV does not diagnose the scenario.
        wrong = diagnostics.run_casting(net, scenario["phone_id"], "tv-102")
        assert wrong["success"] is False
        active = scenarios.get_active_state(net)["state"]
        assert active["diagnosed"] is False
        assert len(active["completed_tests"]) == 1
        exc = _error(lambda: scenarios.reveal_root_cause(net))
        assert exc.code == "NOT_DIAGNOSED"

        # A non-casting diagnostic is recorded as a completed test but does not unlock reveal.
        diag = diagnostics.run_diagnostic(
            net, DiagnosticRequest(source_id="phone-101", destination_id="tv-101", operation="vlan")
        )
        assert diag["passed"] is False
        active = scenarios.get_active_state(net)["state"]
        assert active["diagnosed"] is False
        assert len(active["completed_tests"]) == 2

        # The correct full casting diagnostic unlocks the root cause.
        right = diagnostics.run_casting(net, scenario["phone_id"], scenario["tv_id"])
        assert right["failed_check"] == "vlan_compatibility"
        active = scenarios.get_active_state(net)["state"]
        assert active["diagnosed"] is True
        revealed = scenarios.reveal_root_cause(net)
        assert revealed["root_cause"] == scenario["root_cause"]

    def test_completed_tests_are_capped(self, net):
        scenarios.execute_scenario(net, "dns-failure", "challenge")
        for _ in range(15):
            diagnostics.run_diagnostic(net, DiagnosticRequest(source_id="phone-101", operation="gateway"))
        active = scenarios.get_active_state(net)["state"]
        assert len(active["completed_tests"]) == 12

    def test_manual_fix_after_reveal_resolves_scenario(self, net):
        from app.schemas import DeviceUpdateRequest

        scenarios.execute_scenario(net, "wrong-gateway", "training")
        diagnostics.run_casting(net, "phone-101", "tv-101")
        scenarios.reveal_root_cause(net)
        # Manually repair the TV using the normal configuration endpoint instead of the guided fix.
        net.update_device(
            "tv-101",
            DeviceUpdateRequest(
                ip_mode="static", ip_address="10.10.30.101", subnet_mask="255.255.255.0",
                default_gateway="10.10.30.1", dns_server="10.10.10.6",
            ),
        )
        result = diagnostics.run_casting(net, "phone-101", "tv-101")
        assert result["success"] is True
        state = scenarios.get_active_state(net)["state"]
        assert state["resolved"] is True

    def test_wrong_scenario_or_mode(self, net):
        exc = _error(lambda: scenarios.execute_scenario(net, "does-not-exist", "training"))
        assert exc.status_code == 404
        assert exc.code == "SCENARIO_NOT_FOUND"
        exc2 = _error(lambda: scenarios.execute_scenario(net, "vlan-separation", "expert"))
        assert exc2.status_code == 422

    def test_no_active_scenario_errors(self, net):
        assert scenarios.get_active_state(net) == {"active": False, "state": None}
        assert _error(lambda: scenarios.reveal_root_cause(net)).code == "NO_ACTIVE_SCENARIO"
        assert _error(lambda: scenarios.apply_fix_and_verify(net)).code == "NO_ACTIVE_SCENARIO"
        result = scenarios.exit_scenario(net)
        assert result["was_active"] is False

    def test_starting_a_new_scenario_resets_previous_one(self, net):
        scenarios.execute_scenario(net, "tv-disconnected", "training")
        diagnostics.run_casting(net, "phone-101", "tv-103")
        scenarios.reveal_root_cause(net)
        state = scenarios.execute_scenario(net, "dns-failure", "challenge")
        assert state["scenario"]["id"] == "dns-failure"
        assert state["diagnosed"] is False
        assert state["root_cause"] is None
        assert net.get_device_public("tv-103")["connection_status"] == "online"
        assert net.settings.dns_enabled is False
        assert not any(h.kind == "casting" for h in net.history)

    def test_scenario_problem_details_are_consistent(self, net):
        # Scenario 6: ping still succeeds before casting fails at discovery.
        scenarios.execute_scenario(net, "dns-failure", "training")
        ping = diagnostics.run_ping(net, "phone-107", "tv-107", observe=False)
        assert ping["passed"] is True
        # Scenario 12: discovery succeeds but the cast port fails.
        scenarios.execute_scenario(net, "cast-port-blocked", "training")
        disc = diagnostics.run_diagnostic(
            net, DiagnosticRequest(source_id="phone-109", destination_id="tv-109", operation="discovery")
        )
        assert disc["passed"] is True
        port = diagnostics.run_diagnostic(
            net, DiagnosticRequest(source_id="phone-109", destination_id="tv-109", operation="port", port=8009)
        )
        assert port["passed"] is False
        assert port["details"]["code"] == "PORT_BLOCKED"

    def test_scenario_10_gateway_check_still_passes(self, net):
        scenarios.execute_scenario(net, "vlan-separation", "training")
        gw = diagnostics.run_diagnostic(net, DiagnosticRequest(source_id="phone-101", operation="gateway"))
        assert gw["passed"] is True

    def test_scenario_4_both_phones_show_conflict(self, net):
        scenarios.execute_scenario(net, "duplicate-ip", "training")
        assert net.get_device_public("phone-105")["connection_status"] == "conflict"
        assert net.get_device_public("phone-106")["connection_status"] == "conflict"
        assert net.compute_summary()["totals"]["conflict_devices"] == 2

    def test_scenario_9_affected_phones_disconnected(self, net):
        scenarios.execute_scenario(net, "ap-unavailable", "training")
        assert net.get_device_public("ap-2")["connection_status"] == "offline"
        for n in range(106, 111):
            assert net.get_device_public(f"phone-{n}")["connection_status"] == "offline"
        assert net.get_device_public("tv-108")["connection_status"] == "online"

    def test_scenario_3_mask_is_the_only_config_fault(self, net):
        scenarios.execute_scenario(net, "incorrect-ip-config", "training")
        phone = net.devices["phone-102"]
        assert phone.subnet_mask == "255.255.255.192"
        assert phone.ip_address == "10.10.20.102"
        assert phone.default_gateway == "10.10.20.1"
        assert SEGMENTS[20]["prefix_length"] == 24
