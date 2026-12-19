import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Info,
  Lock,
  PlugZap,
  RefreshCw,
  Signal,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { useToast } from "../state/ToastContext";
import {
  ApiRequestError,
  connectWifi,
  disconnectWifi,
  getWifiNetworks,
} from "../lib/api";
import { errorMessage, formatDateTime } from "../lib/format";
import type { Device, WifiNetwork, WifiNetworksResponse } from "../lib/types";
import {
  Alert,
  EmptyState,
  FieldHint,
  LoadingBlock,
  PageIntro,
  Pill,
  Spinner,
  StatusBadge,
  VlanBadge,
} from "../components/ui";
import type { PageId } from "../components/Layout";

function signalTone(db: number | null, threshold: number): string {
  if (db === null) return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
  if (db >= -67) return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300";
  if (db >= threshold) return "bg-lime-50 text-lime-700 dark:bg-lime-950/60 dark:text-lime-300";
  return "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
}

export function WifiPage({ onNavigate }: { onNavigate?: (page: PageId) => void }) {
  const { devices, revision, refresh, loading } = useNetwork();
  const { toast } = useToast();
  const [networksData, setNetworksData] = useState<WifiNetworksResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPhoneId, setSelectedPhoneId] = useState("phone-101");
  const [ssid, setSsid] = useState("HotelNet-Guest");
  const [apId, setApId] = useState("ap-1");
  const [band, setBand] = useState<"2.4 GHz" | "5 GHz">("5 GHz");
  const [password, setPassword] = useState("");
  const [busyAction, setBusyAction] = useState<"connect" | "disconnect" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionErrorDetails, setActionErrorDetails] = useState<string[]>([]);
  const [formTouched, setFormTouched] = useState(false);

  const phones = useMemo(() => devices.filter((device) => device.type === "phone"), [devices]);
  const selectedPhone: Device | undefined = devices.find((device) => device.id === selectedPhoneId);

  useEffect(() => {
    let cancelled = false;
    getWifiNetworks()
      .then((data) => {
        if (!cancelled) {
          setNetworksData(data);
          setLoadError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  const networks: WifiNetwork[] = networksData?.networks ?? [];
  const threshold = networksData?.weak_signal_threshold_dbm ?? -75;
  const currentSsid = networks.find((network) => network.ssid === ssid);
  const selectedAp = networksData?.networks
    .flatMap((network) => network.access_points)
    .find((ap) => ap.ap_id === apId);
  const selectedPhoneNetwork = networks.find((network) => network.ssid === selectedPhone?.ssid);
  const selectedPhoneAp = selectedPhoneNetwork?.access_points.find((ap) => ap.ap_id === selectedPhone?.ap_id);

  // When the chosen phone changes, load its current Wi-Fi settings into the form.
  useEffect(() => {
    if (!selectedPhone) return;
    const phone = selectedPhone;
    setFormTouched(false);
    setSsid(phone.ssid ?? "HotelNet-Guest");
    setApId(phone.ap_id ?? "ap-1");
    setBand(phone.band === "2.4 GHz" ? "2.4 GHz" : "5 GHz");
    const network = networks.find((item) => item.ssid === (phone.ssid ?? "HotelNet-Guest"));
    setPassword(network?.password ?? "");
    setActionError(null);
    setActionErrorDetails([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPhoneId]);

  // Keep the password in sync with the chosen SSID until the user edits the field.
  useEffect(() => {
    if (!formTouched && currentSsid) setPassword(currentSsid.password);
  }, [ssid, currentSsid, formTouched]);

  const handleSsidChange = (value: string) => {
    setSsid(value);
    setFormTouched(false);
    setActionError(null);
    const network = networks.find((item) => item.ssid === value);
    if (network) setPassword(network.password);
  };

  const handleConnect = async () => {
    if (!selectedPhone) return;
    setBusyAction("connect");
    setActionError(null);
    setActionErrorDetails([]);
    try {
      const result = await connectWifi(selectedPhone.id, {
        ssid,
        password,
        ap_id: apId || undefined,
        band,
      });
      await refresh();
      if (result.warning) {
        toast(result.message, "info");
      } else {
        toast(result.message, "success");
      }
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setActionError(err.message);
        setActionErrorDetails(err.details);
        toast(err.message, "error");
      } else {
        setActionError(errorMessage(err));
      }
      await refresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async () => {
    if (!selectedPhone) return;
    setBusyAction("disconnect");
    setActionError(null);
    setActionErrorDetails([]);
    try {
      const result = await disconnectWifi(selectedPhone.id);
      await refresh();
      toast(result.message, "success");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setActionError(err.message);
        setActionErrorDetails(err.details);
      } else {
        setActionError(errorMessage(err));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const busy = busyAction !== null;

  if (loading && !networksData) return <LoadingBlock />;

  return (
    <div className="space-y-5">
      <PageIntro
        title="Wi-Fi simulation"
        description="Two simulated SSIDs are broadcast by two dual-band access points. Join or leave a network with a guest phone, watch which VLAN and DHCP pool it receives, and inspect the connected clients per band."
        actions={
          <>
            <Pill><Signal className="h-3 w-3" aria-hidden="true" /> Signal values simulated</Pill>
            <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("casting")}>
              Go to casting test <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        }
      />

      {loadError && <Alert tone="error" title="Could not load Wi-Fi data">{loadError}</Alert>}

      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
        <span className="font-semibold">No radio hardware is used.</span> SSIDs, access points, bands and channels are a
        software model. Signal strength is a simulated client-side number in dBm, not a measurement of real Wi-Fi. Each
        VLAN uses 2.4 GHz channel 6 and 5 GHz channel 36 in this simulated channel plan.
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* Client control */}
        <section className="card h-fit" aria-label="Guest Wi-Fi client control">
          <div className="card-header">
            <div>
              <h2 className="card-title">Guest client control</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Connect or disconnect a simulated phone.</p>
            </div>
            <Wifi className="h-4 w-4 text-brand-600" aria-hidden="true" />
          </div>
          <div className="space-y-4 p-4">
            <div>
              <label htmlFor="wifi-phone" className="label">Guest phone</label>
              <select
                id="wifi-phone"
                className="input mt-1"
                value={selectedPhoneId}
                onChange={(event) => setSelectedPhoneId(event.target.value)}
                disabled={busy}
              >
                {phones.map((phone) => (
                  <option key={phone.id} value={phone.id}>
                    {phone.name} — {phone.connection_status === "online" ? "online" : phone.connection_status}
                  </option>
                ))}
              </select>
            </div>

            {selectedPhone && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40" data-testid="selected-phone-summary">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{selectedPhone.name}</p>
                  <StatusBadge status={selectedPhone.connection_status} />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{selectedPhone.status_reason}</p>

                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Wi-Fi state</dt>
                    <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                      {selectedPhone.wifi_connected ? <Wifi className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" /> : <WifiOff className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />}
                      {selectedPhone.wifi_connected ? "Associated" : "Disconnected"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">SSID / AP</dt>
                    <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                      {selectedPhone.ssid ?? "—"} · {selectedPhone.ap_name ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Band</dt>
                    <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">{selectedPhone.band ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Signal (simulated)</dt>
                    <dd className="mt-0.5">
                      {selectedPhone.signal_strength !== null ? (
                        <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${signalTone(selectedPhone.signal_strength, threshold)}`}>
                          {selectedPhone.signal_strength} dBm{selectedPhone.signal_ok ? "" : " · weak"}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">IP address</dt>
                    <dd className="mt-0.5 font-mono font-medium text-slate-800 dark:text-slate-100">{selectedPhone.ip_address ?? "None"}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">VLAN</dt>
                    <dd className="mt-0.5"><VlanBadge vlanId={selectedPhone.vlan_id} name={selectedPhone.vlan_name} /></dd>
                  </div>
                </dl>

                {selectedPhoneAp && selectedPhone.wifi_connected && (
                  <div className="mt-3 border-t border-slate-200 pt-2.5 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Connected to <span className="font-semibold text-slate-700 dark:text-slate-300">{selectedPhoneAp.ap_name}</span>{" "}
                    ({selectedPhoneAp.bands.find((entry) => entry.band === selectedPhone.band)?.connected_count ?? 0} clients on{" "}
                    {selectedPhone.band}). Access point status: {selectedPhoneAp.ap_status}.
                  </div>
                )}
                {selectedPhone.dhcp_lease && (
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    DHCP lease {selectedPhone.dhcp_lease.ip_address} from {selectedPhone.dhcp_lease.server_ip} · expires{" "}
                    {formatDateTime(selectedPhone.dhcp_lease.expires_at)}
                  </p>
                )}
              </div>
            )}

            {actionError && (
              <Alert tone="error" title="Wi-Fi request failed">
                <p>{actionError}</p>
                {actionErrorDetails.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-xs">
                    {actionErrorDetails.map((detail) => (
                      <li key={detail}>{detail}</li>
                    ))}
                  </ul>
                )}
              </Alert>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="wifi-ssid" className="label">SSID</label>
                <select
                  id="wifi-ssid"
                  className="input mt-1"
                  value={ssid}
                  disabled={busy}
                  onChange={(event) => handleSsidChange(event.target.value)}
                >
                  {networks.map((network) => (
                    <option key={network.ssid} value={network.ssid}>
                      {network.ssid}
                    </option>
                  ))}
                </select>
                <FieldHint>
                  {currentSsid ? `${currentSsid.security}. Maps to VLAN ${currentSsid.vlan_id} (${currentSsid.vlan_name}).` : "Choose an SSID."}
                </FieldHint>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="wifi-ap" className="label">Access point</label>
                <select
                  id="wifi-ap"
                  className="input mt-1"
                  value={apId}
                  disabled={busy}
                  onChange={(event) => setApId(event.target.value)}
                >
                  {networksData?.networks[0]?.access_points.map((ap) => (
                    <option key={ap.ap_id} value={ap.ap_id}>
                      {ap.ap_name} {ap.ap_status === "online" ? "(online)" : `(${ap.ap_status})`}
                    </option>
                  ))}
                </select>
                <FieldHint>
                  {selectedAp && selectedAp.ap_status !== "online"
                    ? `${selectedAp.ap_name} is ${selectedAp.ap_status}. Joining it will fail with AP unavailable.`
                    : "Choosing a different AP changes the simulated signal default for that phone."}
                </FieldHint>
              </div>
              <div>
                <label htmlFor="wifi-band" className="label">Band</label>
                <select
                  id="wifi-band"
                  className="input mt-1"
                  value={band}
                  disabled={busy}
                  onChange={(event) => setBand(event.target.value as "2.4 GHz" | "5 GHz")}
                >
                  <option value="5 GHz">5 GHz · channel 36</option>
                  <option value="2.4 GHz">2.4 GHz · channel 6</option>
                </select>
              </div>
              <div>
                <label htmlFor="wifi-password" className="label">Password</label>
                <input
                  id="wifi-password"
                  className="input mt-1 font-mono"
                  value={password}
                  disabled={busy}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setFormTouched(true);
                  }}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            </div>
            <p className="flex items-start gap-1.5 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Training credentials are shown on purpose. HotelNet-Guest: <code className="font-mono">sunrise2026</code>{" "}
                · HotelNet-Staff: <code className="font-mono">staff-2026</code>. Type a wrong password to simulate an
                authentication failure.
              </span>
            </p>

            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary flex-1" onClick={handleConnect} disabled={busy || !selectedPhone}>
                {busyAction === "connect" ? <Spinner /> : <PlugZap className="h-4 w-4" aria-hidden="true" />}
                Join network
              </button>
              <button
                type="button"
                className="btn-secondary flex-1"
                onClick={handleDisconnect}
                disabled={busy || !selectedPhone || !selectedPhone.wifi_connected}
              >
                {busyAction === "disconnect" ? <Spinner /> : <WifiOff className="h-4 w-4" aria-hidden="true" />}
                Disconnect
              </button>
            </div>
            <FieldHint>
              Stage: join the SSID on an AP and band. The controller authenticates the simulated password, associates the
              client, switches VLAN if the SSID maps to a different one, and requests a DHCP lease.
            </FieldHint>
          </div>
        </section>

        {/* Network catalogue */}
        <div className="min-w-0 space-y-5">
          {!networksData ? (
            <LoadingBlock label="Loading simulated SSIDs…" />
          ) : (
            networks.map((network) => (
              <section key={network.ssid} className="card" aria-label={`SSID ${network.ssid}`} data-testid={`wifi-network-${network.ssid}`}>
                <div className="card-header">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">{network.ssid}</h2>
                      <VlanBadge vlanId={network.vlan_id} name={network.vlan_name} />
                      <Pill>{network.connected_device_count} connected</Pill>
                    </div>
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">{network.description}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-semibold text-slate-700 dark:text-slate-200">{network.security}</p>
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                      Simulated password: <code className="font-mono text-slate-700 dark:text-slate-300">{network.password}</code>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
                  {network.access_points.map((ap) => (
                    <div key={ap.ap_id} className="rounded-xl border border-slate-200 dark:border-slate-800" data-testid={`wifi-ap-${network.ssid}-${ap.ap_id}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 px-3.5 py-3 dark:border-slate-800">
                        <div>
                          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                            <Wifi className="h-4 w-4 text-brand-600" aria-hidden="true" />
                            {ap.ap_name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Management IP {ap.ap_ip ?? "—"} · 2.4 GHz + 5 GHz
                          </p>
                        </div>
                        <StatusBadge status={ap.ap_status} />
                      </div>
                      {ap.ap_status !== "online" && (
                        <p className="flex items-start gap-1.5 border-b border-slate-200 bg-rose-50/70 px-3.5 py-2 text-[11px] leading-relaxed text-rose-800 dark:border-slate-800 dark:bg-rose-950/30 dark:text-rose-200">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {ap.ap_status_reason}
                        </p>
                      )}
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {ap.bands.map((bandInfo) => (
                          <div key={bandInfo.band} className="px-3.5 py-3" data-testid={`wifi-band-${network.ssid}-${ap.ap_id}-${bandInfo.band}`}>
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                                {bandInfo.band} <span className="font-normal normal-case text-slate-400">· channel {bandInfo.channel} (simulated)</span>
                              </p>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {bandInfo.connected_count} client{bandInfo.connected_count === 1 ? "" : "s"}
                              </span>
                            </div>
                            {bandInfo.connected_devices.length === 0 ? (
                              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">No connected clients on this band.</p>
                            ) : (
                              <ul className="mt-2 space-y-1.5">
                                {bandInfo.connected_devices.map((client) => (
                                  <li key={client.id} className="flex items-center justify-between gap-2 text-xs">
                                    <span className="flex min-w-0 items-center gap-2">
                                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${client.connection_status === "online" ? "bg-emerald-500" : "bg-amber-500"}`} aria-hidden="true" />
                                      <button
                                        type="button"
                                        className="truncate font-medium text-slate-700 hover:text-brand-700 dark:text-slate-200 dark:hover:text-brand-300"
                                        onClick={() => setSelectedPhoneId(client.id)}
                                        title={`Select ${client.name} in the client control`}
                                      >
                                        {client.name}
                                      </button>
                                      <span className="hidden font-mono text-[10px] text-slate-400 sm:inline">{client.ip_address ?? "no IP"}</span>
                                    </span>
                                    <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${signalTone(client.signal_strength, threshold)}`}>
                                      {client.signal_strength ?? "—"} dBm{client.signal_ok ? "" : " · weak"}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}

          {networksData && networksData.networks[0] && networksData.networks[0].connected_device_count === 0 && (
            <EmptyState
              icon={<WifiOff className="h-6 w-6" />}
              title="No clients are connected to HotelNet-Guest"
              description="Use the client control to join a phone, or restore the healthy baseline with Reset simulation."
            />
          )}

          <section className="card p-4" aria-label="Wi-Fi troubleshooting notes">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Info className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Wi-Fi failure modes to try
            </h3>
            <ul className="mt-2 grid grid-cols-1 gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400 md:grid-cols-2">
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">Incorrect password:</span> edit the password field and join. AP1/AP2 rejects the phone; it stays disconnected.</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">Weak signal:</span> select a phone with amber dBm, or lower its simulated signal in Devices. Rejoining the same AP keeps the weak value; another AP gets a new default.</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">Access point unavailable:</span> turn AP2 off in Devices, then try to join through AP2 or pick another AP.</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">Device disconnected:</span> click Disconnect. Stored IP settings remain, but the phone is offline until it rejoins.</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">Guest network isolation:</span> enable Guest isolation in Network Controls. Wi-Fi and Internet still work, but casting to TVs is blocked.</li>
              <li><span className="font-semibold text-slate-800 dark:text-slate-200">Staff SSID:</span> join HotelNet-Staff to move the phone to VLAN 10 and the Management DHCP pool.</li>
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("scenarios")}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Open guided scenarios
              </button>
              <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate?.("controls")}>
                Open Network Controls
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
