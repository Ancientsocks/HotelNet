// Shared TypeScript types for the HotelNet API.

export type ConnectionStatus = "online" | "offline" | "degraded" | "conflict";
export type DeviceType = "router" | "switch" | "access_point" | "tv" | "phone" | "server";
export type IpMode = "dhcp" | "static";
export type ScenarioMode = "training" | "challenge";
export type DiagnosticOperation =
  | "ping"
  | "ip_config"
  | "dns"
  | "gateway"
  | "discovery"
  | "vlan"
  | "port";

export interface Lease {
  ip_address: string;
  hostname: string;
  mac_address: string;
  server_ip: string;
  leased_at: string;
  expires_at: string;
  lease_seconds: number;
  device_id?: string;
  device_name?: string;
  device_type?: DeviceType;
  vlan_id?: number;
  seconds_remaining?: number;
}

export interface Device {
  id: string;
  name: string;
  type: DeviceType;
  type_label: string;
  ip_address: string | null;
  subnet_mask: string | null;
  default_gateway: string | null;
  dns_server: string | null;
  mac_address: string;
  vlan_id: number | null;
  vlan_name: string | null;
  connection_status: ConnectionStatus;
  status_reason: string;
  powered_on: boolean;
  network_connected: boolean;
  wifi_connected: boolean;
  ssid: string | null;
  ap_id: string | null;
  ap_name: string | null;
  band: string | null;
  signal_strength: number | null;
  signal_ok: boolean | null;
  ip_mode: IpMode;
  dhcp_lease: Lease | null;
  discovery_enabled: boolean;
  wan_ip: string | null;
  room: string | null;
  location: string;
  description: string;
  last_failure: string | null;
  simulated: boolean;
}

export interface Issue {
  id: string;
  severity: "critical" | "warning";
  source: "setting" | "device";
  title: string;
  detail: string;
  device_ids: string[];
}

export interface SettingExplanation {
  label: string;
  description: string;
}

export interface NetworkSettingsValues {
  guest_isolation: boolean;
  inter_vlan_routing: boolean;
  mdns_enabled: boolean;
  allow_cross_vlan_cast: boolean;
  cast_port_open: boolean;
  dhcp_enabled: boolean;
  dns_enabled: boolean;
  internet_online: boolean;
  lease_hours: number;
}

export interface NetworkSettings extends NetworkSettingsValues {
  explanations: Record<string, SettingExplanation>;
  defaults: NetworkSettingsValues;
}

export interface Totals {
  total_devices: number;
  online_devices: number;
  offline_devices: number;
  degraded_devices: number;
  conflict_devices: number;
  need_attention: number;
  active_access_points: number;
  total_access_points: number;
  connected_tvs: number;
  total_tvs: number;
  connected_phones: number;
  total_phones: number;
  current_issues: number;
}

export interface HistoryItem {
  id: string;
  timestamp: string;
  kind: "diagnostic" | "casting" | "scenario" | "config" | "wifi" | "dhcp";
  operation: string | null;
  title: string;
  status: "PASS" | "FAIL";
  passed: boolean;
  summary: string;
  source_id: string | null;
  destination_id: string | null;
  details: Record<string, unknown>;
}

export interface Summary {
  simulated: boolean;
  simulation_note: string;
  totals: Totals;
  status_breakdown: { name: string; value: number; color: string }[];
  vlan_counts: Record<string, number>;
  issues: Issue[];
  services: {
    dhcp: { enabled: boolean; server_online: boolean; status: "running" | "stopped" };
    dns: { enabled: boolean; server_online: boolean; status: "running" | "stopped" };
  };
  settings: NetworkSettings;
  cast: {
    directory_host: string;
    directory_ip: string;
    control_port: number;
    weak_signal_threshold_dbm: number;
  };
  wan: {
    name: string;
    cidr: string;
    router_wan_ip: string;
    internet_host_ip: string;
    public_dns_ip: string;
    explanation: string;
  };
  recent_events: HistoryItem[];
}

export interface Segment {
  vlan_id: number;
  name: string;
  cidr: string;
  network: string;
  subnet_mask: string;
  prefix_length: number;
  gateway: string;
  dhcp_pool_start: string;
  dhcp_pool_end: string;
  purpose: string;
  explanation: string;
  example_devices: string;
  vlan_name: string;
  dhcp_pool: { start: string; end: string; size: number };
  device_count: number;
  devices: string[];
}

export interface SegmentsResponse {
  simulated: boolean;
  segments: Segment[];
  wan: Record<string, unknown> & { name: string; cidr: string; router_wan_ip: string; explanation: string };
  cast_directory: { hostname: string; ip_address: string; control_port: number; note: string };
  dns_records: { hostname: string; ip_address: string; type: string; simulated: boolean }[];
  address_plan_notes: string[];
}

export interface TopologyNode {
  id: string;
  name: string;
  type: DeviceType | "internet";
  type_label: string;
  connection_status: ConnectionStatus;
  status_reason: string;
  ip_address: string | null;
  vlan_id: number | null;
  vlan_name: string | null;
  external: boolean;
  simulated: boolean;
}

export interface TopologyEdge {
  id: string;
  source: string;
  target: string;
  kind: "wan" | "ethernet" | "wifi";
  label: string;
  status: "up" | "down" | "degraded";
  detail: string;
}

export interface Topology {
  simulated: boolean;
  note: string;
  nodes: TopologyNode[];
  edges: TopologyEdge[];
}

export interface WifiConnectedDevice {
  id: string;
  name: string;
  signal_strength: number | null;
  signal_ok: boolean;
  band: string;
  ip_address: string | null;
  connection_status: ConnectionStatus;
}

export interface WifiBandInfo {
  band: string;
  channel: number;
  connected_devices: WifiConnectedDevice[];
  connected_count: number;
}

export interface WifiApInfo {
  ap_id: string;
  ap_name: string;
  ap_status: ConnectionStatus;
  ap_status_reason: string;
  ap_ip: string | null;
  bands: WifiBandInfo[];
}

export interface WifiNetwork {
  ssid: string;
  vlan_id: number;
  vlan_name: string;
  security: string;
  password: string;
  description: string;
  bands: string[];
  access_points: WifiApInfo[];
  connected_device_count: number;
}

export interface WifiNetworksResponse {
  simulated: boolean;
  note: string;
  weak_signal_threshold_dbm: number;
  networks: WifiNetwork[];
}

export interface CastCheck {
  id: string;
  step: number;
  title: string;
  status: "PASS" | "FAIL" | "BLOCKED";
  passed: boolean;
  what_checked: string;
  why: string;
  likely_cause: string | null;
  recommendations: string[];
  code: string;
}

export interface CastingResult {
  id: string;
  timestamp: string;
  kind: "casting";
  operation: "casting";
  title: string;
  source_id: string;
  destination_id: string;
  target: string;
  phone_id: string;
  tv_id: string;
  success: boolean;
  passed: boolean;
  status: "PASS" | "FAIL";
  summary: string;
  what_checked: string;
  why: string;
  likely_cause: string | null;
  recommendations: string[];
  checks: CastCheck[];
  failed_check: string | null;
  details: {
    phone_id: string;
    tv_id: string;
    failed_check: string | null;
    checks: CastCheck[];
    note: string;
    simulated: boolean;
  };
  simulated: boolean;
}

export interface DiagnosticResult {
  id: string;
  timestamp: string;
  kind: "diagnostic";
  operation: DiagnosticOperation;
  title: string;
  source_id: string;
  destination_id: string | null;
  target: string | null;
  status: "PASS" | "FAIL";
  passed: boolean;
  what_checked: string;
  why: string;
  likely_cause: string | null;
  recommendations: string[];
  details: Record<string, unknown> & {
    checks?: { check: string; status: string; detail: string }[];
    packets_sent?: number;
    packets_received?: number;
    packet_loss_percent?: number;
    rtt_ms?: number | null;
    code?: string;
    port?: number;
    resolved_ip?: string | null;
    latency_ms?: number | null;
    discovery_status?: string;
    errors?: string[];
    compatible?: boolean;
    [key: string]: unknown;
  };
  simulated: boolean;
}

export interface PingSimulationResult {
  id: string;
  timestamp: string;
  success: boolean;
  passed: boolean;
  status: "PASS" | "FAIL";
  title: string;
  source_id: string;
  destination_id: string | null;
  target: string | null;
  target_ip: string | null;
  packets_sent: number;
  packets_received: number;
  packet_loss_percent: number;
  rtt_ms: number | null;
  message: string;
  why: string;
  what_checked: string;
  likely_cause: string | null;
  recommendations: string[];
  checks: { check: string; status: string; detail: string }[];
  simulated: boolean;
  history_id: string | null;
}

export interface DnsSimulationResult {
  passed: boolean;
  status: "PASS" | "FAIL";
  code: string;
  hostname: string;
  device_id: string;
  device_name: string;
  dns_server: string | null;
  resolved_ip: string | null;
  latency_ms: number | null;
  message: string;
  what_checked: string;
  likely_cause: string | null;
  recommendations: string[];
  simulated: boolean;
}

export interface WifiActionResult {
  message: string;
  warning?: string | null;
  device: Device;
  simulated: boolean;
}

export interface DhcpResult {
  message: string;
  lease: Lease;
  device: Device;
  simulated: boolean;
}

export interface UpdateDeviceResult {
  message: string;
  device: Device;
  warnings: string[];
  simulated: boolean;
}

export interface UpdateSettingsResult {
  message: string;
  summary: Summary;
}

export interface ScenarioAffectedDevice {
  id: string;
  name: string;
  type: string;
  type_label?: string;
  connection_status?: ConnectionStatus;
  status_reason?: string;
  ip_address?: string | null;
  vlan_id?: number | null;
  vlan_name?: string | null;
}

export interface ScenarioSummary {
  id: string;
  number: number;
  title: string;
  category: string;
  difficulty: string;
  problem: string;
  affected_devices: ScenarioAffectedDevice[];
  modes: ScenarioMode[];
}

export interface ScenarioModeInfo {
  id: ScenarioMode;
  label: string;
  description: string;
}

export interface ScenariosListResponse {
  simulated: boolean;
  simulation_note: string;
  modes: ScenarioModeInfo[];
  scenarios: ScenarioSummary[];
}

export interface ScenarioPreset {
  id: string;
  kind: "casting" | "diagnostic";
  operation: DiagnosticOperation | "casting";
  source_id: string;
  destination_id: string | null;
  hostname: string | null;
  port: number | null;
  label: string;
  description: string;
  title: string;
}

export interface CompletedTest {
  id: string | null;
  timestamp: string | null;
  kind: string | null;
  operation: string | null;
  title: string | null;
  status: "PASS" | "FAIL";
  passed: boolean;
  summary: string;
  source_id: string | null;
  destination_id: string | null;
}

export interface ScenarioState {
  simulated: boolean;
  scenario: {
    id: string;
    number: number;
    title: string;
    category: string;
    difficulty: string;
    problem: string;
    affected_devices: ScenarioAffectedDevice[];
    max_tests: number;
  };
  mode: ScenarioMode;
  mode_label: string;
  mode_description: string;
  started_at: string;
  diagnosed: boolean;
  root_cause_revealed: boolean;
  resolved: boolean;
  completed_tests: CompletedTest[];
  training_steps: string[];
  test_presets: ScenarioPreset[];
  challenge_note: string | null;
  root_cause: string | null;
  solution: string[] | null;
  learning: string | null;
  casting_disclaimer: string;
}

export interface ActiveScenarioResponse {
  active: boolean;
  state: ScenarioState | null;
}

export interface ScenarioFixResponse {
  state: ScenarioState;
  verification: CastingResult;
  resolved: boolean;
  message: string;
}
