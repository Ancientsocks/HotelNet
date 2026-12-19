import { useState } from "react";
import {
  Activity,
  ArrowRight,
  Globe,
  Info,
  ListChecks,
  Network,
  Play,
  Radar,
  Route,
  Search,
  Send,
  ShieldAlert,
  Stethoscope,
  Terminal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { ApiRequestError, runDiagnostic, type DiagnosticPayload } from "../lib/api";
import { errorMessage, OPERATION_LABELS } from "../lib/format";
import type { Device, DiagnosticOperation, DiagnosticResult } from "../lib/types";
import { DiagnosticResultCard } from "../components/DiagnosticResultCard";
import { Alert, EmptyState, FieldHint, LoadingBlock, PageIntro, Pill, Spinner } from "../components/ui";

const OPERATIONS: { id: DiagnosticOperation; icon: LucideIcon; description: string; needs: string }[] = [
  {
    id: "ping",
    icon: Send,
    description: "Simulated ICMP echo requests from the source to a destination device or IP address.",
    needs: "Source + destination (or target IP)",
  },
  {
    id: "ip_config",
    icon: ListChecks,
    description: "Inspect IPv4 settings, VLAN placement, uniqueness and whether the device is online.",
    needs: "Source only",
  },
  {
    id: "dns",
    icon: Globe,
    description: "Resolve a hotel name through the simulated DNS server from the source device.",
    needs: "Source + hostname",
  },
  {
    id: "gateway",
    icon: Route,
    description: "Test whether the source can reach its configured default gateway (the VLAN router).",
    needs: "Source only",
  },
  {
    id: "discovery",
    icon: Radar,
    description: "Run the simplified mDNS/DNS cast discovery from a guest phone to a smart TV.",
    needs: "Phone + TV",
  },
  {
    id: "vlan",
    icon: Network,
    description: "Compare VLANs, check inter-VLAN routing and see whether guest isolation blocks the path.",
    needs: "Source + destination",
  },
  {
    id: "port",
    icon: Terminal,
    description: "Simulate a TCP connection to a port on the destination. Default target is cast port 8009.",
    needs: "Source + destination + port",
  },
];

const OPERATION_BY_ID = Object.fromEntries(OPERATIONS.map((item) => [item.id, item])) as Record<
  DiagnosticOperation,
  (typeof OPERATIONS)[number]
>;

interface Preset {
  label: string;
  payload: DiagnosticPayload;
  form: {
    operation: DiagnosticOperation;
    sourceId: string;
    destinationId: string;
    hostname: string;
    port: string;
    targetIp: string;
  };
}

const PRESETS: Preset[] = [
  {
    label: "Ping Phone 101 → TV-101",
    payload: { source_id: "phone-101", destination_id: "tv-101", operation: "ping" },
    form: { operation: "ping", sourceId: "phone-101", destinationId: "tv-101", hostname: "cast.hotelnet.local", port: "8009", targetIp: "" },
  },
  {
    label: "Inspect TV-101 IP configuration",
    payload: { source_id: "tv-101", operation: "ip_config" },
    form: { operation: "ip_config", sourceId: "tv-101", destinationId: "tv-101", hostname: "cast.hotelnet.local", port: "8009", targetIp: "" },
  },
  {
    label: "DNS lookup from Phone 101",
    payload: { source_id: "phone-101", operation: "dns", hostname: "cast.hotelnet.local" },
    form: { operation: "dns", sourceId: "phone-101", destinationId: "tv-101", hostname: "cast.hotelnet.local", port: "8009", targetIp: "" },
  },
  {
    label: "Gateway check Phone 101",
    payload: { source_id: "phone-101", operation: "gateway" },
    form: { operation: "gateway", sourceId: "phone-101", destinationId: "tv-101", hostname: "cast.hotelnet.local", port: "8009", targetIp: "" },
  },
  {
    label: "Discovery Phone 101 → TV-101",
    payload: { source_id: "phone-101", destination_id: "tv-101", operation: "discovery" },
    form: { operation: "discovery", sourceId: "phone-101", destinationId: "tv-101", hostname: "cast.hotelnet.local", port: "8009", targetIp: "" },
  },
  {
    label: "VLAN check Phone 101 → TV-101",
    payload: { source_id: "phone-101", destination_id: "tv-101", operation: "vlan" },
    form: { operation: "vlan", sourceId: "phone-101", destinationId: "tv-101", hostname: "cast.hotelnet.local", port: "8009", targetIp: "" },
  },
  {
    label: "TCP 8009 Phone 101 → TV-101",
    payload: { source_id: "phone-101", destination_id: "tv-101", operation: "port", port: 8009 },
    form: { operation: "port", sourceId: "phone-101", destinationId: "tv-101", hostname: "cast.hotelnet.local", port: "8009", targetIp: "" },
  },
];

function optionLabel(device: Device): string {
  const ip = device.ip_address ?? "no IP";
  const status = device.connection_status === "online" ? "" : ` — ${device.connection_status}`;
  return `${device.name} (${ip})${status}`;
}

export function TroubleshootingPage() {
  const { devices, loading, refresh } = useNetwork();
  const [operation, setOperation] = useState<DiagnosticOperation>("ping");
  const [sourceId, setSourceId] = useState("phone-101");
  const [destinationId, setDestinationId] = useState("tv-101");
  const [hostname, setHostname] = useState("cast.hotelnet.local");
  const [port, setPort] = useState("8009");
  const [targetIp, setTargetIp] = useState("");
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsDestination = ["ping", "discovery", "vlan", "port"].includes(operation);
  const destinationRequired = ["discovery", "vlan", "port"].includes(operation);
  const showHostname = operation === "dns";
  const showPort = operation === "port";
  const showTargetIp = operation === "ping";

  const sourcePool = useMemoSourcePool(devices, operation);
  const destinationPool = operation === "discovery" ? devices.filter((device) => device.type === "tv") : devices;

  const sourceDevice = devices.find((device) => device.id === sourceId);
  const destinationDevice = devices.find((device) => device.id === destinationId);

  function handleOperationChange(next: DiagnosticOperation) {
    setOperation(next);
    setError(null);
    const pool = next === "discovery" ? devices.filter((device) => device.type === "phone") : devices;
    if (!pool.some((device) => device.id === sourceId)) {
      const fallback = pool.find((device) => device.id === "phone-101") ?? pool[0];
      if (fallback) setSourceId(fallback.id);
    }
    if (next === "discovery" && !devices.some((device) => device.id === destinationId && device.type === "tv")) {
      setDestinationId("tv-101");
    }
    if (["ip_config", "gateway", "dns"].includes(next)) {
      // Destination is ignored for single-device operations; keep the value for later.
    }
    if (["ping", "vlan", "port", "discovery"].includes(next) && !destinationId) {
      setDestinationId("tv-101");
    }
  }

  const runPayload = async (payload: DiagnosticPayload) => {
    setRunning(true);
    setError(null);
    try {
      const res = await runDiagnostic(payload);
      setResult(res);
      await refresh();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setRunning(false);
    }
  };

  const handleRun = async () => {
    if (!sourceId) {
      setError("Choose a source device.");
      return;
    }
    if (!sourcePool.some((device) => device.id === sourceId)) {
      setError(
        operation === "discovery"
          ? "The discovery check needs a guest phone as the source device."
          : "Choose a valid source device for this operation.",
      );
      return;
    }
    if (operation === "discovery" && !destinationPool.some((device) => device.id === destinationId)) {
      setError("The discovery check needs a smart TV as the destination device.");
      return;
    }
    if (destinationRequired && !destinationId) {
      setError("This operation needs a destination device.");
      return;
    }
    if (operation === "ping" && !destinationId && !targetIp.trim()) {
      setError("Choose a destination device or enter a target IPv4 address for the ping.");
      return;
    }
    const payload: DiagnosticPayload = { source_id: sourceId, operation };
    if (needsDestination && destinationId) payload.destination_id = destinationId;
    if (operation === "ping" && !destinationId && targetIp.trim()) payload.target_ip = targetIp.trim();
    if (operation === "dns") payload.hostname = hostname.trim() || "cast.hotelnet.local";
    if (operation === "port") {
      const portNumber = Number(port);
      if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
        setError("Port must be a whole number between 1 and 65535.");
        return;
      }
      payload.port = portNumber;
    }
    await runPayload(payload);
  };

  const applyPreset = async (preset: Preset) => {
    setOperation(preset.form.operation);
    setSourceId(preset.form.sourceId);
    setDestinationId(preset.form.destinationId);
    setHostname(preset.form.hostname);
    setPort(preset.form.port);
    setTargetIp(preset.form.targetIp);
    await runPayload(preset.payload);
  };

  if (loading && devices.length === 0) return <LoadingBlock />;

  const activeOp = OPERATION_BY_ID[operation];
  const OpIcon = activeOp.icon;

  return (
    <div className="space-y-5">
      <PageIntro
        title="Troubleshooting tool"
        description="Select a source device, a destination when needed, and a diagnostic operation. HotelNet runs the test against its simulated network model and explains what it checked, why it passed or failed, the likely cause and what to do next."
        actions={<Pill><ShieldAlert className="h-3 w-3 text-amber-500" aria-hidden="true" /> Not a real ping or network scan</Pill>}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
        {/* Builder */}
        <div className="space-y-5">
          <section className="card" aria-label="Diagnostic test builder">
            <div className="card-header">
              <div>
                <h2 className="card-title">Build a simulated test</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">All seven operations run in software.</p>
              </div>
              <Stethoscope className="h-5 w-5 text-brand-600" aria-hidden="true" />
            </div>
            <div className="space-y-4 p-4">
              <div>
                <label htmlFor="diag-operation" className="label">Diagnostic operation</label>
                <select
                  id="diag-operation"
                  className="input mt-1"
                  value={operation}
                  onChange={(event) => handleOperationChange(event.target.value as DiagnosticOperation)}
                  disabled={running}
                >
                  {OPERATIONS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {OPERATION_LABELS[item.id]}
                    </option>
                  ))}
                </select>
                <div className="mt-2 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600 dark:bg-slate-950/50 dark:text-slate-400">
                  <OpIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span>
                    {activeOp.description} <span className="font-semibold text-slate-700 dark:text-slate-300">Needs:</span> {activeOp.needs}.
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="diag-source" className="label">Source device</label>
                <select
                  id="diag-source"
                  className="input mt-1"
                  value={sourceId}
                  onChange={(event) => setSourceId(event.target.value)}
                  disabled={running}
                >
                  {sourcePool.map((device) => (
                    <option key={device.id} value={device.id}>
                      {optionLabel(device)}
                    </option>
                  ))}
                </select>
                <FieldHint>
                  {operation === "discovery"
                    ? "Discovery can only start from a guest phone."
                    : "The device that sends the simulated traffic or query."}
                </FieldHint>
              </div>

              {needsDestination && (
                <div>
                  <label htmlFor="diag-destination" className="label">
                    Destination device{" "}
                    {!destinationRequired && <span className="font-normal normal-case text-slate-400">(optional for ping if you enter a target IP)</span>}
                  </label>
                  <select
                    id="diag-destination"
                    className="input mt-1"
                    value={destinationId}
                    onChange={(event) => setDestinationId(event.target.value)}
                    disabled={running}
                  >
                    {!destinationRequired && <option value="">— None (use target IP below) —</option>}
                    {destinationPool.map((device) => (
                      <option key={device.id} value={device.id}>
                        {optionLabel(device)}
                      </option>
                    ))}
                  </select>
                  <FieldHint>
                    {operation === "discovery"
                      ? "Discovery must target a smart TV."
                      : operation === "ping"
                        ? "When a destination device is selected, its IP is used. Clear it to ping a manual IP address."
                        : "The device that should receive or answer the simulated test."}
                  </FieldHint>
                </div>
              )}

              {showTargetIp && (
                <div>
                  <label htmlFor="diag-target-ip" className="label">Target IP address (optional)</label>
                  <input
                    id="diag-target-ip"
                    className="input mt-1 font-mono"
                    value={targetIp}
                    onChange={(event) => setTargetIp(event.target.value)}
                    placeholder="e.g. 10.10.30.101, 10.10.30.254 or 203.0.113.1"
                    disabled={running || Boolean(destinationId)}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <FieldHint>
                    Only used when no destination device is selected. 203.0.113.1 is the fake Internet host; 10.10.30.254
                    is an unused address in the TV subnet.
                  </FieldHint>
                </div>
              )}

              {showHostname && (
                <div>
                  <label htmlFor="diag-hostname" className="label">Hostname to resolve</label>
                  <input
                    id="diag-hostname"
                    className="input mt-1 font-mono"
                    value={hostname}
                    onChange={(event) => setHostname(event.target.value)}
                    placeholder="cast.hotelnet.local"
                    disabled={running}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {["cast.hotelnet.local", "tv-101.hotelnet.local", "router.hotelnet.local", "missing.hotelnet.local"].map((name) => (
                      <button
                        key={name}
                        type="button"
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-600 hover:border-brand-400 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                        onClick={() => setHostname(name)}
                        disabled={running}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  <FieldHint>
                    The simulated DNS zone contains router, dhcp, dns, ap1, ap2, cast and tv-101…tv-110 names.
                  </FieldHint>
                </div>
              )}

              {showPort && (
                <div>
                  <label htmlFor="diag-port" className="label">TCP port</label>
                  <input
                    id="diag-port"
                    type="number"
                    min={1}
                    max={65535}
                    className="input mt-1 font-mono"
                    value={port}
                    onChange={(event) => setPort(event.target.value)}
                    disabled={running}
                  />
                  <FieldHint>
                    8009 is the simulated cast control port on TVs. DNS listens on 53, DHCP on 67, and the router answers
                    on 80/443. Other ports are closed in the simulation.
                  </FieldHint>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                <p className="font-semibold text-slate-700 dark:text-slate-200">Selected path</p>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-100">{sourceDevice?.name ?? "—"}</span>
                  {needsDestination && (
                    <>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {destinationId ? (destinationDevice?.name ?? destinationId) : targetIp.trim() || "target IP"}
                      </span>
                    </>
                  )}
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                    {OPERATION_LABELS[operation]}
                  </span>
                </p>
              </div>

              {error && <Alert tone="error" title="Diagnostic could not run">{error}</Alert>}

              <button type="button" className="btn-primary w-full" onClick={handleRun} disabled={running}>
                {running ? <Spinner /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {running ? "Running simulated diagnostic…" : "Run simulated diagnostic"}
              </button>
            </div>
          </section>

          <section className="card" aria-label="Quick tests">
            <div className="card-header">
              <div>
                <h2 className="card-title">One-click tests</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Load a common test and run it right away.</p>
              </div>
              <Search className="h-4 w-4 text-brand-600" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1.5 p-3">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  onClick={() => void applyPreset(preset)}
                  disabled={running}
                >
                  <span>{preset.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Result */}
        <div className="min-w-0 space-y-5">
          {error && !result && (
            <Alert tone="info" title="How this tool works">
              Choose a source and (when needed) a destination, then run a test. Typical start: Phone 101 → TV 101 ping, or
              a full casting diagnostic on the Smart-TV Casting page.
            </Alert>
          )}
          {result ? (
            <DiagnosticResultCard result={result} />
          ) : (
            <section className="card" aria-label="Diagnostic result placeholder">
              <EmptyState
                icon={<Activity className="h-7 w-7" />}
                title="No diagnostic has been run yet"
                description="Use the test builder or pick a one-click test. Results show PASS or FAIL, what was checked, why, the likely cause, and recommended troubleshooting steps. Every run is saved to Diagnostic Logs."
              />
            </section>
          )}

          <section className="card p-4" aria-label="Troubleshooting approach">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Info className="h-4 w-4 text-brand-600" aria-hidden="true" />
              A simple troubleshooting order
            </h3>
            <ol className="mt-2 grid grid-cols-1 gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400 md:grid-cols-2">
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">1. Power and link:</span> is the device on and connected (Wi-Fi or Ethernet)?</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">2. IP settings:</span> valid, unique address, /24 mask, correct gateway, correct DNS server?</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">3. Local gateway:</span> can the device reach 10.10.VLAN.1?</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">4. Name resolution:</span> does DNS return the expected IPv4 address?</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">5. Path across VLANs:</span> is routing enabled, and is isolation or an ACL blocking traffic?</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">6. Discovery and ports:</span> can the phone find the TV, and is the application port (TCP 8009) open?</li>
            </ol>
            <p className="mt-3 flex items-start gap-1.5 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Every result on this page comes from HotelNet's simulated model. It is not a real ping, DNS query, port
                scan, discovery sweep or network connection.
              </span>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function useMemoSourcePool(devices: Device[], operation: DiagnosticOperation): Device[] {
  if (operation === "discovery") return devices.filter((device) => device.type === "phone");
  return devices;
}
