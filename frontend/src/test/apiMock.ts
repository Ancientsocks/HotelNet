import { vi } from "vitest";
import {
  makeCastingResult,
  makeDevice,
  makeDevices,
  makeDiagnosticResult,
  makeHistory,
  makeLeases,
  makeScenarios,
  makeScenarioState,
  makeSegments,
  makeSettings,
  makeSummary,
  makeTopology,
  makeWifiNetworks,
} from "./fixtures";

// Create a vi.fn() for every function exported by src/lib/api.ts.
// Test files use vi.mock("../lib/api", ...) with this factory, keeping the real
// ApiRequestError class from the original module.
export function createApiMock() {
  return {
    getSummary: vi.fn(),
    getTopology: vi.fn(),
    getSegments: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    resetNetwork: vi.fn(),
    listDevices: vi.fn(),
    getDevice: vi.fn(),
    updateDevice: vi.fn(),
    connectWifi: vi.fn(),
    disconnectWifi: vi.fn(),
    getWifiNetworks: vi.fn(),
    getLeases: vi.fn(),
    simulateDhcp: vi.fn(),
    simulateDns: vi.fn(),
    simulatePing: vi.fn(),
    runDiagnostic: vi.fn(),
    runCasting: vi.fn(),
    getHistory: vi.fn(),
    clearHistory: vi.fn(),
    getScenarios: vi.fn(),
    getActiveScenario: vi.fn(),
    executeScenario: vi.fn(),
    revealScenario: vi.fn(),
    fixScenario: vi.fn(),
    exitScenario: vi.fn(),
  };
}

export type ApiMock = ReturnType<typeof createApiMock>;

export function resetApiDefaults(api: ApiMock) {
  api.getSummary.mockReset().mockResolvedValue(makeSummary());
  api.getTopology.mockReset().mockResolvedValue(makeTopology());
  api.getSegments.mockReset().mockResolvedValue(makeSegments());
  api.getSettings.mockReset().mockResolvedValue(makeSettings());
  api.updateSettings.mockReset().mockResolvedValue({
    message: "Simulated network settings updated.",
    summary: makeSummary(),
  });
  api.resetNetwork.mockReset().mockResolvedValue({
    message: "The simulated network was reset to the healthy baseline.",
    summary: makeSummary(),
    simulated: true,
  });
  api.listDevices.mockReset().mockResolvedValue({ devices: makeDevices(), count: 11, simulated: true });
  api.getDevice.mockReset().mockImplementation(async (id: string) => {
    const found = makeDevices().find((device) => device.id === id);
    if (!found) throw new Error(`Simulated device ${id} not found.`);
    return found;
  });
  api.updateDevice.mockReset().mockResolvedValue({
    message: "Simulated configuration saved.",
    device: makeDevice(),
    warnings: [],
    simulated: true,
  });
  api.connectWifi.mockReset().mockResolvedValue({
    message: "Guest Phone 101 joined HotelNet-Guest.",
    device: makeDevice({
      id: "phone-101",
      name: "Guest Phone 101",
      type: "phone",
      type_label: "Guest phone",
      ip_address: "10.10.20.101",
      default_gateway: "10.10.20.1",
      vlan_id: 20,
      vlan_name: "Guest",
      wifi_connected: true,
      ssid: "HotelNet-Guest",
      ap_id: "ap-1",
      ap_name: "AP1 (Lobby)",
      band: "5 GHz",
      signal_strength: -58,
      signal_ok: true,
    }),
    simulated: true,
  });
  api.disconnectWifi.mockReset().mockResolvedValue({
    message: "Guest Phone 101 disconnected from Wi-Fi.",
    device: makeDevice({
      id: "phone-101",
      name: "Guest Phone 101",
      type: "phone",
      type_label: "Guest phone",
      ip_address: null,
      default_gateway: null,
      vlan_id: 20,
      vlan_name: "Guest",
      wifi_connected: false,
      connection_status: "offline",
      status_reason: "Disconnected from Wi-Fi",
    }),
    simulated: true,
  });
  api.getWifiNetworks.mockReset().mockResolvedValue(makeWifiNetworks());
  api.getLeases.mockReset().mockResolvedValue({ leases: makeLeases(), count: 4, simulated: true });
  api.simulateDhcp.mockReset().mockResolvedValue({
    message: "Simulated DHCP lease renewed.",
    lease: makeLeases()[0],
    device: makeDevice(),
    simulated: true,
  });
  api.simulateDns.mockReset().mockResolvedValue({
    passed: true,
    status: "PASS",
    code: "NOERROR",
    hostname: "cast.hotelnet.local",
    device_id: "phone-101",
    device_name: "Guest Phone 101",
    dns_server: "10.10.10.6",
    resolved_ip: "10.10.30.250",
    latency_ms: 4,
    message: "Resolved cast.hotelnet.local to 10.10.30.250.",
    what_checked: "Simulated DNS query for cast.hotelnet.local.",
    likely_cause: null,
    recommendations: [],
    simulated: true,
  });
  api.simulatePing.mockReset().mockResolvedValue({
    id: "ping-1",
    timestamp: "2026-12-18T10:00:00.000Z",
    success: true,
    passed: true,
    status: "PASS",
    title: "Simulated ping: Guest Phone 101 → TV-101",
    source_id: "phone-101",
    destination_id: "tv-101",
    target: "TV-101",
    target_ip: "10.10.30.101",
    packets_sent: 4,
    packets_received: 4,
    packet_loss_percent: 0,
    rtt_ms: 5,
    message: "4 of 4 simulated replies received.",
    why: "The simulated path works.",
    what_checked: "Simulated ICMP echo requests.",
    likely_cause: null,
    recommendations: [],
    checks: [],
    simulated: true,
    history_id: "h-ping",
  });
  api.runDiagnostic.mockReset().mockResolvedValue(makeDiagnosticResult());
  api.runCasting.mockReset().mockResolvedValue(makeCastingResult(null));
  api.getHistory.mockReset().mockResolvedValue({ items: makeHistory(), count: 2, total_stored: 2, simulated: true });
  api.clearHistory.mockReset().mockResolvedValue({ message: "Diagnostic history cleared.", cleared: 2, simulated: true });
  api.getScenarios.mockReset().mockResolvedValue(makeScenarios());
  api.getActiveScenario.mockReset().mockResolvedValue({ active: false, state: null });
  api.executeScenario.mockReset().mockResolvedValue(makeScenarioState());
  api.revealScenario.mockReset().mockResolvedValue(
    makeScenarioState({
      diagnosed: true,
      root_cause_revealed: true,
      root_cause: "Simulated root cause text.",
      solution: ["Simulated solution step one.", "Simulated solution step two."],
      learning: "Simulated learning explanation.",
    }),
  );
  api.fixScenario.mockReset().mockResolvedValue({
    state: makeScenarioState({ diagnosed: true, root_cause_revealed: true, resolved: true }),
    verification: makeCastingResult(null),
    resolved: true,
    message: "Scenario resolved: the simulated fix was verified.",
  });
  api.exitScenario.mockReset().mockResolvedValue({
    message: "Scenario exited. The simulated network is back to baseline.",
    was_active: true,
    summary: makeSummary(),
  });
}
