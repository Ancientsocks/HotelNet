import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Cast,
  CheckCircle2,
  FlaskConical,
  Router,
  ShieldAlert,
  Stethoscope,
  Tv,
  Users,
  Wifi,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useNetwork } from "../state/NetworkContext";
import { CheckBadge, LoadingBlock, Pill } from "../components/ui";
import { formatDateTime } from "../lib/format";
import type { PageId } from "../components/Layout";

interface MetricCardProps {
  label: string;
  value: string | number;
  hint: string;
  icon: LucideIcon;
  tone?: "default" | "good" | "warn" | "bad" | "info";
}

const METRIC_TONES: Record<NonNullable<MetricCardProps["tone"]>, string> = {
  default: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  good: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300",
  warn: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300",
  bad: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300",
  info: "bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-300",
};

function MetricCard({ label, value, hint, icon: Icon, tone = "default" }: MetricCardProps) {
  return (
    <div className="card p-4" data-testid={`metric-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${METRIC_TONES[tone]}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs leading-snug text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  );
}

export function DashboardPage({ onNavigate }: { onNavigate?: (page: PageId) => void }) {
  const { summary, loading } = useNetwork();

  if (!summary) {
    return loading ? <LoadingBlock /> : null;
  }

  const t = summary.totals;
  const s = summary.settings;
  const activeStatuses = summary.status_breakdown.filter((item) => item.value > 0);
  const totalForPie = activeStatuses.reduce((sum, item) => sum + item.value, 0) || 1;
  const vlanLabels: Record<string, string> = {
    "10": "VLAN 10 · Management",
    "20": "VLAN 20 · Guest",
    "30": "VLAN 30 · TV",
  };
  const vlanColors: Record<string, string> = { "10": "bg-brand-500", "20": "bg-indigo-500", "30": "bg-violet-500" };

  return (
    <div className="space-y-5">
      {/* Simulation banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm dark:border-amber-800/70 dark:bg-amber-950/30">
        <p className="flex items-start gap-2 leading-relaxed text-amber-900 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">Safe simulated environment.</span> HotelNet models a 27-device hotel network
            in software. It does not touch your real network, ping real hosts, scan ports or measure radio signals.
          </span>
        </p>
        <Pill className="border border-amber-300/70 bg-white/70 text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
          Baseline: 1 router · 2 switches · 2 APs · 10 TVs · 10 phones · 2 services
        </Pill>
      </div>

      {/* Metrics */}
      <section aria-label="Network health metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <MetricCard
          label="Total devices"
          value={t.total_devices}
          hint="Managed hotel devices. The fake Internet node is not counted."
          icon={Router}
          tone="info"
        />
        <MetricCard
          label="Online devices"
          value={t.online_devices}
          hint={
            t.need_attention > 0
              ? `${t.need_attention} more need attention (degraded or IP conflict).`
              : "All devices have a working link and valid IP configuration."
          }
          icon={Activity}
          tone={t.online_devices === t.total_devices ? "good" : "warn"}
        />
        <MetricCard
          label="Offline devices"
          value={t.offline_devices}
          hint="Powered off, link down, or no working Wi-Fi connection."
          icon={AlertTriangle}
          tone={t.offline_devices > 0 ? "bad" : "good"}
        />
        <MetricCard
          label="Active access points"
          value={`${t.active_access_points} / ${t.total_access_points}`}
          hint="Simulated dual-band APs online and connected to the Core Switch."
          icon={Wifi}
          tone={t.active_access_points === t.total_access_points ? "good" : "bad"}
        />
        <MetricCard
          label="Connected TVs"
          value={`${t.connected_tvs} / ${t.total_tvs}`}
          hint="Smart TVs fully online with valid TV VLAN settings."
          icon={Tv}
          tone={t.connected_tvs === t.total_tvs ? "good" : "warn"}
        />
        <MetricCard
          label="Current simulated issues"
          value={t.current_issues}
          hint={
            t.current_issues === 0
              ? "No device or policy problems are active."
              : "Device faults and simulated policy problems. Open Scenarios to practise."
          }
          icon={Wrench}
          tone={t.current_issues === 0 ? "good" : "bad"}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Issues */}
        <section className="card xl:col-span-2" aria-label="Current simulated issues">
          <div className="card-header">
            <div>
              <h2 className="card-title">Current simulated issues</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Device problems plus network policies that can block casting.
              </p>
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("scenarios")}>
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              Practise a scenario
            </button>
          </div>
          {summary.issues.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">No active simulated issues</p>
              <p className="max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                All 27 devices are online, IP addresses are unique, VLAN routing and discovery rules are in their
                healthy baseline state, and guest isolation is off. Try a scenario or change a device to see how issues
                appear.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800" data-testid="issues-list">
              {summary.issues.map((issue) => {
                const critical = issue.severity === "critical";
                return (
                  <li key={issue.id} className="flex items-start gap-3 px-5 py-3.5">
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        critical
                          ? "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
                          : "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {critical ? <ShieldAlert className="h-4 w-4" aria-hidden="true" /> : <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{issue.title}</p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            critical
                              ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {issue.severity}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{issue.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Quick actions + simulation status */}
        <div className="space-y-5">
          <section className="card" aria-label="Quick actions">
            <div className="card-header">
              <h2 className="card-title">Quick actions</h2>
            </div>
            <div className="space-y-2 p-4">
              <button type="button" className="btn-primary w-full justify-between" onClick={() => onNavigate?.("casting")}>
                <span className="flex items-center gap-2"><Cast className="h-4 w-4" aria-hidden="true" /> Smart-TV casting test</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className="btn-secondary w-full justify-between" onClick={() => onNavigate?.("troubleshooting")}>
                <span className="flex items-center gap-2"><Stethoscope className="h-4 w-4" aria-hidden="true" /> Troubleshooting tool</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className="btn-secondary w-full justify-between" onClick={() => onNavigate?.("topology")}>
                <span className="flex items-center gap-2"><Activity className="h-4 w-4" aria-hidden="true" /> Inspect topology</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className="btn-secondary w-full justify-between" onClick={() => onNavigate?.("wifi")}>
                <span className="flex items-center gap-2"><Wifi className="h-4 w-4" aria-hidden="true" /> Wi-Fi clients &amp; APs</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>

          <section className="card" aria-label="Simulated service and policy status">
            <div className="card-header">
              <h2 className="card-title">Simulation status</h2>
              <Pill>Live model</Pill>
            </div>
            <dl className="divide-y divide-slate-100 px-4 text-sm dark:divide-slate-800">
              {[
                { label: "DHCP service", value: summary.services.dhcp.status === "running" ? "Running" : "Stopped", ok: summary.services.dhcp.status === "running" },
                { label: "DNS service", value: summary.services.dns.status === "running" ? "Running" : "Stopped", ok: summary.services.dns.status === "running" },
                { label: "Inter-VLAN routing", value: s.inter_vlan_routing ? "Enabled" : "Disabled", ok: s.inter_vlan_routing },
                { label: "Guest isolation", value: s.guest_isolation ? "Enabled" : "Disabled", ok: !s.guest_isolation },
                { label: "mDNS discovery", value: s.mdns_enabled ? "Enabled" : "Disabled", ok: s.mdns_enabled },
                { label: "Cross-VLAN casting rule", value: s.allow_cross_vlan_cast ? "Allowed" : "Blocked", ok: s.allow_cross_vlan_cast },
                { label: `Cast control port TCP ${summary.cast.control_port}`, value: s.cast_port_open ? "Open" : "Blocked", ok: s.cast_port_open },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-slate-600 dark:text-slate-300">{row.label}</dt>
                  <dd className={`inline-flex items-center gap-1.5 text-xs font-semibold ${row.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${row.ok ? "bg-emerald-500" : "bg-rose-500"}`} aria-hidden="true" />
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
              <button type="button" className="btn-ghost btn-sm w-full justify-between" onClick={() => onNavigate?.("controls")}>
                <span>Open Network Controls</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Health chart */}
        <section className="card" aria-label="Device health and VLAN distribution">
          <div className="card-header">
            <div>
              <h2 className="card-title">Device health &amp; VLAN distribution</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Status of all 27 managed devices and how they are segmented.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 items-center gap-4 p-4 sm:grid-cols-2">
            <div className="h-[190px] w-full" role="img" aria-label="Donut chart of device status">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activeStatuses}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {activeStatuses.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [`${value} device${value === 1 ? "" : "s"}`, name]}
                    contentStyle={{ borderRadius: 10, fontSize: 12, border: "1px solid #cbd5e1" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-4">
              <div>
                <p className="label">Device status</p>
                <ul className="mt-2 space-y-1.5">
                  {summary.status_breakdown.map((item) => (
                    <li key={item.name} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />
                        {item.name}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.value} <span className="text-xs font-normal text-slate-400">({Math.round((item.value / totalForPie) * 100)}%)</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="label">Devices per VLAN</p>
                <ul className="mt-2 space-y-2">
                  {Object.entries(summary.vlan_counts).map(([vlan, count]) => (
                    <li key={vlan}>
                      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                        <span>{vlanLabels[vlan] ?? `VLAN ${vlan}`}</span>
                        <span className="font-semibold">{count}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${vlanColors[vlan] ?? "bg-slate-400"}`}
                          style={{ width: `${Math.min(100, (count / Math.max(t.total_devices, 1)) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Recent activity */}
        <section className="card" aria-label="Recent simulated activity">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent simulated activity</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Newest diagnostic results, scenario steps and configuration changes.</p>
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("logs")}>
              View all logs
            </button>
          </div>
          {summary.recent_events.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
              <Users className="h-5 w-5 text-slate-400" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">No activity yet</p>
              <p className="max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Run a casting check or diagnostic test. Every simulated test is written to the Diagnostic Logs page.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.recent_events.map((event) => (
                <li key={event.id} className="flex items-start gap-3 px-5 py-3">
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${event.passed ? "bg-emerald-500" : "bg-rose-500"}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{event.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTime(event.timestamp)} · <span className="uppercase">{event.kind}</span>
                    </p>
                  </div>
                  <CheckBadge status={event.status} className="shrink-0" />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-center text-[11px] text-slate-500 dark:text-slate-500">
        Simulated status only. HotelNet does not report real network health. See the Learning Center for the networking
        concepts behind each metric.
      </p>
    </div>
  );
}
