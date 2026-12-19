import {
  ArrowLeft,
  Cable,
  Globe2,
  Info,
  Lock,
  MapPin,
  Network,
  Radio,
  Router as RouterIcon,
  Server,
  Smartphone,
  Tv,
  Wifi,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Device, TopologyNode } from "../lib/types";
import { STATUS_DOT, STATUS_LABELS, formatDateTime, formatHours, VLAN_BADGE } from "../lib/format";
import { Spinner, StatusBadge } from "./ui";

const ICONS: Record<string, LucideIcon> = {
  internet: Globe2,
  router: RouterIcon,
  switch: Network,
  access_point: Wifi,
  server: Server,
  tv: Tv,
  phone: Smartphone,
};

function Row({ label, value, help, mono = true }: { label: string; value: React.ReactNode; help?: string; mono?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={`mt-0.5 break-words text-sm font-medium text-slate-900 dark:text-slate-100 ${mono ? "font-mono" : ""}`}>
        {value}
      </dd>
      {help && <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{help}</p>}
    </div>
  );
}

interface DeviceDetailPanelProps {
  node: TopologyNode | null;
  device: Device | null;
  loadingDevice?: boolean;
  onClose?: () => void;
}

export function DeviceDetailPanel({ node, device, loadingDevice = false, onClose }: DeviceDetailPanelProps) {
  if (!node) {
    return (
      <div className="card flex h-full min-h-[280px] flex-col items-center justify-center gap-2 px-5 py-10 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Info className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Select a device on the topology</p>
        <p className="max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Click any router, switch, access point, server, TV or phone to see its configuration, role and connection
          status.
        </p>
      </div>
    );
  }

  const Icon = ICONS[node.type] ?? Server;
  const isExternal = node.external;

  return (
    <aside className="card h-full" aria-label="Selected device details" data-testid="device-detail-panel">
      <div className="flex items-start gap-3 border-b border-slate-200 px-4 py-4 dark:border-slate-800">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {node.type_label}
          </p>
          <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">{node.name}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <StatusBadge status={node.connection_status} />
            {node.vlan_id !== null && node.vlan_id !== undefined && (
              <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${VLAN_BADGE[node.vlan_id] ?? ""}`}>
                VLAN {node.vlan_id}
                {node.vlan_name ? ` · ${node.vlan_name}` : ""}
              </span>
            )}
          </div>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="btn-ghost rounded-lg p-1.5" aria-label="Close device details">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="space-y-3 px-4 py-4">
        {node.connection_status !== "online" && (
          <div
            className={`rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
              node.connection_status === "degraded"
                ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
            }`}
          >
            <span className="font-semibold">Status: {STATUS_LABELS[node.connection_status]} — </span>
            {node.status_reason}
          </div>
        )}

        {isExternal ? (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              A fake outside network used to practise default routes and NAT. The Internet node is not a hotel device
              and is not counted in the device inventory.
            </p>
            <dl className="space-y-2">
              <Row label="Simulated host" value={node.ip_address ?? "203.0.113.1"} help="RFC 5737 documentation address. It is never routed on the real Internet." />
              <Row label="WAN subnet" value="203.0.113.0/24" help="Fake public network for the router's WAN interface." />
              <Row label="Status" value={<span className="inline-flex items-center gap-1.5 font-sans"><span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[node.connection_status]}`} />{STATUS_LABELS[node.connection_status]}</span>} mono={false} />
            </dl>
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
              {node.status_reason}. Simulated only: no real packet leaves this computer.
            </p>
          </div>
        ) : loadingDevice && !device ? (
          <div className="flex items-center gap-2 py-6 text-sm text-slate-500 dark:text-slate-400">
            <Spinner /> Loading device configuration…
          </div>
        ) : device ? (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{device.description}</p>
            {device.last_failure && device.connection_status !== "online" && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold">Last recorded problem:</span> {device.last_failure}
              </p>
            )}
            <dl className="grid grid-cols-1 gap-2">
              <Row
                label="IP address"
                value={device.ip_address ?? "Not assigned"}
                help="A unique IPv4 address inside the device's VLAN subnet. Phones and TVs normally get it from DHCP."
              />
              <Row
                label="Subnet mask"
                value={device.subnet_mask ?? "Not set"}
                help="Tells the device which addresses are local. All hotel VLANs use 255.255.255.0 (/24)."
              />
              <Row
                label="Default gateway"
                value={device.default_gateway ?? "Not set"}
                help="The router address used to reach other VLANs or the Internet (10.10.VLAN.1)."
              />
              <Row
                label="DNS server"
                value={device.dns_server ?? "Not set"}
                help="Resolves hotel names such as cast.hotelnet.local to IPv4 addresses."
              />
              <Row
                label="MAC address"
                value={device.mac_address}
                help="Layer 2 hardware address. ARP maps IP addresses to MAC addresses inside a VLAN."
              />
              <Row
                label="VLAN"
                value={device.vlan_id ? `VLAN ${device.vlan_id} · ${device.vlan_name}` : "None"}
                help="A separate Layer 2 broadcast domain. 10 = Management, 20 = Guest, 30 = TV."
              />
              <Row
                label="Addressing mode"
                value={device.ip_mode === "dhcp" ? "DHCP (automatic lease)" : "Static (manually set)"}
                help={
                  device.ip_mode === "dhcp"
                    ? "The device asks the DHCP server for an address, mask, gateway and DNS server."
                    : "A technician typed the address settings. Static addresses must be unique and valid for the VLAN."
                }
              />
              {device.type === "phone" && (
                <>
                  <Row
                    label="Wi-Fi connection"
                    value={device.wifi_connected ? `${device.ssid ?? "HotelNet"} · ${device.ap_name ?? "—"}` : "Disconnected"}
                    help={
                      device.wifi_connected
                        ? `Simulated signal ${device.signal_strength ?? "—"} dBm on ${device.band ?? "—"}. Reliable casting needs -75 dBm or stronger.`
                        : "Join or leave a simulated SSID from the Wi-Fi page."
                    }
                    mono={false}
                  />
                  <Row
                    label="Simulated signal"
                    value={
                      device.signal_strength !== null && device.signal_strength !== undefined
                        ? `${device.signal_strength} dBm (${device.signal_ok ? "usable" : "weak"})`
                        : "Not measured"
                    }
                    help="A simulated client-side value, not a radio measurement."
                  />
                </>
              )}
              {device.type === "tv" && (
                <Row
                  label="Cast discovery responder"
                  value={device.discovery_enabled ? "Enabled" : "Disabled"}
                  help="When disabled, the TV is online but does not advertise its cast service to the simulated discovery directory."
                  mono={false}
                />
              )}
              {device.wan_ip && (
                <Row
                  label="WAN IP (simulated)"
                  value={device.wan_ip}
                  help="Fake public address on 203.0.113.0/24. The router performs simulated NAT between this interface and the VLANs."
                />
              )}
              {device.dhcp_lease && (
                <Row
                  label="DHCP lease"
                  value={`${device.dhcp_lease.ip_address} · ${formatHours(device.dhcp_lease.lease_seconds)} lease`}
                  help={`Leased from ${device.dhcp_lease.server_ip} (simulated DHCP server). Expires ${formatDateTime(device.dhcp_lease.expires_at)}.`}
                />
              )}
              <Row
                label="Location"
                value={
                  <span className="inline-flex items-center gap-1.5 font-sans">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {device.location}
                  </span>
                }
                mono={false}
              />
            </dl>
            <div className="flex gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                This panel is read-only. Open <span className="font-semibold">Devices</span> to edit configuration, or{" "}
                <span className="font-semibold">Network Controls</span> to change simulated services and policies.
              </span>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                <Cable className="h-3 w-3" aria-hidden="true" /> {device.powered_on ? "Powered on" : "Powered off"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                <Radio className="h-3 w-3" aria-hidden="true" /> {device.network_connected ? "Link active" : "Link down"}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">No additional details are available.</p>
        )}
      </div>
    </aside>
  );
}
