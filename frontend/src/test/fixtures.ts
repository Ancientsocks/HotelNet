import type {
  CastingResult,
  CastCheck,
  Device,
  DiagnosticResult,
  HistoryItem,
  Lease,
  NetworkSettings,
  NetworkSettingsValues,
  ScenarioState,
  ScenarioSummary,
  ScenariosListResponse,
  Segment,
  SegmentsResponse,
  Summary,
  Topology,
} from "../lib/types";

const NOW = "2026-12-18T10:00:00.000Z";

export function makeDevice(overrides: Partial<Device> = {}): Device {
  return {
    id: "tv-101",
    name: "TV-101",
    type: "tv",
    type_label: "Smart TV",
    ip_address: "10.10.30.101",
    subnet_mask: "255.255.255.0",
    default_gateway: "10.10.30.1",
    dns_server: "10.10.10.6",
    mac_address: "02:10:30:01:01:01",
    vlan_id: 30,
    vlan_name: "TV",
    connection_status: "online",
    status_reason: "Connected",
    powered_on: true,
    network_connected: true,
    wifi_connected: false,
    ssid: null,
    ap_id: null,
    ap_name: null,
    band: null,
    signal_strength: null,
    signal_ok: null,
    ip_mode: "dhcp",
    dhcp_lease: null,
    discovery_enabled: true,
    wan_ip: null,
    room: "101",
    location: "Room 101",
    description: "Smart TV in Room 101 connected to the Access Switch on VLAN 30.",
    last_failure: null,
    simulated: true,
    ...overrides,
  };
}

export function makeDevices(): Device[] {
  return [
    makeDevice({
      id: "router",
      name: "Hotel Router",
      type: "router",
      type_label: "Router",
      ip_address: "10.10.10.1",
      default_gateway: "10.10.10.1",
      dns_server: "203.0.113.53",
      mac_address: "02:10:10:00:00:01",
      vlan_id: 10,
      vlan_name: "Management",
      ip_mode: "static",
      wan_ip: "203.0.113.10",
      room: null,
      location: "Server room",
      description: "Router with one interface per VLAN and a simulated WAN address.",
    }),
    makeDevice({
      id: "core-switch",
      name: "Core Switch",
      type: "switch",
      type_label: "Switch",
      ip_address: "10.10.10.2",
      default_gateway: "10.10.10.1",
      mac_address: "02:10:10:00:00:02",
      vlan_id: 10,
      vlan_name: "Management",
      ip_mode: "static",
      room: null,
      location: "Server room",
      description: "Layer 2 core switch connecting the router, services, APs and access switch.",
    }),
    makeDevice({
      id: "access-switch",
      name: "Access Switch",
      type: "switch",
      type_label: "Switch",
      ip_address: "10.10.10.3",
      default_gateway: "10.10.10.1",
      mac_address: "02:10:10:00:00:03",
      vlan_id: 10,
      vlan_name: "Management",
      ip_mode: "static",
      room: null,
      location: "Floor 1 riser",
      description: "Access switch with ten TV access ports on VLAN 30.",
    }),
    makeDevice({
      id: "ap-1",
      name: "AP1 (Lobby)",
      type: "access_point",
      type_label: "Wireless access point",
      ip_address: "10.10.10.11",
      default_gateway: "10.10.10.1",
      mac_address: "02:10:10:00:00:11",
      vlan_id: 10,
      vlan_name: "Management",
      ip_mode: "static",
      room: null,
      location: "Lobby ceiling",
      description: "Dual-band access point serving phones 101 to 105.",
    }),
    makeDevice({
      id: "ap-2",
      name: "AP2 (West Wing)",
      type: "access_point",
      type_label: "Wireless access point",
      ip_address: "10.10.10.12",
      default_gateway: "10.10.10.1",
      mac_address: "02:10:10:00:00:12",
      vlan_id: 10,
      vlan_name: "Management",
      ip_mode: "static",
      room: null,
      location: "West wing ceiling",
      description: "Dual-band access point serving phones 106 to 110.",
    }),
    makeDevice({
      id: "dhcp-service",
      name: "DHCP Service",
      type: "server",
      type_label: "Network service",
      ip_address: "10.10.10.5",
      default_gateway: "10.10.10.1",
      mac_address: "02:10:10:00:00:05",
      vlan_id: 10,
      vlan_name: "Management",
      ip_mode: "static",
      room: null,
      location: "Server room",
      description: "Simulated DHCP server for VLAN 10, 20 and 30 address pools.",
    }),
    makeDevice({
      id: "dns-service",
      name: "DNS Service",
      type: "server",
      type_label: "Network service",
      ip_address: "10.10.10.6",
      default_gateway: "10.10.10.1",
      mac_address: "02:10:10:00:00:06",
      vlan_id: 10,
      vlan_name: "Management",
      ip_mode: "static",
      room: null,
      location: "Server room",
      description: "Simulated DNS server for hotel hostnames.",
    }),
    makeDevice({
      id: "tv-101",
      name: "TV-101",
      ip_address: "10.10.30.101",
      mac_address: "02:10:30:01:01:01",
      room: "101",
      location: "Room 101",
    }),
    makeDevice({
      id: "tv-102",
      name: "TV-102",
      ip_address: "10.10.30.102",
      mac_address: "02:10:30:01:01:02",
      room: "102",
      location: "Room 102",
    }),
    makeDevice({
      id: "phone-101",
      name: "Guest Phone 101",
      type: "phone",
      type_label: "Guest phone",
      ip_address: "10.10.20.101",
      default_gateway: "10.10.20.1",
      mac_address: "02:10:20:01:01:01",
      vlan_id: 20,
      vlan_name: "Guest",
      wifi_connected: true,
      ssid: "HotelNet-Guest",
      ap_id: "ap-1",
      ap_name: "AP1 (Lobby)",
      band: "5 GHz",
      signal_strength: -58,
      signal_ok: true,
      room: "101",
      location: "Room 101",
      description: "Guest mobile phone connected to HotelNet-Guest on AP1.",
    }),
    makeDevice({
      id: "phone-102",
      name: "Guest Phone 102",
      type: "phone",
      type_label: "Guest phone",
      ip_address: "10.10.20.102",
      default_gateway: "10.10.20.1",
      mac_address: "02:10:20:01:01:02",
      vlan_id: 20,
      vlan_name: "Guest",
      wifi_connected: true,
      ssid: "HotelNet-Guest",
      ap_id: "ap-1",
      ap_name: "AP1 (Lobby)",
      band: "5 GHz",
      signal_strength: -60,
      signal_ok: true,
      room: "102",
      location: "Room 102",
      description: "Guest mobile phone connected to HotelNet-Guest on AP1.",
    }),
  ];
}

export const SETTING_DEFAULTS: NetworkSettingsValues = {
  guest_isolation: false,
  inter_vlan_routing: true,
  mdns_enabled: true,
  allow_cross_vlan_cast: true,
  cast_port_open: true,
  dhcp_enabled: true,
  dns_enabled: true,
  internet_online: true,
  lease_hours: 24,
};

const SETTING_COPY: Record<string, { label: string; description: string }> = {
  guest_isolation: {
    label: "Guest isolation",
    description: "Blocks traffic from Guest VLAN 20 clients to other clients and to other VLANs.",
  },
  inter_vlan_routing: {
    label: "Inter-VLAN routing",
    description: "Allows the router to forward traffic between VLAN 10, VLAN 20 and VLAN 30.",
  },
  mdns_enabled: {
    label: "Simulated mDNS discovery service",
    description: "Turns the simulated multicast discovery responder on or off.",
  },
  allow_cross_vlan_cast: {
    label: "Allow cross-VLAN casting (mDNS reflector rule)",
    description: "Forwards cast discovery between Guest VLAN 20 and TV VLAN 30.",
  },
  cast_port_open: {
    label: "Allow cast control port (TCP 8009)",
    description: "Simulated firewall rule for the cast control connection.",
  },
  dhcp_enabled: { label: "DHCP service", description: "Gives phones and TVs an IP address, mask, gateway and DNS server." },
  dns_enabled: { label: "DNS service", description: "Resolves hotel names such as cast.hotelnet.local." },
  internet_online: { label: "Simulated Internet link", description: "Controls the fake WAN link." },
  lease_hours: { label: "DHCP lease time (hours)", description: "How long a DHCP lease lasts before the client should renew it." },
};

export function makeSettings(overrides: Partial<NetworkSettingsValues> = {}): NetworkSettings {
  return {
    ...SETTING_DEFAULTS,
    ...overrides,
    explanations: SETTING_COPY,
    defaults: { ...SETTING_DEFAULTS },
  };
}

export function makeSummary(
  options: { settings?: Partial<NetworkSettingsValues>; issues?: Summary["issues"]; recent?: HistoryItem[] } = {},
): Summary {
  const settings = makeSettings(options.settings);
  const issues = options.issues ?? [];
  const degraded = issues.filter((issue) => issue.source === "device").length;
  return {
    simulated: true,
    simulation_note: "All data comes from the simulated HotelNet model.",
    totals: {
      total_devices: 11,
      online_devices: 11,
      offline_devices: 0,
      degraded_devices: 0,
      conflict_devices: 0,
      need_attention: 0,
      active_access_points: 2,
      total_access_points: 2,
      connected_tvs: 2,
      total_tvs: 2,
      connected_phones: 2,
      total_phones: 2,
      current_issues: issues.length,
    },
    status_breakdown: [
      { name: "Online", value: 11 - degraded, color: "#10b981" },
      { name: "Offline", value: 0, color: "#ef4444" },
      { name: "Degraded", value: degraded, color: "#f59e0b" },
      { name: "IP conflict", value: 0, color: "#a855f7" },
    ],
    vlan_counts: { "10": 7, "20": 2, "30": 2 },
    issues,
    services: {
      dhcp: { enabled: settings.dhcp_enabled, server_online: true, status: settings.dhcp_enabled ? "running" : "stopped" },
      dns: { enabled: settings.dns_enabled, server_online: true, status: settings.dns_enabled ? "running" : "stopped" },
    },
    settings,
    cast: {
      directory_host: "cast.hotelnet.local",
      directory_ip: "10.10.30.250",
      control_port: 8009,
      weak_signal_threshold_dbm: -75,
    },
    wan: {
      name: "Simulated Internet (WAN)",
      cidr: "203.0.113.0/24",
      router_wan_ip: "203.0.113.10",
      internet_host_ip: "203.0.113.1",
      public_dns_ip: "203.0.113.53",
      explanation: "Documentation range used only to demonstrate simulated NAT.",
    },
    recent_events: options.recent ?? [],
  };
}

function makeSegment(
  vlanId: number,
  name: string,
  cidr: string,
  gateway: string,
  purpose: string,
  exampleDevices: string,
  deviceCount: number,
): Segment {
  const tokens = cidr.split(".");
  const prefix = tokens.slice(0, 3).join(".");
  return {
    vlan_id: vlanId,
    name,
    cidr,
    network: prefix,
    subnet_mask: "255.255.255.0",
    prefix_length: 24,
    gateway,
    dhcp_pool_start: `${prefix}.100`,
    dhcp_pool_end: `${prefix}.199`,
    purpose,
    explanation: purpose,
    example_devices: exampleDevices,
    vlan_name: name,
    dhcp_pool: { start: `${prefix}.100`, end: `${prefix}.199`, size: 100 },
    device_count: deviceCount,
    devices: [],
  };
}

export function makeSegments(): SegmentsResponse {
  return {
    simulated: true,
    segments: [
      makeSegment(10, "Management", "10.10.10.0/24", "10.10.10.1", "Network equipment and services.", "Router .1, Core Switch .2", 7),
      makeSegment(20, "Guest", "10.10.20.0/24", "10.10.20.1", "Guest phones and staff devices.", "Phone-101 .101", 2),
      makeSegment(30, "TV", "10.10.30.0/24", "10.10.30.1", "Smart TVs and the simulated cast directory.", "TV-101 .101", 2),
    ],
    wan: {
      name: "Simulated Internet (WAN)",
      cidr: "203.0.113.0/24",
      router_wan_ip: "203.0.113.10",
      explanation: "203.0.113.0/24 is a documentation range that is never routed on the real Internet.",
    },
    cast_directory: {
      hostname: "cast.hotelnet.local",
      ip_address: "10.10.30.250",
      control_port: 8009,
      note: "The cast directory is a DNS record, not a physical device.",
    },
    dns_records: [
      { hostname: "router.hotelnet.local", ip_address: "10.10.10.1", type: "A", simulated: true },
      { hostname: "cast.hotelnet.local", ip_address: "10.10.30.250", type: "A", simulated: true },
      { hostname: "tv-101.hotelnet.local", ip_address: "10.10.30.101", type: "A", simulated: true },
    ],
    address_plan_notes: ["VLAN 10 is management only.", "DHCP pools use .100 to .199 in each VLAN."],
  };
}

export function makeLeases(): Lease[] {
  const expires = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
  const leased = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
  const base = {
    server_ip: "10.10.10.5",
    leased_at: leased,
    expires_at: expires,
    lease_seconds: 86400,
    seconds_remaining: 43200,
  };
  return [
    { ...base, ip_address: "10.10.20.101", hostname: "phone-101", mac_address: "02:10:20:01:01:01", device_id: "phone-101", device_name: "Guest Phone 101", device_type: "phone", vlan_id: 20 },
    { ...base, ip_address: "10.10.20.102", hostname: "phone-102", mac_address: "02:10:20:01:01:02", device_id: "phone-102", device_name: "Guest Phone 102", device_type: "phone", vlan_id: 20 },
    { ...base, ip_address: "10.10.30.101", hostname: "tv-101", mac_address: "02:10:30:01:01:01", device_id: "tv-101", device_name: "TV-101", device_type: "tv", vlan_id: 30 },
    { ...base, ip_address: "10.10.30.102", hostname: "tv-102", mac_address: "02:10:30:01:01:02", device_id: "tv-102", device_name: "TV-102", device_type: "tv", vlan_id: 30 },
  ];
}

export function makeTopology(): Topology {
  const nodes: Topology["nodes"] = [
    { id: "internet", name: "Simulated Internet", type: "internet", type_label: "External network", connection_status: "online", status_reason: "Simulated WAN up", ip_address: "203.0.113.1", vlan_id: null, vlan_name: null, external: true, simulated: true },
    { id: "router", name: "Hotel Router", type: "router", type_label: "Router", connection_status: "online", status_reason: "Connected", ip_address: "10.10.10.1", vlan_id: 10, vlan_name: "Management", external: false, simulated: true },
    { id: "core-switch", name: "Core Switch", type: "switch", type_label: "Switch", connection_status: "online", status_reason: "Connected", ip_address: "10.10.10.2", vlan_id: 10, vlan_name: "Management", external: false, simulated: true },
    { id: "access-switch", name: "Access Switch", type: "switch", type_label: "Switch", connection_status: "online", status_reason: "Connected", ip_address: "10.10.10.3", vlan_id: 10, vlan_name: "Management", external: false, simulated: true },
    { id: "ap-1", name: "AP1 (Lobby)", type: "access_point", type_label: "Wireless access point", connection_status: "online", status_reason: "Connected", ip_address: "10.10.10.11", vlan_id: 10, vlan_name: "Management", external: false, simulated: true },
    { id: "ap-2", name: "AP2 (West Wing)", type: "access_point", type_label: "Wireless access point", connection_status: "online", status_reason: "Connected", ip_address: "10.10.10.12", vlan_id: 10, vlan_name: "Management", external: false, simulated: true },
    { id: "tv-101", name: "TV-101", type: "tv", type_label: "Smart TV", connection_status: "online", status_reason: "Connected", ip_address: "10.10.30.101", vlan_id: 30, vlan_name: "TV", external: false, simulated: true },
    { id: "tv-102", name: "TV-102", type: "tv", type_label: "Smart TV", connection_status: "online", status_reason: "Connected", ip_address: "10.10.30.102", vlan_id: 30, vlan_name: "TV", external: false, simulated: true },
    { id: "phone-101", name: "Guest Phone 101", type: "phone", type_label: "Guest phone", connection_status: "online", status_reason: "Connected", ip_address: "10.10.20.101", vlan_id: 20, vlan_name: "Guest", external: false, simulated: true },
    { id: "phone-102", name: "Guest Phone 102", type: "phone", type_label: "Guest phone", connection_status: "online", status_reason: "Connected", ip_address: "10.10.20.102", vlan_id: 20, vlan_name: "Guest", external: false, simulated: true },
  ];
  const edges: Topology["edges"] = [
    { id: "internet->router", source: "internet", target: "router", kind: "wan", label: "Simulated WAN", status: "up", detail: "Fake WAN link" },
    { id: "router->core-switch", source: "router", target: "core-switch", kind: "ethernet", label: "802.1Q trunk", status: "up", detail: "Trunk" },
    { id: "core-switch->access-switch", source: "core-switch", target: "access-switch", kind: "ethernet", label: "Ethernet", status: "up", detail: "Uplink" },
    { id: "core-switch->ap-1", source: "core-switch", target: "ap-1", kind: "ethernet", label: "Ethernet", status: "up", detail: "AP uplink" },
    { id: "core-switch->ap-2", source: "core-switch", target: "ap-2", kind: "ethernet", label: "Ethernet", status: "up", detail: "AP uplink" },
    { id: "access-switch->tv-101", source: "access-switch", target: "tv-101", kind: "ethernet", label: "VLAN 30", status: "up", detail: "TV port" },
    { id: "access-switch->tv-102", source: "access-switch", target: "tv-102", kind: "ethernet", label: "VLAN 30", status: "up", detail: "TV port" },
    { id: "ap-1->phone-101", source: "ap-1", target: "phone-101", kind: "wifi", label: "Wi-Fi", status: "up", detail: "HotelNet-Guest" },
    { id: "ap-1->phone-102", source: "ap-1", target: "phone-102", kind: "wifi", label: "Wi-Fi", status: "up", detail: "HotelNet-Guest" },
  ];
  return { simulated: true, note: "Simulated topology only.", nodes, edges };
}

export function makeWifiNetworks() {
  const staffAps = [
    {
      ap_id: "ap-1",
      ap_name: "AP1 (Lobby)",
      ap_status: "online" as const,
      ap_status_reason: "Connected",
      ap_ip: "10.10.10.11",
      bands: [
        { band: "2.4 GHz", channel: 6, connected_devices: [], connected_count: 0 },
        { band: "5 GHz", channel: 36, connected_devices: [], connected_count: 0 },
      ],
    },
    {
      ap_id: "ap-2",
      ap_name: "AP2 (West Wing)",
      ap_status: "online" as const,
      ap_status_reason: "Connected",
      ap_ip: "10.10.10.12",
      bands: [
        { band: "2.4 GHz", channel: 6, connected_devices: [], connected_count: 0 },
        { band: "5 GHz", channel: 36, connected_devices: [], connected_count: 0 },
      ],
    },
  ];
  return {
    simulated: true,
    note: "Wi-Fi values are simulated. No radio hardware is used.",
    weak_signal_threshold_dbm: -75,
    networks: [
      {
        ssid: "HotelNet-Guest",
        vlan_id: 20,
        vlan_name: "Guest",
        security: "WPA2-Personal (simulated)",
        password: "sunrise2026",
        description: "Guest Wi-Fi mapped to VLAN 20.",
        bands: ["2.4 GHz", "5 GHz"],
        access_points: [
          {
            ap_id: "ap-1",
            ap_name: "AP1 (Lobby)",
            ap_status: "online" as const,
            ap_status_reason: "Connected",
            ap_ip: "10.10.10.11",
            bands: [
              { band: "2.4 GHz", channel: 6, connected_devices: [], connected_count: 0 },
              {
                band: "5 GHz",
                channel: 36,
                connected_devices: [
                  { id: "phone-101", name: "Guest Phone 101", signal_strength: -58, signal_ok: true, band: "5 GHz", ip_address: "10.10.20.101", connection_status: "online" as const },
                  { id: "phone-102", name: "Guest Phone 102", signal_strength: -60, signal_ok: true, band: "5 GHz", ip_address: "10.10.20.102", connection_status: "online" as const },
                ],
                connected_count: 2,
              },
            ],
          },
          {
            ap_id: "ap-2",
            ap_name: "AP2 (West Wing)",
            ap_status: "online" as const,
            ap_status_reason: "Connected",
            ap_ip: "10.10.10.12",
            bands: [
              { band: "2.4 GHz", channel: 6, connected_devices: [], connected_count: 0 },
              { band: "5 GHz", channel: 36, connected_devices: [], connected_count: 0 },
            ],
          },
        ],
        connected_device_count: 2,
      },
      {
        ssid: "HotelNet-Staff",
        vlan_id: 10,
        vlan_name: "Management",
        security: "WPA2-Personal (simulated)",
        password: "staff-2026",
        description: "Staff Wi-Fi mapped to VLAN 10.",
        bands: ["2.4 GHz", "5 GHz"],
        access_points: staffAps,
        connected_device_count: 0,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Casting and diagnostics
// ---------------------------------------------------------------------------

const CHECK_SPECS: { id: string; title: string }[] = [
  { id: "phone_wifi", title: "Phone connected to Wi-Fi with usable signal" },
  { id: "tv_powered", title: "Smart TV is powered on" },
  { id: "tv_network", title: "Smart TV is connected to the network" },
  { id: "phone_ip", title: "Phone has a valid IP address" },
  { id: "tv_ip", title: "Smart TV has a valid IP address" },
  { id: "vlan_compatibility", title: "Devices are in compatible network segments" },
  { id: "guest_isolation", title: "Guest isolation permits cast traffic" },
  { id: "discovery", title: "Simulated discovery service finds the TV" },
  { id: "communication_rules", title: "Communication rules allow the cast connection (TCP 8009)" },
];

export function makeCastingResult(failedCheck: string | null): CastingResult {
  const failedIndex = failedCheck ? CHECK_SPECS.findIndex((spec) => spec.id === failedCheck) : -1;
  const checks: CastCheck[] = CHECK_SPECS.map((spec, index) => {
    let status: CastCheck["status"] = "PASS";
    if (failedIndex >= 0) {
      if (index === failedIndex) status = "FAIL";
      else if (index > failedIndex) status = "BLOCKED";
    }
    const passed = status === "PASS";
    return {
      id: spec.id,
      step: index + 1,
      title: spec.title,
      status,
      passed,
      what_checked: `Simulated check of: ${spec.title.toLowerCase()}.`,
      why: passed
        ? "The simulated condition is satisfied."
        : status === "FAIL"
          ? `The simulated check failed at ${spec.id}.`
          : "Blocked by an earlier failing check.",
      likely_cause: passed ? null : status === "FAIL" ? "A simulated configuration problem causes this check to fail." : null,
      recommendations: passed
        ? []
        : status === "FAIL"
          ? ["Review the affected device settings and policy, then run the casting diagnostic again."]
          : ["Fix the earlier failing check first, then rerun the diagnostic."],
      code: passed ? "OK" : status === "FAIL" ? "CHECK_FAILED" : "BLOCKED",
    };
  });
  const success = failedCheck === null;
  return {
    id: "cast-1",
    timestamp: NOW,
    kind: "casting",
    operation: "casting",
    title: "Casting diagnostic: Guest Phone 101 → TV-101",
    source_id: "phone-101",
    destination_id: "tv-101",
    target: "TV-101 (10.10.30.101)",
    phone_id: "phone-101",
    tv_id: "tv-101",
    success,
    passed: success,
    status: success ? "PASS" : "FAIL",
    summary: success
      ? "Casting succeeded: Guest Phone 101 can cast to TV-101."
      : `Casting failed at the ${failedCheck} check.`,
    what_checked: "Nine simulated conditions for phone-to-TV casting.",
    why: success ? "All nine simulated checks passed." : "An earlier simulated check failed, so later checks are blocked.",
    likely_cause: success ? null : "A simulated configuration problem causes casting to fail.",
    recommendations: success
      ? ["Casting works in the simulation. No action is needed."]
      : ["Fix the first failing check, then run the casting diagnostic again."],
    checks,
    failed_check: failedCheck,
    details: {
      phone_id: "phone-101",
      tv_id: "tv-101",
      failed_check: failedCheck,
      checks,
      note: "Simulated casting checklist. No real traffic is sent.",
      simulated: true,
    },
    simulated: true,
  };
}

export function makeDiagnosticResult(overrides: Partial<DiagnosticResult> = {}): DiagnosticResult {
  return {
    id: "diag-1",
    timestamp: NOW,
    kind: "diagnostic",
    operation: "ping",
    title: "Simulated ping: Guest Phone 101 → TV-101",
    source_id: "phone-101",
    destination_id: "tv-101",
    target: "10.10.30.101",
    status: "PASS",
    passed: true,
    what_checked: "Four simulated ICMP echo requests along the modelled path.",
    why: "All four simulated replies arrived.",
    likely_cause: null,
    recommendations: ["The simulated path works. Test the application port or casting next."],
    details: {
      checks: [
        { check: "Source online", status: "PASS", detail: "Guest Phone 101 is online." },
        { check: "Destination reachable", status: "PASS", detail: "TV-101 is reachable in the simulation." },
      ],
      packets_sent: 4,
      packets_received: 4,
      packet_loss_percent: 0,
      rtt_ms: 6,
      target_ip: "10.10.30.101",
    },
    simulated: true,
    ...overrides,
  };
}

export function makePortDiagnostic(port: number, passed: boolean): DiagnosticResult {
  return makeDiagnosticResult({
    id: `diag-port-${port}`,
    operation: "port",
    title: `Simulated TCP port test: Guest Phone 101 → TV-101 port ${port}`,
    passed,
    status: passed ? "PASS" : "FAIL",
    what_checked: `Simulated TCP connection to port ${port} on TV-101.`,
    why: passed ? `Simulated TCP port ${port} accepted the connection.` : `No simulated service listens on TCP port ${port}.`,
    likely_cause: passed ? null : "The port is not open on the simulated TV.",
    recommendations: passed ? ["The simulated port is open."] : ["Use the cast control port TCP 8009 and check the cast policy."],
    details: { port, target_ip: "10.10.30.101", code: passed ? "PORT_OPEN" : "PORT_CLOSED", checks: [] },
  });
}

export function makeHistoryItem(overrides: Partial<HistoryItem> = {}): HistoryItem {
  return {
    id: "h1",
    timestamp: NOW,
    kind: "casting",
    operation: "casting",
    title: "Casting diagnostic: Guest Phone 101 → TV-101",
    status: "FAIL",
    passed: false,
    summary: "Casting failed at the discovery check.",
    source_id: "phone-101",
    destination_id: "tv-101",
    details: { failed_check: "discovery", simulated: true },
    ...overrides,
  };
}

export function makeHistory(): HistoryItem[] {
  return [
    makeHistoryItem(),
    makeHistoryItem({
      id: "h2",
      kind: "diagnostic",
      operation: "ping",
      title: "Simulated ping: Guest Phone 101 → TV-101",
      status: "PASS",
      passed: true,
      summary: "4 of 4 simulated replies received.",
      details: { packets_sent: 4, packets_received: 4 },
    }),
  ];
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

const SCENARIO_DEFS: { id: string; title: string; category: string; difficulty: string }[] = [
  { id: "tv-disconnected", title: "Smart TV disconnected from network", category: "Smart TV", difficulty: "Beginner" },
  { id: "wifi-wrong-password", title: "Guest phone cannot connect to hotel Wi-Fi", category: "Wi-Fi", difficulty: "Beginner" },
  { id: "incorrect-ip-config", title: "Incorrect IP address configuration", category: "IP addressing", difficulty: "Intermediate" },
  { id: "duplicate-ip", title: "Duplicate IP address", category: "IP addressing", difficulty: "Intermediate" },
  { id: "dhcp-failure", title: "DHCP address assignment failure", category: "DHCP", difficulty: "Intermediate" },
  { id: "dns-failure", title: "DNS resolution failure", category: "DNS", difficulty: "Intermediate" },
  { id: "wrong-gateway", title: "Incorrect default gateway", category: "IP addressing", difficulty: "Intermediate" },
  { id: "weak-wifi-signal", title: "Weak Wi-Fi signal", category: "Wi-Fi", difficulty: "Intermediate" },
  { id: "ap-unavailable", title: "Access point unavailable", category: "Wi-Fi", difficulty: "Intermediate" },
  { id: "vlan-separation", title: "Phone cannot discover TV because of VLAN separation", category: "VLAN & discovery", difficulty: "Advanced" },
  { id: "guest-isolation", title: "Casting discovery blocked by guest isolation", category: "Guest isolation", difficulty: "Advanced" },
  { id: "cast-port-blocked", title: "TV is online but casting connection fails", category: "Casting policy", difficulty: "Advanced" },
];

export function makeScenarioSummaries(): ScenarioSummary[] {
  return SCENARIO_DEFS.map((definition, index) => ({
    id: definition.id,
    number: index + 1,
    title: definition.title,
    category: definition.category,
    difficulty: definition.difficulty,
    problem: `Simulated incident: ${definition.title.toLowerCase()}. A guest reports a casting problem.`,
    affected_devices: [
      { id: "tv-101", name: "TV-101", type: "tv" },
      { id: "phone-101", name: "Guest Phone 101", type: "phone" },
    ],
    modes: ["training", "challenge"],
  }));
}

export function makeScenarios(): ScenariosListResponse {
  return {
    simulated: true,
    simulation_note: "All scenarios are simulated in memory.",
    modes: [
      {
        id: "training",
        label: "Beginner training",
        description: "Guided hints and one-click tests. Run the key casting diagnostic to unlock the root cause.",
      },
      {
        id: "challenge",
        label: "Technician challenge",
        description: "Hints and test shortcuts are hidden. Choose your own devices and tests.",
      },
    ],
    scenarios: makeScenarioSummaries(),
  };
}

const SCENARIO_PRESETS: ScenarioState["test_presets"] = [
  {
    id: "cast-101-101",
    kind: "casting",
    operation: "casting",
    source_id: "phone-101",
    destination_id: "tv-101",
    hostname: null,
    port: null,
    label: "Run full casting diagnostic: Guest Phone 101 → TV-101",
    description: "Runs all nine casting checks and shows the first failing check.",
    title: "Casting diagnostic",
  },
  {
    id: "vlan-check",
    kind: "diagnostic",
    operation: "vlan",
    source_id: "phone-101",
    destination_id: "tv-101",
    hostname: null,
    port: null,
    label: "VLAN compatibility check: Guest Phone 101 → TV-101",
    description: "Checks VLANs, inter-VLAN routing and guest isolation.",
    title: "VLAN compatibility check",
  },
];

export function makeScenarioState(overrides: Partial<ScenarioState> = {}): ScenarioState {
  const summary = makeScenarioSummaries()[9];
  return {
    simulated: true,
    scenario: {
      id: summary.id,
      number: summary.number,
      title: summary.title,
      category: summary.category,
      difficulty: summary.difficulty,
      problem: summary.problem,
      affected_devices: [
        { id: "phone-101", name: "Guest Phone 101", type: "phone", connection_status: "online", status_reason: "Connected", ip_address: "10.10.20.101", vlan_id: 20, vlan_name: "Guest" },
        { id: "tv-101", name: "TV-101", type: "tv", connection_status: "online", status_reason: "Connected", ip_address: "10.10.30.101", vlan_id: 30, vlan_name: "TV" },
      ],
      max_tests: 12,
    },
    mode: "training",
    mode_label: "Beginner training",
    mode_description: "Guided practice with hints and one-click tests.",
    started_at: NOW,
    diagnosed: false,
    root_cause_revealed: false,
    resolved: false,
    completed_tests: [],
    training_steps: [
      "Start with the VLAN compatibility check between Guest Phone 101 and TV-101.",
      "Run the full casting diagnostic. Find the first failing check.",
    ],
    test_presets: SCENARIO_PRESETS,
    challenge_note: "Hints are hidden in technician challenge mode.",
    root_cause: null,
    solution: null,
    learning: null,
    casting_disclaimer: "All tests are simulated.",
    ...overrides,
  };
}

export function makeChallengeState(overrides: Partial<ScenarioState> = {}): ScenarioState {
  return makeScenarioState({
    mode: "challenge",
    mode_label: "Technician challenge",
    mode_description: "Hints and test shortcuts are hidden.",
    training_steps: [],
    test_presets: [],
    ...overrides,
  });
}
