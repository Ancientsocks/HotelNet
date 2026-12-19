// REST client for the HotelNet FastAPI backend.
// In development, relative /api paths are proxied by Vite to 127.0.0.1:8000.

import type {
  ActiveScenarioResponse,
  CastingResult,
  Device,
  DhcpResult,
  DiagnosticOperation,
  DiagnosticResult,
  DnsSimulationResult,
  HistoryItem,
  Lease,
  NetworkSettings,
  PingSimulationResult,
  ScenarioFixResponse,
  ScenarioMode,
  ScenarioState,
  ScenariosListResponse,
  SegmentsResponse,
  Summary,
  Topology,
  UpdateDeviceResult,
  UpdateSettingsResult,
  WifiActionResult,
  WifiNetworksResponse,
} from "./types";

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "").replace(/\/$/, "");

export class ApiRequestError extends Error {
  code: string;
  status: number;
  fields: Record<string, string>;
  details: string[];

  constructor(
    message: string,
    code = "UNKNOWN_ERROR",
    status = 0,
    fields: Record<string, string> = {},
    details: string[] = [],
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
    this.status = status;
    this.fields = fields;
    this.details = details;
  }
}

interface ErrorBody {
  error?: {
    code?: string;
    message?: string;
    fields?: Record<string, string>;
    details?: string[];
  };
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
    });
  } catch {
    throw new ApiRequestError(
      "Cannot reach the HotelNet API. Check that the backend is running on http://127.0.0.1:8000.",
      "NETWORK_ERROR",
      0,
    );
  }

  let body: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const errBody = (body ?? {}) as ErrorBody;
    const err = errBody.error;
    throw new ApiRequestError(
      err?.message ?? `Request failed with HTTP ${response.status}.`,
      err?.code ?? "HTTP_ERROR",
      response.status,
      err?.fields ?? {},
      err?.details ?? [],
    );
  }
  return body as T;
}

function jsonBody(data: unknown): RequestInit {
  return { method: "POST", body: JSON.stringify(data ?? {}) };
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export const getSummary = () => request<Summary>("/api/network/summary");
export const getTopology = () => request<Topology>("/api/network/topology");
export const getSegments = () => request<SegmentsResponse>("/api/network/segments");
export const getSettings = () => request<NetworkSettings>("/api/network/settings");
export const updateSettings = (changes: Record<string, boolean | number>) =>
  request<UpdateSettingsResult>("/api/network/settings", {
    method: "PUT",
    body: JSON.stringify(changes),
  });
export const resetNetwork = () =>
  request<{ message: string; summary: Summary; simulated: boolean }>("/api/network/reset", {
    method: "POST",
  });

// ---------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------

export const listDevices = () => request<{ devices: Device[]; count: number; simulated: boolean }>("/api/devices");
export const getDevice = (id: string) => request<Device>(`/api/devices/${encodeURIComponent(id)}`);
export const updateDevice = (id: string, changes: Record<string, string | number | boolean>) =>
  request<UpdateDeviceResult>(`/api/devices/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(changes),
  });
export const connectWifi = (
  phoneId: string,
  payload: { ssid: string; password: string; ap_id?: string; band?: "2.4 GHz" | "5 GHz" },
) =>
  request<WifiActionResult>(`/api/devices/${encodeURIComponent(phoneId)}/wifi/connect`, jsonBody(payload));
export const disconnectWifi = (phoneId: string) =>
  request<WifiActionResult>(`/api/devices/${encodeURIComponent(phoneId)}/wifi/disconnect`, { method: "POST" });

// ---------------------------------------------------------------------------
// Wi-Fi and IPAM
// ---------------------------------------------------------------------------

export const getWifiNetworks = () => request<WifiNetworksResponse>("/api/wifi/networks");
export const getLeases = () => request<{ leases: Lease[]; count: number; simulated: boolean }>("/api/ipam/leases");
export const simulateDhcp = (deviceId: string) =>
  request<DhcpResult>("/api/simulate/dhcp", jsonBody({ device_id: deviceId }));

// ---------------------------------------------------------------------------
// Simulations and diagnostics
// ---------------------------------------------------------------------------

export const simulateDns = (deviceId: string, hostname: string) =>
  request<DnsSimulationResult>("/api/simulate/dns", jsonBody({ device_id: deviceId, hostname }));

export const simulatePing = (payload: { source_id: string; destination_id?: string | null; target_ip?: string | null }) =>
  request<PingSimulationResult>("/api/simulate/ping", jsonBody(payload));

export interface DiagnosticPayload {
  source_id: string;
  destination_id?: string | null;
  operation: DiagnosticOperation;
  target_ip?: string | null;
  hostname?: string | null;
  port?: number | null;
}

export const runDiagnostic = (payload: DiagnosticPayload) =>
  request<DiagnosticResult>("/api/diagnostics/run", jsonBody(payload));

export const runCasting = (phoneId: string, tvId: string) =>
  request<CastingResult>("/api/diagnostics/casting", jsonBody({ phone_id: phoneId, tv_id: tvId }));

export const getHistory = (kind?: string, limit = 100) => {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (kind) params.set("kind", kind);
  return request<{ items: HistoryItem[]; count: number; total_stored: number; simulated: boolean }>(
    `/api/diagnostics/history?${params.toString()}`,
  );
};

export const clearHistory = () =>
  request<{ message: string; cleared: number; simulated: boolean }>("/api/diagnostics/history", {
    method: "DELETE",
  });

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

export const getScenarios = () => request<ScenariosListResponse>("/api/scenarios");
export const getActiveScenario = () => request<ActiveScenarioResponse>("/api/scenarios/active");
export const executeScenario = (scenarioId: string, mode: ScenarioMode) =>
  request<ScenarioState>(`/api/scenarios/${encodeURIComponent(scenarioId)}/execute`, jsonBody({ mode }));
export const revealScenario = () =>
  request<ScenarioState>("/api/scenarios/active/reveal", { method: "POST" });
export const fixScenario = () =>
  request<ScenarioFixResponse>("/api/scenarios/active/fix", { method: "POST" });
export const exitScenario = () =>
  request<{ message: string; was_active: boolean; summary: Summary }>("/api/scenarios/active/exit", {
    method: "POST",
  });
