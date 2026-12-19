import { useMemo, useState } from "react";
import {
  Network,
  Router as RouterIcon,
  Search,
  Server,
  Settings2,
  SlidersHorizontal,
  Smartphone,
  Tv,
  Wifi,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { ConfigEditorModal } from "../components/ConfigEditorModal";
import { EmptyState, LoadingBlock, PageIntro, Pill, StatusBadge, VlanBadge } from "../components/ui";
import type { Device, DeviceType } from "../lib/types";

const DEVICE_ICONS: Record<DeviceType, LucideIcon> = {
  router: RouterIcon,
  switch: Network,
  access_point: Wifi,
  server: Server,
  tv: Tv,
  phone: Smartphone,
};

export function DevicesPage() {
  const { devices, leases, loading, refresh } = useNetwork();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [vlanFilter, setVlanFilter] = useState<string>("all");
  const [editingId, setEditingId] = useState<string | null>(null);

  const editingDevice = editingId ? devices.find((device) => device.id === editingId) ?? null : null;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return devices.filter((device) => {
      if (typeFilter !== "all" && device.type !== typeFilter) return false;
      if (statusFilter !== "all" && device.connection_status !== statusFilter) return false;
      if (vlanFilter !== "all" && String(device.vlan_id) !== vlanFilter) return false;
      if (!query) return true;
      const haystack = [
        device.name,
        device.id,
        device.type_label,
        device.ip_address ?? "",
        device.mac_address,
        device.location,
        device.vlan_name ?? "",
        device.ssid ?? "",
        String(device.vlan_id ?? ""),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [devices, search, typeFilter, statusFilter, vlanFilter]);

  const filtersActive = search.trim() !== "" || typeFilter !== "all" || statusFilter !== "all" || vlanFilter !== "all";
  const clearFilters = () => {
    setSearch("");
    setTypeFilter("all");
    setStatusFilter("all");
    setVlanFilter("all");
  };

  if (loading && devices.length === 0) return <LoadingBlock />;

  const leaseByDevice = new Map(leases.map((lease) => [lease.device_id, lease]));

  return (
    <div className="space-y-5">
      <PageIntro
        title="Device inventory & configuration"
        description="All 27 simulated hotel devices. Select Configure to change IPv4 settings, VLAN placement, power, links, discovery or Wi-Fi signal. Every change is validated and immediately affects connectivity and diagnostics."
        actions={<Pill><SlidersHorizontal className="h-3 w-3" aria-hidden="true" /> Simulated configuration only</Pill>}
      />

      <section className="card" aria-label="Device inventory table">
        <div className="card-header">
          <div>
            <h2 className="card-title">Device inventory</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400" data-testid="device-count">
              Showing {filtered.length} of {devices.length} devices
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                className="input w-full pl-8 sm:w-64"
                placeholder="Search name, IP, MAC, room…"
                aria-label="Search devices"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <select
              className="input w-auto"
              aria-label="Filter by device type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
            >
              <option value="all">All types</option>
              <option value="router">Router</option>
              <option value="switch">Switches</option>
              <option value="access_point">Access points</option>
              <option value="server">Network services</option>
              <option value="tv">Smart TVs</option>
              <option value="phone">Guest phones</option>
            </select>
            <select
              className="input w-auto"
              aria-label="Filter by connection status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="degraded">Degraded</option>
              <option value="conflict">IP conflict</option>
            </select>
            <select
              className="input w-auto"
              aria-label="Filter by VLAN"
              value={vlanFilter}
              onChange={(event) => setVlanFilter(event.target.value)}
            >
              <option value="all">All VLANs</option>
              <option value="10">VLAN 10 · Management</option>
              <option value="20">VLAN 20 · Guest</option>
              <option value="30">VLAN 30 · TV</option>
            </select>
            {filtersActive && (
              <button type="button" className="btn-ghost btn-sm" onClick={clearFilters}>
                <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="No devices match these filters"
            description="Try a different search, status, type or VLAN."
            action={
              <button type="button" className="btn-secondary btn-sm" onClick={clearFilters}>
                Clear filters
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table-base">
              <thead>
                <tr>
                  <th scope="col">Device</th>
                  <th scope="col">Type</th>
                  <th scope="col">IP address</th>
                  <th scope="col">VLAN</th>
                  <th scope="col">Status</th>
                  <th scope="col">Addressing</th>
                  <th scope="col" className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((device) => {
                  const Icon = DEVICE_ICONS[device.type];
                  const lease = leaseByDevice.get(device.id);
                  return (
                    <tr key={device.id} data-testid={`device-row-${device.id}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <button
                              type="button"
                              className="block truncate text-left text-sm font-semibold text-slate-900 hover:text-brand-700 dark:text-slate-100 dark:hover:text-brand-300"
                              onClick={() => setEditingId(device.id)}
                            >
                              {device.name}
                            </button>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {device.id} · {device.location}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">{device.type_label}</td>
                      <td className="whitespace-nowrap font-mono text-xs text-slate-800 dark:text-slate-200">
                        {device.ip_address ?? <span className="font-sans text-rose-600 dark:text-rose-400">None</span>}
                        {device.type === "phone" && device.signal_strength !== null && (
                          <span className={`mt-0.5 block font-sans text-[10px] ${device.signal_ok ? "text-slate-500 dark:text-slate-400" : "font-semibold text-amber-600 dark:text-amber-400"}`}>
                            {device.signal_strength} dBm{device.signal_ok ? "" : " · weak"}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <VlanBadge vlanId={device.vlan_id} name={device.vlan_name} />
                      </td>
                      <td className="max-w-[240px]">
                        <StatusBadge status={device.connection_status} />
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400" title={device.status_reason}>
                          {device.status_reason}
                        </p>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                        <span>{device.ip_mode === "dhcp" ? "DHCP" : "Static"}</span>
                        {lease && (
                          <span className="mt-0.5 block text-[10px] text-slate-500 dark:text-slate-400">
                            lease · {lease.server_ip}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => setEditingId(device.id)}
                          aria-label={`Configure ${device.name}`}
                        >
                          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Configure
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Address plan: VLAN 10 Management 10.10.10.0/24 · VLAN 20 Guest 10.10.20.0/24 · VLAN 30 TV 10.10.30.0/24. Phones
        and TVs normally use DHCP pools .100-.199 in their VLAN. Static addresses must be valid for the VLAN, use a /24
        mask, have a gateway inside the subnet, and be unique.
      </p>

      <ConfigEditorModal
        device={editingDevice}
        onClose={() => setEditingId(null)}
        onSaved={async () => {
          await refresh();
        }}
      />
    </div>
  );
}
