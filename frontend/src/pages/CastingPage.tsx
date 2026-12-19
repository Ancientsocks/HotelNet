import { useState } from "react";
import {
  ArrowRight,
  Cast,
  CheckCircle2,
  Info,
  Lightbulb,
  Play,
  ShieldAlert,
  Tv,
  Wifi,
  XCircle,
} from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { ApiRequestError, runCasting } from "../lib/api";
import { errorMessage, VLAN_BADGE } from "../lib/format";
import type { CastingResult } from "../lib/types";
import { CastingResultView } from "../components/CastingResultView";
import { Alert, EmptyState, FieldHint, LoadingBlock, PageIntro, Pill, Spinner, StatusBadge } from "../components/ui";
import type { PageId } from "../components/Layout";

const CHECKLIST_REFERENCE = [
  "Phone connected to Wi-Fi with usable simulated signal",
  "Smart TV is powered on",
  "Smart TV is connected to the network (Access Switch path)",
  "Phone has a valid IP address, mask, gateway, DNS and unique address",
  "Smart TV has a valid IP address, mask, gateway, DNS and unique address",
  "Devices are in compatible network segments (same VLAN or inter-VLAN routing)",
  "Guest isolation permits cast traffic",
  "Simulated discovery service finds the TV (DNS directory + mDNS + cross-VLAN rule)",
  "Communication rules and simulated firewall allow the cast control connection (TCP 8009)",
];

export function CastingPage({ onNavigate }: { onNavigate?: (page: PageId) => void }) {
  const { devices, loading, refresh } = useNetwork();
  const [phoneId, setPhoneId] = useState("phone-101");
  const [tvId, setTvId] = useState("tv-101");
  const [result, setResult] = useState<CastingResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phones = devices.filter((device) => device.type === "phone");
  const tvs = devices.filter((device) => device.type === "tv");
  const phone = devices.find((device) => device.id === phoneId);
  const tv = devices.find((device) => device.id === tvId);

  const handleRun = async () => {
    if (!phoneId || !tvId) {
      setError("Choose both a guest phone and a smart TV.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await runCasting(phoneId, tvId);
      setResult(res);
      await refresh();
    } catch (err) {
      if (err instanceof ApiRequestError) setError(err.message);
      else setError(errorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  if (loading && devices.length === 0) return <LoadingBlock />;

  return (
    <div className="space-y-5">
      <PageIntro
        title="Smart-TV casting diagnostics"
        description="Simulate a hotel guest trying to cast from a phone to a smart TV. HotelNet checks nine conditions in order, explains exactly why casting works or fails, and gives troubleshooting steps."
        actions={
          <>
            <Pill><ShieldAlert className="h-3 w-3 text-amber-500" aria-hidden="true" /> Simulated only</Pill>
            <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("scenarios")}>
              Casting scenarios <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {/* Test controls */}
        <section className="card" aria-label="Run casting diagnostic">
          <div className="card-header">
            <div>
              <h2 className="card-title">Guest casting test</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Pick the guest phone (source) and the room TV (destination), then run all nine simulated checks.
              </p>
            </div>
            <Cast className="h-5 w-5 text-brand-600" aria-hidden="true" />
          </div>
          <div className="space-y-4 p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cast-phone" className="label">Source: guest phone</label>
                <select
                  id="cast-phone"
                  className="input mt-1"
                  value={phoneId}
                  onChange={(event) => setPhoneId(event.target.value)}
                  disabled={running}
                >
                  {phones.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} {item.wifi_connected ? `· ${item.ssid ?? "Wi-Fi"}` : "· disconnected"}
                    </option>
                  ))}
                </select>
                {phone && (
                  <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{phone.name}</span>
                      <StatusBadge status={phone.connection_status} />
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-slate-400">
                      <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${VLAN_BADGE[phone.vlan_id ?? 20] ?? ""}`}>
                        VLAN {phone.vlan_id ?? "—"}
                      </span>
                      <span className="font-mono">{phone.ip_address ?? "No IP"}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Wifi className="h-3 w-3" aria-hidden="true" />
                        {phone.wifi_connected ? `${phone.ssid} via ${phone.ap_name}` : "Not connected"}
                      </span>
                      {phone.signal_strength !== null && (
                        <>
                          <span>·</span>
                          <span className={phone.signal_ok ? "" : "font-semibold text-amber-600 dark:text-amber-400"}>
                            {phone.signal_strength} dBm{phone.signal_ok ? "" : " (weak)"}
                          </span>
                        </>
                      )}
                    </p>
                    {phone.status_reason !== "Connected" && (
                      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{phone.status_reason}</p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="cast-tv" className="label">Destination: smart TV</label>
                <select
                  id="cast-tv"
                  className="input mt-1"
                  value={tvId}
                  onChange={(event) => setTvId(event.target.value)}
                  disabled={running}
                >
                  {tvs.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.room ? `Room ${item.room}` : item.id}
                    </option>
                  ))}
                </select>
                {tv && (
                  <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{tv.name}</span>
                      <StatusBadge status={tv.connection_status} />
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-slate-400">
                      <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${VLAN_BADGE[tv.vlan_id ?? 30] ?? ""}`}>
                        VLAN {tv.vlan_id ?? "—"}
                      </span>
                      <span className="font-mono">{tv.ip_address ?? "No IP"}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Tv className="h-3 w-3" aria-hidden="true" />
                        {tv.powered_on ? "Powered on" : "Powered off"} ·{" "}
                        {tv.network_connected ? "Ethernet linked" : "Link down"}
                      </span>
                      <span>·</span>
                      <span>{tv.discovery_enabled ? "Discovery on" : "Discovery off"}</span>
                    </p>
                    {tv.status_reason !== "Connected" && (
                      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{tv.status_reason}</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {error && <Alert tone="error" title="Casting diagnostic could not run">{error}</Alert>}

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-primary" onClick={handleRun} disabled={running || !phone || !tv}>
                {running ? <Spinner /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {running ? "Running simulated checks…" : "Run casting diagnostic"}
              </button>
              <FieldHint>
                Nothing is sent to a real TV or phone. The backend evaluates the simulated network state only.
              </FieldHint>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                What the simulator checks, in order
              </p>
              <ol className="mt-2 grid grid-cols-1 gap-x-5 gap-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:grid-cols-2">
                {CHECKLIST_REFERENCE.map((item, index) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {index + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* About */}
        <section className="card h-fit" aria-label="About casting simulation">
          <div className="card-header">
            <h2 className="card-title">About this simulation</h2>
            <Info className="h-4 w-4 text-brand-600" aria-hidden="true" />
          </div>
          <div className="space-y-3 p-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:p-5">
            <p>
              Casting has two separate parts: <span className="font-semibold text-slate-800 dark:text-slate-100">discovery</span>{" "}
              (the phone finds the TV) and{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-100">connection</span> (the phone opens a
              control session to the TV). A failure in either part stops casting.
            </p>
            <div className="rounded-lg border border-brand-200 bg-brand-50/70 p-3 text-xs dark:border-brand-800 dark:bg-brand-950/40">
              <p className="font-semibold text-brand-900 dark:text-brand-100">How HotelNet models discovery</p>
              <p className="mt-1 text-brand-900/80 dark:text-brand-100/80">
                The phone resolves the simulated cast directory <code className="font-mono">cast.hotelnet.local</code> via
                DNS, then asks a simplified mDNS discovery service. Discovery needs a Layer 3 path between VLAN 20 and
                VLAN 30, the approved cross-VLAN rule (mDNS reflector), the discovery service enabled, and the TV
                responder enabled. The cast control connection then uses simulated TCP port 8009.
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <p className="flex items-center gap-1.5 font-semibold">
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" /> Real casting platforms differ
              </p>
              <p className="mt-1">
                Real protocols such as Google Cast, Apple AirPlay, Miracast and DLNA use different discovery methods
                (mDNS, SSDP, DIAl, Bluetooth, Wi-Fi Direct) and different ports. Real mDNS uses multicast and does not
                depend on unicast DNS. Behaviour depends on the TV, the phone, the app and the casting platform. Use
                this checklist to learn the general layered approach, not as a vendor configuration guide.
              </p>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" /> PASS: the condition is satisfied.</li>
              <li className="flex items-center gap-2"><XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-hidden="true" /> FAIL: the check ran and the condition is not met.</li>
              <li className="flex items-center gap-2"><ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" /> BLOCKED: an earlier failure (or disabled rule) prevents this step from running.</li>
            </ul>
            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("scenarios")}>
                Try casting scenarios (10, 11, 12)
              </button>
              <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("controls")}>
                Open cast policy controls
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Result */}
      {result ? (
        <CastingResultView result={result} onRunAgain={handleRun} running={running} />
      ) : (
        <section className="card" aria-label="Casting result placeholder">
          <EmptyState
            icon={<Cast className="h-7 w-7" />}
            title="No casting diagnostic has been run yet"
            description="Select a phone and a TV above, then click Run casting diagnostic. The nine-step checklist and troubleshooting guidance will appear here. Try a healthy pair first (Guest Phone 101 to TV 101), then break something in Devices or Network Controls to see how the result changes."
          />
        </section>
      )}
    </div>
  );
}
