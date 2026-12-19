import {
  CheckCircle2,
  Info,
  Lightbulb,
  ListChecks,
  Wrench,
  XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { DiagnosticResult, PingSimulationResult } from "../lib/types";
import { formatDateTime, OPERATION_LABELS } from "../lib/format";
import { PassFailBadge } from "./ui";

type ResultLike = DiagnosticResult | PingSimulationResult;

function isPingSim(result: ResultLike): result is PingSimulationResult {
  return "packets_sent" in result;
}

interface DetailRow {
  label: string;
  value: string;
}

function detailRows(result: ResultLike): DetailRow[] {
  const rows: DetailRow[] = [];
  if (isPingSim(result)) {
    rows.push({ label: "Packets sent / received", value: `${result.packets_sent} / ${result.packets_received}` });
    rows.push({ label: "Packet loss", value: `${result.packet_loss_percent}%` });
    rows.push({ label: "Round-trip time", value: result.rtt_ms !== null ? `${result.rtt_ms} ms (simulated)` : "No reply" });
    if (result.target_ip) rows.push({ label: "Target IP", value: result.target_ip });
    return rows;
  }
  const d = (result.details ?? {}) as Record<string, unknown>;
  const add = (label: string, key: string, suffix = "") => {
    const value = d[key];
    if (value !== undefined && value !== null && value !== "") rows.push({ label, value: `${String(value)}${suffix}` });
  };
  if (result.operation === "ping") {
    add("Packets sent", "packets_sent");
    add("Packets received", "packets_received");
    add("Packet loss", "packet_loss_percent", "%");
    if (d.rtt_ms !== null && d.rtt_ms !== undefined) add("Round-trip time", "rtt_ms", " ms (simulated)");
    add("Target IP", "target_ip");
  } else if (result.operation === "ip_config") {
    add("IP address", "ip_address");
    add("Subnet mask", "subnet_mask");
    if (d.prefix_length !== null && d.prefix_length !== undefined) rows.push({ label: "Prefix", value: `/${String(d.prefix_length)}` });
    add("Default gateway", "default_gateway");
    add("DNS server", "dns_server");
    if (d.vlan_id !== null && d.vlan_id !== undefined) rows.push({ label: "VLAN", value: `${String(d.vlan_id)} · ${String(d.vlan_name ?? "")}` });
    add("Addressing mode", "ip_mode");
    add("Connection status", "connection_status");
  } else if (result.operation === "gateway") {
    add("Configured gateway", "configured_gateway");
    add("Expected gateway", "expected_gateway");
    if (d.rtt_ms !== null && d.rtt_ms !== undefined) add("Simulated reply time", "rtt_ms", " ms");
  } else if (result.operation === "dns") {
    add("Hostname", "hostname");
    add("DNS server", "dns_server");
    add("Resolved IPv4", "resolved_ip");
    if (d.latency_ms !== null && d.latency_ms !== undefined) add("Query time", "latency_ms", " ms (simulated)");
    add("Result code", "code");
  } else if (result.operation === "discovery") {
    add("Discovery status", "discovery_status");
    add("Target VLAN", "tv_vlan");
    add("Phone VLAN", "phone_vlan");
    add("Result code", "code");
  } else if (result.operation === "vlan") {
    if (d.source_vlan !== undefined) rows.push({ label: "Source VLAN", value: `${String(d.source_vlan)} · ${String(d.source_vlan_name ?? "")}` });
    if (d.destination_vlan !== undefined) rows.push({ label: "Destination VLAN", value: `${String(d.destination_vlan)} · ${String(d.destination_vlan_name ?? "")}` });
    if (d.same_vlan !== undefined) rows.push({ label: "Same VLAN", value: d.same_vlan ? "Yes" : "No" });
    if (d.inter_vlan_routing_enabled !== undefined) rows.push({ label: "Inter-VLAN routing", value: d.inter_vlan_routing_enabled ? "Enabled" : "Disabled" });
    if (d.guest_isolation_enabled !== undefined) rows.push({ label: "Guest isolation", value: d.guest_isolation_enabled ? "Enabled" : "Disabled" });
    if (d.compatible !== undefined) rows.push({ label: "Compatible", value: d.compatible ? "Yes" : "No" });
    add("Result code", "code");
  } else if (result.operation === "port") {
    if (d.port !== undefined) rows.push({ label: "TCP port", value: String(d.port) });
    add("Target IP", "target_ip");
    add("Result code", "code");
  }
  return rows;
}

function stepChecks(result: ResultLike): { check: string; status: string; detail: string }[] {
  if (isPingSim(result)) return result.checks ?? [];
  const checks = (result.details as { checks?: { check: string; status: string; detail: string }[] }).checks;
  return Array.isArray(checks) ? checks : [];
}

interface DiagnosticResultCardProps {
  result: ResultLike;
  heading?: string;
}

export function DiagnosticResultCard({ result, heading }: DiagnosticResultCardProps) {
  const rows = detailRows(result);
  const steps = stepChecks(result);
  const operationLabel = isPingSim(result) ? "Ping" : OPERATION_LABELS[result.operation] ?? result.operation;
  const Icon: LucideIcon = result.passed ? CheckCircle2 : XCircle;

  return (
    <div
      className={`card overflow-hidden ${result.passed ? "border-emerald-200 dark:border-emerald-800" : "border-rose-200 dark:border-rose-800"}`}
      data-testid="diagnostic-result"
      role="status"
    >
      <div className={`px-4 py-3.5 sm:px-5 ${result.passed ? "bg-emerald-50/70 dark:bg-emerald-950/30" : "bg-rose-50/70 dark:bg-rose-950/30"}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${result.passed ? "text-emerald-600" : "text-rose-600"}`} aria-hidden="true" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {heading ?? `Simulated ${operationLabel}`} · {formatDateTime(result.timestamp)}
              </p>
              <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">{result.title}</h3>
            </div>
          </div>
          <PassFailBadge passed={result.passed} />
        </div>
      </div>

      <div className="space-y-3.5 px-4 py-4 sm:px-5">
        <div>
          <p className="label">What was checked</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{result.what_checked}</p>
        </div>
        <div>
          <p className="label">Result — why it {result.passed ? "succeeded" : "failed"}</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-200">{result.why}</p>
        </div>

        {result.likely_cause && !result.passed && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-3 dark:border-amber-800 dark:bg-amber-950/30">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-900 dark:text-amber-200">
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" /> Likely cause
            </p>
            <p className="mt-1 text-sm leading-relaxed text-amber-900/90 dark:text-amber-100/90">{result.likely_cause}</p>
          </div>
        )}

        {rows.length > 0 && (
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((row) => (
              <div key={row.label} className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/40">
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{row.label}</dt>
                <dd className="mt-0.5 break-words font-mono text-xs font-medium text-slate-900 dark:text-slate-100">{row.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {steps.length > 0 && (
          <div>
            <p className="label flex items-center gap-1.5">
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" /> Simulation path
            </p>
            <ol className="mt-1.5 space-y-1.5">
              {steps.map((step, index) => (
                <li key={`${index}-${step.check}`} className="flex items-start gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                  <span
                    className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white ${
                      step.status === "PASS" ? "bg-emerald-500" : "bg-rose-500"
                    }`}
                    aria-hidden="true"
                  >
                    {step.status === "PASS" ? "✓" : "✕"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-800 dark:text-slate-100">
                      {step.check} <span className="font-normal text-slate-400">· {step.status}</span>
                    </span>
                    <span className="mt-0.5 block leading-relaxed text-slate-600 dark:text-slate-400">{step.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div>
          <p className="label flex items-center gap-1.5">
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" /> Recommended troubleshooting steps
          </p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {result.recommendations.map((rec, index) => (
              <li key={`${index}-${rec}`}>{rec}</li>
            ))}
          </ol>
        </div>

        <p className="flex items-start gap-1.5 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            This is a simulated result from software logic. It is not a real ping, DNS query, port scan or network
            connection, and no packet leaves this computer.
          </span>
        </p>
      </div>
    </div>
  );
}
