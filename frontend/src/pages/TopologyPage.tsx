import { useCallback, useEffect, useState } from "react";
import { Info, RefreshCw, ShieldAlert } from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { getDevice, getTopology } from "../lib/api";
import { errorMessage } from "../lib/format";
import type { Device, Topology } from "../lib/types";
import { TopologyView } from "../components/TopologyView";
import { DeviceDetailPanel } from "../components/DeviceDetailPanel";
import { Alert, LoadingBlock, PageIntro, Pill, Spinner, StatusBadge } from "../components/ui";

export function TopologyPage() {
  const { revision } = useNetwork();
  const [topology, setTopology] = useState<Topology | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [loadingDevice, setLoadingDevice] = useState(false);

  const loadTopology = useCallback(async () => {
    try {
      const data = await getTopology();
      setTopology(data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTopology();
  }, [loadTopology, revision]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedDevice(null);
      return;
    }
    const currentNode = topology?.nodes.find((node) => node.id === selectedId);
    if (currentNode?.external) {
      setSelectedDevice(null);
      return;
    }
    let cancelled = false;
    setLoadingDevice(true);
    getDevice(selectedId)
      .then((device) => {
        if (!cancelled) setSelectedDevice(device);
      })
      .catch(() => {
        if (!cancelled) setSelectedDevice(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDevice(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, revision, topology]);

  const selectedNode = topology?.nodes.find((node) => node.id === selectedId) ?? null;
  const nodesOnline = topology ? topology.nodes.filter((node) => node.connection_status === "online").length : 0;
  const edgesUp = topology ? topology.edges.filter((edge) => edge.status === "up").length : 0;

  return (
    <div className="space-y-5">
      <PageIntro
        title="Interactive network topology"
        description="This is a software model of the hotel network. Click any device to inspect its role, addresses and connection status. Node positions are fixed for clarity; they do not represent physical room locations."
        actions={
          <>
            <Pill>
              <ShieldAlert className="h-3 w-3 text-amber-500" aria-hidden="true" /> All links simulated
            </Pill>
            <button type="button" className="btn-secondary btn-sm" onClick={() => void loadTopology()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
          </>
        }
      />

      {error && <Alert tone="error" title="Could not load topology">{error}</Alert>}

      {loading && !topology ? (
        <LoadingBlock label="Building the simulated topology…" />
      ) : topology ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="card min-w-0 p-4" aria-label="Topology canvas">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="card-title">HotelNet topology map</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {nodesOnline} of {topology.nodes.length} nodes online · {edgesUp} of {topology.edges.length} links up
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status="online" />
                <StatusBadge status="degraded" />
                <StatusBadge status="offline" />
                <StatusBadge status="conflict" />
              </div>
            </div>

            <TopologyView topology={topology} selectedId={selectedId} onSelect={setSelectedId} />

            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <Info className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" /> How to read the topology
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  <li><span className="font-medium text-slate-700 dark:text-slate-300">Internet (simulated)</span> connects to the Router WAN port (203.0.113.10).</li>
                  <li><span className="font-medium text-slate-700 dark:text-slate-300">Router</span> connects to the Core Switch by an 802.1Q trunk and routes between VLANs 10, 20 and 30.</li>
                  <li><span className="font-medium text-slate-700 dark:text-slate-300">Core Switch</span> connects to the DHCP/DNS services, AP1, AP2 and the Access Switch.</li>
                  <li><span className="font-medium text-slate-700 dark:text-slate-300">Access Switch</span> connects the 10 wired Smart TVs on VLAN 30.</li>
                  <li><span className="font-medium text-slate-700 dark:text-slate-300">AP1</span> serves phones 101-105; <span className="font-medium text-slate-700 dark:text-slate-300">AP2</span> serves phones 106-110 on VLAN 20.</li>
                </ul>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">VLAN quick reference</p>
                <ul className="mt-1.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <li><span className="font-semibold text-brand-700 dark:text-brand-300">VLAN 10 · Management</span> — 10.10.10.0/24, gateway 10.10.10.1. Network equipment and services.</li>
                  <li><span className="font-semibold text-indigo-700 dark:text-indigo-300">VLAN 20 · Guest</span> — 10.10.20.0/24, gateway 10.10.20.1. Guest phones on HotelNet-Guest.</li>
                  <li><span className="font-semibold text-violet-700 dark:text-violet-300">VLAN 30 · TV</span> — 10.10.30.0/24, gateway 10.10.30.1. Smart TVs and the virtual cast directory 10.10.30.250.</li>
                </ul>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Wired links are solid lines, Wi-Fi associations are dashed, and the simulated WAN link is dotted. A
                  degraded Wi-Fi link shows amber.
                </p>
              </div>
            </div>
          </section>

          <div className="min-w-0">
            {loadingDevice && selectedDevice === null && selectedNode && !selectedNode.external && (
              <div className="card mb-3 flex items-center gap-2 px-4 py-3 text-xs text-slate-500">
                <Spinner className="h-3.5 w-3.5" /> Loading {selectedNode.name}…
              </div>
            )}
            <DeviceDetailPanel
              node={selectedNode}
              device={selectedDevice}
              loadingDevice={loadingDevice}
              onClose={() => setSelectedId(null)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
