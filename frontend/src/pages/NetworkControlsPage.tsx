import { useEffect, useState } from "react";
import {
  Cast,
  Clock,
  Cloud,
  Database,
  Globe,
  HardDrive,
  Info,
  ListChecks,
  Lock,
  Network,
  Radar,
  RotateCcw,
  Route,
  Save,
  Server,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { useToast } from "../state/ToastContext";
import { updateSettings } from "../lib/api";
import { errorMessage, formatHours, formatTime } from "../lib/format";
import type { Lease, NetworkSettingsValues, Segment } from "../lib/types";
import { Alert, EmptyState, FieldHint, LoadingBlock, PageIntro, Pill, Spinner, Toggle, VlanBadge } from "../components/ui";
import type { PageId } from "../components/Layout";

type BooleanSettingKey = Exclude<keyof NetworkSettingsValues, "lease_hours">;

const SETTING_GROUPS: { title: string; description: string; keys: BooleanSettingKey[] }[] = [
  {
    title: "Service availability",
    description: "Core network services that clients depend on. Turning one off shows how failures cascade.",
    keys: ["dhcp_enabled", "dns_enabled", "internet_online"],
  },
  {
    title: "Segmentation and casting policy",
    description: "Controls that decide whether guest phones and room TVs can find and talk to each other.",
    keys: ["inter_vlan_routing", "guest_isolation", "allow_cross_vlan_cast", "mdns_enabled", "cast_port_open"],
  },
];

const SETTING_ICONS: Record<string, LucideIcon> = {
  dhcp_enabled: Server,
  dns_enabled: Globe,
  internet_online: Cloud,
  inter_vlan_routing: Route,
  guest_isolation: Shield,
  allow_cross_vlan_cast: Cast,
  mdns_enabled: Radar,
  cast_port_open: Lock,
};

const SETTING_FALLBACK_LABELS: Record<string, string> = {
  dhcp_enabled: "DHCP service",
  dns_enabled: "DNS service",
  internet_online: "Simulated Internet link",
  inter_vlan_routing: "Inter-VLAN routing",
  guest_isolation: "Guest isolation",
  allow_cross_vlan_cast: "Allow cross-VLAN casting (mDNS reflector rule)",
  mdns_enabled: "Simulated mDNS discovery service",
  cast_port_open: "Allow cast control port (TCP 8009)",
};

function leaseSecondsLeft(lease: Lease): number | undefined {
  if (lease.seconds_remaining !== undefined) return lease.seconds_remaining;
  const expires = new Date(lease.expires_at).getTime();
  if (Number.isNaN(expires)) return undefined;
  return Math.max(0, Math.floor((expires - Date.now()) / 1000));
}

function CompactSegmentCard({ segment }: { segment: Segment }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <VlanBadge vlanId={segment.vlan_id} name={segment.name} />
        <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">{segment.cidr}</span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{segment.purpose}</p>
      <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
        <div>
          <dt className="font-semibold uppercase tracking-wide text-slate-400">Gateway</dt>
          <dd className="font-mono text-slate-700 dark:text-slate-200">{segment.gateway}</dd>
        </div>
        <div>
          <dt className="font-semibold uppercase tracking-wide text-slate-400">Subnet mask</dt>
          <dd className="font-mono text-slate-700 dark:text-slate-200">{segment.subnet_mask}</dd>
        </div>
        <div>
          <dt className="font-semibold uppercase tracking-wide text-slate-400">DHCP pool</dt>
          <dd className="font-mono text-slate-700 dark:text-slate-200">
            {segment.dhcp_pool_start} – {segment.dhcp_pool_end.split(".").pop()}
          </dd>
        </div>
        <div>
          <dt className="font-semibold uppercase tracking-wide text-slate-400">Devices placed</dt>
          <dd className="text-slate-700 dark:text-slate-200">
            {segment.device_count} {segment.device_count === 1 ? "device" : "devices"}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
        <span className="font-semibold text-slate-600 dark:text-slate-300">Examples:</span> {segment.example_devices}
      </p>
    </div>
  );
}

export function NetworkControlsPage({ onNavigate }: { onNavigate?: (page: PageId) => void }) {
  const { summary, segments, leases, refresh, resetSimulation } = useNetwork();
  const { toast } = useToast();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [leaseHoursInput, setLeaseHoursInput] = useState("24");
  const [leaseError, setLeaseError] = useState<string | null>(null);
  const [savingLease, setSavingLease] = useState(false);
  const [resetting, setResetting] = useState(false);

  const settings = summary?.settings;
  const currentLeaseHours = settings?.lease_hours ?? 24;

  useEffect(() => {
    setLeaseHoursInput(String(currentLeaseHours));
  }, [currentLeaseHours]);

  if (!summary || !settings || !segments) return <LoadingBlock />;

  const handleToggle = async (key: BooleanSettingKey, next: boolean) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      const res = await updateSettings({ [key]: next });
      await refresh();
      toast(res.message, "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveLeaseHours = async () => {
    setLeaseError(null);
    const value = Number(leaseHoursInput);
    if (!Number.isInteger(value) || value < 1 || value > 168) {
      setLeaseError("Lease time must be a whole number from 1 to 168 hours.");
      return;
    }
    if (value === currentLeaseHours) return;
    setSavingLease(true);
    try {
      const res = await updateSettings({ lease_hours: value });
      await refresh();
      toast(res.message, "success");
    } catch (err) {
      setLeaseError(errorMessage(err));
    } finally {
      setSavingLease(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetSimulation();
      toast("The simulated network was reset to the healthy baseline. Logs were cleared.", "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setResetting(false);
    }
  };

  const leaseHoursChanged = leaseHoursInput.trim() !== String(currentLeaseHours);
  const busy = busyKey !== null || savingLease || resetting;

  return (
    <div className="space-y-5">
      <PageIntro
        title="Network Controls & addressing plan"
        description="Change simulated services and security policies, review the IP addressing plan, DHCP leases and DNS records, and reset the simulation. Every change affects the software model only."
        actions={
          <>
            <Pill><ShieldAlert className="h-3 w-3 text-amber-500" aria-hidden="true" /> Simulated configuration only</Pill>
            <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("logs")}>
              View diagnostic logs
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        {/* Settings */}
        <section className="card" aria-label="Simulated services and policies">
          <div className="card-header">
            <div>
              <h2 className="card-title">Simulated services &amp; policies</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Each switch changes the simulation immediately. Read the explanation to see what it affects.
              </p>
            </div>
            <SlidersHorizontal className="h-5 w-5 text-brand-600" aria-hidden="true" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {SETTING_GROUPS.map((group) => (
              <div key={group.title} className="px-4 py-4 sm:px-5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{group.title}</h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{group.description}</p>
                <ul className="mt-3 space-y-2.5">
                  {group.keys.map((key) => {
                    const Icon = SETTING_ICONS[key] ?? Server;
                    const explanation = settings.explanations[key];
                    const label = explanation?.label ?? SETTING_FALLBACK_LABELS[key] ?? key;
                    const description = explanation?.description ?? "";
                    const checked = Boolean(settings[key]);
                    const isDefault = settings.defaults[key] === checked;
                    const isBusy = busyKey === key;
                    return (
                      <li key={key} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${checked ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}>
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</p>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${checked ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300" : "bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300"}`}>
                              {checked ? "On" : "Off"}
                            </span>
                            {isDefault && <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Default</span>}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{description}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 pt-0.5">
                          {isBusy && <Spinner className="h-3.5 w-3.5 text-brand-600" />}
                          <Toggle
                            id={`setting-toggle-${key}`}
                            checked={checked}
                            onChange={(next) => void handleToggle(key, next)}
                            label={`${label}: ${checked ? "on" : "off"}`}
                            disabled={busy}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            {/* Lease time */}
            <div className="px-4 py-4 sm:px-5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">DHCP lease duration</h3>
              <div className="mt-3 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/60 sm:flex-row sm:items-start">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {settings.explanations.lease_hours?.label ?? "DHCP lease time (hours)"}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {settings.explanations.lease_hours?.description ??
                      "How long a DHCP lease lasts before the client should renew it."}{" "}
                    New leases use the new value; existing leases keep their current expiry until they renew.
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-end gap-2">
                    <div>
                      <label htmlFor="lease-hours-input" className="label">Lease time (hours, 1–168)</label>
                      <input
                        id="lease-hours-input"
                        type="number"
                        min={1}
                        max={168}
                        step={1}
                        className="input mt-1 w-32 font-mono"
                        value={leaseHoursInput}
                        onChange={(event) => {
                          setLeaseHoursInput(event.target.value);
                          setLeaseError(null);
                        }}
                        disabled={busy}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={() => void handleSaveLeaseHours()}
                      disabled={busy || !leaseHoursChanged}
                    >
                      {savingLease ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
                      Save lease time
                    </button>
                    {leaseHoursChanged && !leaseError && (
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => {
                          setLeaseHoursInput(String(currentLeaseHours));
                          setLeaseError(null);
                        }}
                        disabled={busy}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  {leaseError && <Alert tone="error" className="mt-2">{leaseError}</Alert>}
                  <FieldHint>Default: {settings.defaults.lease_hours} hours. Current value: {currentLeaseHours} hours.</FieldHint>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-950/40 sm:px-5">
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Reset restores all devices, settings and leases to baseline, exits any active scenario and clears diagnostic logs.
            </p>
            <button type="button" className="btn-secondary btn-sm" onClick={() => void handleReset()} disabled={busy} data-testid="reset-simulation-button">
              {resetting ? <Spinner className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              Reset simulation to baseline
            </button>
          </div>
        </section>

        {/* Addressing plan */}
        <div className="min-w-0 space-y-5">
          <section className="card" aria-label="IP addressing plan">
            <div className="card-header">
              <div>
                <h2 className="card-title">IP addressing plan</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  RFC 1918 private ranges for the hotel and RFC 5737 documentation range for the simulated Internet.
                </p>
              </div>
              <Network className="h-5 w-5 text-brand-600" aria-hidden="true" />
            </div>
            <div className="space-y-3 p-4">
              {segments.segments.map((segment) => (
                <CompactSegmentCard key={segment.vlan_id} segment={segment} />
              ))}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950/40">
                <p className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <Cloud className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" /> Simulated WAN (Internet edge)
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-400">
                  {segments.wan.name} · <span className="font-mono">{segments.wan.cidr}</span> · router WAN address{" "}
                  <span className="font-mono">{segments.wan.router_wan_ip}</span>
                </p>
                <p className="mt-1 text-slate-500 dark:text-slate-400">{segments.wan.explanation}</p>
              </div>
              {segments.address_plan_notes.length > 0 && (
                <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {segments.address_plan_notes.map((note) => (
                    <li key={note} className="flex items-start gap-1.5">
                      <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="card" aria-label="Simulated DNS records">
            <div className="card-header">
              <div>
                <h2 className="card-title">Simulated DNS zone</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Names served by the simulated DNS service at 10.10.10.6.</p>
              </div>
              <Globe className="h-4 w-4 text-brand-600" aria-hidden="true" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-semibold">Hostname</th>
                    <th scope="col" className="px-4 py-2 font-semibold">IPv4 address</th>
                    <th scope="col" className="px-4 py-2 font-semibold">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {segments.dns_records.map((record) => (
                    <tr key={record.hostname}>
                      <td className="px-4 py-2 font-mono text-slate-700 dark:text-slate-200">{record.hostname}</td>
                      <td className="px-4 py-2 font-mono text-slate-600 dark:text-slate-300">{record.ip_address}</td>
                      <td className="px-4 py-2 text-slate-500 dark:text-slate-400">{record.type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-slate-100 px-4 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {segments.cast_directory.hostname} resolves to {segments.cast_directory.ip_address} (simulated cast directory).{" "}
              {segments.cast_directory.note}
            </p>
          </section>
        </div>
      </div>

      {/* Leases */}
      <section className="card" aria-label="DHCP lease table">
        <div className="card-header">
          <div>
            <h2 className="card-title">DHCP leases</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Simulated address allocations from the VLAN pools. {leases.length} active {leases.length === 1 ? "lease" : "leases"}.
            </p>
          </div>
          <HardDrive className="h-5 w-5 text-brand-600" aria-hidden="true" />
        </div>
        {leases.length === 0 ? (
          <EmptyState
            icon={<Database className="h-6 w-6" />}
            title="No DHCP leases"
            description="The DHCP service is disabled or no clients hold leases. Existing clients keep their settings until they need a new lease."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs" data-testid="lease-table">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-semibold">IP address</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Device / hostname</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">MAC address</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">VLAN</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Lease time</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Time remaining</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Expires (simulated clock)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {leases.map((lease) => (
                  <tr key={`${lease.ip_address}-${lease.mac_address}`}>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-100">{lease.ip_address}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-700 dark:text-slate-200">
                      {lease.device_name ?? lease.hostname}
                      {lease.device_id && <span className="ml-1.5 font-mono text-[10px] text-slate-400">{lease.device_id}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">{lease.mac_address}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {lease.vlan_id !== undefined ? <VlanBadge vlanId={lease.vlan_id} /> : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 dark:text-slate-300">{Math.round(lease.lease_seconds / 3600)} h</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 dark:text-slate-300">{formatHours(leaseSecondsLeft(lease))}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-500 dark:text-slate-400">{formatTime(lease.expires_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5"><ListChecks className="h-3.5 w-3.5" aria-hidden="true" /> Lease server: 10.10.10.5 (simulated DHCP service)</span>
          <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> Lease duration: {currentLeaseHours} hours</span>
          <span>Static addresses are managed on the Devices page.</span>
        </div>
      </section>

      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
        <span>
          All settings, addresses and leases on this page belong to the simulated HotelNet model. No real router, switch,
          access point, DHCP server or DNS server is configured or contacted.
        </span>
      </p>
    </div>
  );
}
