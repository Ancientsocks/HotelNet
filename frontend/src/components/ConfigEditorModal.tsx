import { useState } from "react";
import { AlertTriangle, RefreshCw, Save } from "lucide-react";
import type { Device, IpMode } from "../lib/types";
import { ApiRequestError, simulateDhcp, updateDevice } from "../lib/api";
import { errorMessage, formatDateTime, formatHours, VLAN_BADGE } from "../lib/format";
import { useToast } from "../state/ToastContext";
import { Alert, FieldHint, Modal, Spinner, StatusBadge, Toggle } from "./ui";

interface FormState {
  ip_mode: IpMode;
  ip_address: string;
  subnet_mask: string;
  default_gateway: string;
  dns_server: string;
  vlan_id: string;
  powered_on: boolean;
  network_connected: boolean;
  signal_strength: number;
  discovery_enabled: boolean;
}

function fromDevice(device: Device): FormState {
  return {
    ip_mode: device.ip_mode,
    ip_address: device.ip_address ?? "",
    subnet_mask: device.subnet_mask ?? "",
    default_gateway: device.default_gateway ?? "",
    dns_server: device.dns_server ?? "",
    vlan_id: device.vlan_id !== null ? String(device.vlan_id) : "",
    powered_on: device.powered_on,
    network_connected: device.network_connected,
    signal_strength: device.signal_strength ?? -60,
    discovery_enabled: device.discovery_enabled,
  };
}

interface ConfigEditorModalProps {
  device: Device | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function ConfigEditorModal({ device, onClose, onSaved }: ConfigEditorModalProps) {
  if (!device) return null;
  return <ConfigEditor key={device.id} device={device} onClose={onClose} onSaved={onSaved} />;
}

function ConfigEditor({
  device,
  onClose,
  onSaved,
}: {
  device: Device;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(() => fromDevice(device));
  const [saving, setSaving] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const isClient = device.type === "phone" || device.type === "tv";
  const canVlan = device.type === "tv";
  const canNetworkToggle = device.type !== "phone";
  const isRouter = device.type === "router";
  const busy = saving || renewing;
  const staticFlow = !isClient || form.ip_mode === "static";
  const ipFieldsDisabled = !staticFlow;
  const signalOk = form.signal_strength >= -75;

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setError(null);
    setSuccess(null);
  };

  const ipModeChanged = isClient && form.ip_mode !== device.ip_mode;
  const vlanChanged = canVlan && Number(form.vlan_id) !== device.vlan_id;

  const buildChanges = (): Record<string, string | number | boolean> => {
    const changes: Record<string, string | number | boolean> = {};
    if (form.powered_on !== device.powered_on) changes.powered_on = form.powered_on;
    if (canNetworkToggle && form.network_connected !== device.network_connected) {
      changes.network_connected = form.network_connected;
    }
    if (device.type === "phone" && form.signal_strength !== device.signal_strength) {
      changes.signal_strength = form.signal_strength;
    }
    if (device.type === "tv" && form.discovery_enabled !== device.discovery_enabled) {
      changes.discovery_enabled = form.discovery_enabled;
    }

    const ipKeys = ["ip_address", "subnet_mask", "default_gateway", "dns_server"] as const;
    const ipChanged = ipKeys.filter((key) => form[key] !== (device[key] ?? ""));

    if (isClient) {
      if (ipModeChanged) changes.ip_mode = form.ip_mode;
      if (canVlan && vlanChanged) changes.vlan_id = Number(form.vlan_id);
      if (form.ip_mode === "static") {
        // Sending all static fields when switching from DHCP makes the intent explicit.
        const sendAll = device.ip_mode === "dhcp" || ipChanged.length > 0;
        if (sendAll) {
          for (const key of ipKeys) changes[key] = form[key].trim();
        }
      }
    } else {
      for (const key of ipKeys) {
        if (isRouter && key === "default_gateway") continue; // the router gateway equals its own IP
        if (form[key] !== (device[key] ?? "")) changes[key] = form[key].trim();
      }
    }
    return changes;
  };

  const validateLocally = (changes: Record<string, string | number | boolean>): boolean => {
    if (Object.keys(changes).length === 0) {
      setError("No changes have been made yet. Change a setting before saving.");
      return false;
    }
    if (staticFlow) {
      const errors: Record<string, string> = {};
      if (!form.ip_address.trim()) errors.ip_address = "IP address is required.";
      if (!form.subnet_mask.trim()) errors.subnet_mask = "Subnet mask is required.";
      if (!isRouter && !form.default_gateway.trim()) errors.default_gateway = "Default gateway is required.";
      if (!form.dns_server.trim()) errors.dns_server = "DNS server is required.";
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        setError("Fill in the required IPv4 fields before saving.");
        return false;
      }
    }
    return true;
  };

  const handleSave = async () => {
    setError(null);
    setErrorDetails([]);
    setFieldErrors({});
    setSuccess(null);
    const changes = buildChanges();
    if (!validateLocally(changes)) return;
    setSaving(true);
    try {
      const result = await updateDevice(device.id, changes);
      await onSaved();
      if (result.warnings.length > 0) {
        setWarnings(result.warnings);
        setSuccess(result.message);
        toast("Configuration saved with warnings. Review them before leaving.", "info");
      } else {
        setWarnings([]);
        toast(result.message, "success");
        onClose();
      }
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        setFieldErrors(err.fields);
        setErrorDetails(err.details);
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRenew = async () => {
    setError(null);
    setErrorDetails([]);
    setFieldErrors({});
    setSuccess(null);
    setRenewing(true);
    try {
      const result = await simulateDhcp(device.id);
      await onSaved();
      setForm((prev) => ({
        ...prev,
        ip_mode: "dhcp",
        ip_address: result.device.ip_address ?? "",
        subnet_mask: result.device.subnet_mask ?? "",
        default_gateway: result.device.default_gateway ?? "",
        dns_server: result.device.dns_server ?? "",
        vlan_id: result.device.vlan_id !== null ? String(result.device.vlan_id) : prev.vlan_id,
      }));
      setSuccess(result.message);
      setWarnings([]);
      toast(result.message, "success");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        setFieldErrors(err.fields);
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setRenewing(false);
    }
  };

  const fieldError = (key: string) =>
    fieldErrors[key] ? <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors[key]}</p> : null;

  const displayedGateway = isRouter && form.ip_mode === "static" ? form.ip_address : form.default_gateway;

  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title={`Configure ${device.name}`}
      subtitle={`${device.type_label} · ${device.id} · Simulated configuration only`}
      size="xl"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Close
          </button>
          {isClient && device.ip_mode === "dhcp" && form.ip_mode === "dhcp" && (
            <button type="button" className="btn-secondary" onClick={handleRenew} disabled={busy}>
              {renewing ? <Spinner /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              Renew DHCP lease
            </button>
          )}
          <button type="button" className="btn-primary" onClick={handleSave} disabled={busy}>
            {saving ? <Spinner /> : <Save className="h-4 w-4" aria-hidden="true" />}
            Save changes
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950/40">
          <span className="font-semibold text-slate-800 dark:text-slate-100">{device.name}</span>
          <StatusBadge status={device.connection_status} />
          <span className="text-xs text-slate-500 dark:text-slate-400">{device.status_reason}</span>
        </div>

        {error && (
          <Alert tone="error" title="Could not save configuration">
            <p>{error}</p>
            {errorDetails.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-xs">
                {errorDetails.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}
        {success && (
          <Alert tone={warnings.length > 0 ? "warning" : "success"} title={warnings.length > 0 ? "Saved with warnings" : "Saved"}>
            <p>{success}</p>
            {warnings.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}

        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {device.description} Changes are validated by the backend. Invalid addresses, masks, gateways, VLAN
          placements or duplicate IPs are rejected with a clear error. These settings apply only to the simulator.
        </p>

        {/* Addressing */}
        <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800" aria-label="Addressing">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">IPv4 addressing</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Every field below is validated together. A host needs a valid IP, mask, gateway and DNS server for its VLAN.
          </p>

          <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
            {isClient ? (
              <div>
                <label htmlFor="cfg-ip_mode" className="label">
                  Addressing mode
                </label>
                <select
                  id="cfg-ip_mode"
                  className="input mt-1"
                  value={form.ip_mode}
                  disabled={busy}
                  onChange={(event) => update("ip_mode", event.target.value as IpMode)}
                >
                  <option value="dhcp">DHCP — automatic lease</option>
                  <option value="static">Static — manual settings</option>
                </select>
                <FieldHint>
                  DHCP gets an address, mask, gateway and DNS from the server. Static lets you type them, and the
                  backend checks for duplicates and subnet errors.
                </FieldHint>
              </div>
            ) : (
              <div>
                <span className="label">Addressing mode</span>
                <p className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950/40">
                  Static (network infrastructure)
                </p>
                <FieldHint>Routers, switches, access points and servers use fixed management addresses.</FieldHint>
              </div>
            )}

            <div>
              <span className="label">VLAN / network segment</span>
              {canVlan ? (
                <>
                  <select
                    id="cfg-vlan_id"
                    aria-label="VLAN"
                    className="input mt-1"
                    value={form.vlan_id}
                    disabled={busy}
                    onChange={(event) => update("vlan_id", event.target.value)}
                  >
                    <option value="10">VLAN 10 · Management (10.10.10.0/24)</option>
                    <option value="20">VLAN 20 · Guest (10.10.20.0/24)</option>
                    <option value="30">VLAN 30 · TV (10.10.30.0/24)</option>
                  </select>
                  <FieldHint>
                    Moving a TV to another VLAN places it in that VLAN's subnet. In DHCP mode the simulator renews its
                    lease from the new VLAN pool; in static mode you must enter addresses for the new subnet.
                  </FieldHint>
                </>
              ) : device.type === "phone" ? (
                <>
                  <p className="mt-1">
                    <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-inset ${VLAN_BADGE[form.vlan_id ? Number(form.vlan_id) : 20] ?? ""}`}>
                      VLAN {form.vlan_id || "—"} · {device.vlan_name ?? "Guest"}
                    </span>
                  </p>
                  <FieldHint>
                    A phone's VLAN comes from the SSID it joins. Join HotelNet-Staff for VLAN 10 or HotelNet-Guest for
                    VLAN 20 on the Wi-Fi page.
                  </FieldHint>
                </>
              ) : (
                <>
                  <p className="mt-1">
                    <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-inset ${VLAN_BADGE[form.vlan_id ? Number(form.vlan_id) : 10] ?? ""}`}>
                      VLAN {form.vlan_id} · {device.vlan_name ?? "Management"}
                    </span>
                  </p>
                  <FieldHint>Infrastructure stays on Management VLAN 10 in this simulation so it remains reachable.</FieldHint>
                </>
              )}
            </div>

            <div>
              <label htmlFor="cfg-ip_address" className="label">
                IP address
              </label>
              <input
                id="cfg-ip_address"
                className="input mt-1 font-mono"
                value={form.ip_address}
                placeholder={ipFieldsDisabled ? "Assigned by DHCP" : "e.g. 10.10.20.50"}
                disabled={busy || ipFieldsDisabled}
                onChange={(event) => update("ip_address", event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              {fieldError("ip_address")}
              <FieldHint>Must be a valid, unique IPv4 address inside the device's VLAN subnet.</FieldHint>
            </div>

            <div>
              <label htmlFor="cfg-subnet_mask" className="label">
                Subnet mask
              </label>
              <input
                id="cfg-subnet_mask"
                className="input mt-1 font-mono"
                value={form.subnet_mask}
                placeholder={ipFieldsDisabled ? "Assigned by DHCP" : "255.255.255.0"}
                disabled={busy || ipFieldsDisabled}
                onChange={(event) => update("subnet_mask", event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              {fieldError("subnet_mask")}
              <FieldHint>Contiguous dotted-decimal mask. Each VLAN here uses 255.255.255.0 (/24).</FieldHint>
            </div>

            <div>
              <label htmlFor="cfg-default_gateway" className="label">
                Default gateway
              </label>
              <input
                id="cfg-default_gateway"
                className="input mt-1 font-mono"
                value={displayedGateway}
                placeholder={ipFieldsDisabled ? "Assigned by DHCP" : "e.g. 10.10.20.1"}
                disabled={busy || ipFieldsDisabled || isRouter}
                onChange={(event) => update("default_gateway", event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              {fieldError("default_gateway")}
              <FieldHint>
                {isRouter
                  ? "The router's LAN IP is the gateway for its VLAN, so this field matches the IP address."
                  : "Router address for leaving this VLAN: 10.10.10.1, 10.10.20.1 or 10.10.30.1. A valid but wrong gateway is accepted with a warning and fails diagnostics."}
              </FieldHint>
            </div>

            <div>
              <label htmlFor="cfg-dns_server" className="label">
                DNS server
              </label>
              <input
                id="cfg-dns_server"
                className="input mt-1 font-mono"
                value={form.dns_server}
                placeholder={ipFieldsDisabled ? "Assigned by DHCP" : "10.10.10.6"}
                disabled={busy || ipFieldsDisabled}
                onChange={(event) => update("dns_server", event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              {fieldError("dns_server")}
              <FieldHint>
                Resolves hotel names such as cast.hotelnet.local. Use 10.10.10.6 (the simulated DNS Service); the
                router uses the fake public DNS 203.0.113.53.
              </FieldHint>
            </div>
          </div>

          {ipFieldsDisabled && (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
              IP fields are read-only while this client uses DHCP. Choose <span className="font-semibold">Static</span> to
              edit them, or use <span className="font-semibold">Renew DHCP lease</span>.
            </p>
          )}
        </section>

        {/* State */}
        <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800" aria-label="Device state">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Simulated device state</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Toggles change the simulated state immediately. Changing an access point or switch also cascades to the
            devices behind it.
          </p>
          <div className="mt-3 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100" id="cfg-powered-label">
                  Powered on
                </p>
                <FieldHint>When off, the device is offline and cannot send, receive or respond in the simulation.</FieldHint>
              </div>
              <Toggle
                id="cfg-powered_on"
                checked={form.powered_on}
                onChange={(value) => update("powered_on", value)}
                label="Powered on"
                disabled={busy}
              />
            </div>

            {canNetworkToggle && (
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                    {device.type === "tv"
                      ? "Ethernet link connected"
                      : device.type === "access_point"
                        ? "Access point available (powered + uplink)"
                        : "Network link / uplink connected"}
                  </p>
                  <FieldHint>
                    {device.type === "tv"
                      ? "Simulates the TV's Ethernet cable to the Access Switch. Disconnecting makes the TV unreachable even though it is powered on."
                      : device.type === "access_point"
                        ? "Simulates AP availability. When off, associated phones lose Wi-Fi. When restored, phones that failed only because of this AP rejoin automatically."
                        : device.type === "switch" && device.id === "access-switch"
                          ? "Simulates the Access Switch uplink. When off, all wired TVs lose their network link."
                          : device.type === "switch" && device.id === "core-switch"
                            ? "Simulates the Core Switch. When off, the access switch, both APs and all their clients go offline."
                            : "Simulates the device's network cable/uplink."}
                  </FieldHint>
                </div>
                <Toggle
                  id="cfg-network_connected"
                  checked={form.network_connected}
                  onChange={(value) => update("network_connected", value)}
                  label="Network link connected"
                  disabled={busy}
                />
              </div>
            )}

            {device.type === "tv" && (
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Cast discovery responder</p>
                  <FieldHint>
                    When enabled, the TV advertises its cast service to the simulated discovery directory. When
                    disabled, the TV stays online and pingable but is not discovered.
                  </FieldHint>
                </div>
                <Toggle
                  id="cfg-discovery_enabled"
                  checked={form.discovery_enabled}
                  onChange={(value) => update("discovery_enabled", value)}
                  label="Cast discovery responder"
                  disabled={busy}
                />
              </div>
            )}

            {device.type === "phone" && (
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="cfg-signal" className="text-sm font-medium text-slate-800 dark:text-slate-100">
                    Simulated Wi-Fi signal strength
                  </label>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      signalOk
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    }`}
                  >
                    {form.signal_strength} dBm · {signalOk ? "usable" : "weak"}
                  </span>
                </div>
                <input
                  id="cfg-signal"
                  type="range"
                  min={-95}
                  max={-30}
                  step={1}
                  value={form.signal_strength}
                  disabled={busy}
                  onChange={(event) => update("signal_strength", Number(event.target.value))}
                  className="mt-2 w-full accent-brand-600"
                />
                <FieldHint>
                  Simulated value only, not a radio measurement. Casting needs -75 dBm or stronger; moving closer to an
                  access point raises the signal.
                </FieldHint>
              </div>
            )}

            {device.type === "phone" && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                To join or leave Wi-Fi, use the <span className="font-semibold">Wi-Fi</span> page. That controls the
                simulated SSID, access point, band and password.
              </p>
            )}
          </div>
        </section>

        {/* Lease */}
        {device.dhcp_lease && (
          <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800" aria-label="DHCP lease">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <AlertTriangle className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Current DHCP lease (simulated)
            </h3>
            <dl className="mt-2 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Leased address</dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-100">{device.dhcp_lease.ip_address}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">DHCP server</dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-100">{device.dhcp_lease.server_ip}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Lease length</dt>
                <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">{formatHours(device.dhcp_lease.lease_seconds)}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Expires</dt>
                <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">{formatDateTime(device.dhcp_lease.expires_at)}</dd>
              </div>
            </dl>
          </section>
        )}
      </div>
    </Modal>
  );
}
