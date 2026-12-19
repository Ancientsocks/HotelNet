import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  getLeases,
  getSegments,
  getSummary,
  listDevices,
  resetNetwork,
} from "../lib/api";
import { errorMessage } from "../lib/format";
import type { Device, Lease, SegmentsResponse, Summary } from "../lib/types";

interface NetworkContextValue {
  devices: Device[];
  summary: Summary | null;
  segments: SegmentsResponse | null;
  leases: Lease[];
  loading: boolean;
  error: string | null;
  revision: number;
  refresh: () => Promise<void>;
  resetSimulation: () => Promise<void>;
}

const NetworkContext = createContext<NetworkContextValue | null>(null);

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [segments, setSegments] = useState<SegmentsResponse | null>(null);
  const [leases, setLeases] = useState<Lease[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const [deviceRes, summaryRes, segmentRes, leaseRes] = await Promise.all([
        listDevices(),
        getSummary(),
        getSegments(),
        getLeases(),
      ]);
      setDevices(deviceRes.devices);
      setSummary(summaryRes);
      setSegments(segmentRes);
      setLeases(leaseRes.leases);
      setError(null);
      setRevision((value) => value + 1);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const resetSimulation = useCallback(async () => {
    await resetNetwork();
    await refresh();
  }, [refresh]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<NetworkContextValue>(
    () => ({
      devices,
      summary,
      segments,
      leases,
      loading,
      error,
      revision,
      refresh,
      resetSimulation,
    }),
    [devices, summary, segments, leases, loading, error, revision, refresh, resetSimulation],
  );

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export function useNetwork(): NetworkContextValue {
  const context = useContext(NetworkContext);
  if (!context) throw new Error("useNetwork must be used inside NetworkProvider.");
  return context;
}
