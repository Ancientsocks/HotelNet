import { useEffect, useState } from "react";
import {
  Activity,
  Cast,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  RefreshCw,
  ScrollText,
  Server,
  Stethoscope,
  Trash2,
  Wifi,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { useToast } from "../state/ToastContext";
import { clearHistory, getHistory } from "../lib/api";
import { errorMessage, formatDateTime, OPERATION_LABELS } from "../lib/format";
import type { HistoryItem } from "../lib/types";
import { Alert, CheckBadge, EmptyState, LoadingBlock, PageIntro, Pill, Spinner } from "../components/ui";
import type { PageId } from "../components/Layout";

const KIND_FILTERS: { id: string; label: string; short: string; icon: LucideIcon }[] = [
  { id: "all", label: "All events", short: "All", icon: Activity },
  { id: "casting", label: "Casting diagnostics", short: "Casting", icon: Cast },
  { id: "diagnostic", label: "Diagnostic tests", short: "Diagnostics", icon: Stethoscope },
  { id: "scenario", label: "Scenarios", short: "Scenarios", icon: FlaskConical },
  { id: "config", label: "Config changes", short: "Config", icon: Wrench },
  { id: "wifi", label: "Wi-Fi actions", short: "Wi-Fi", icon: Wifi },
  { id: "dhcp", label: "DHCP events", short: "DHCP", icon: Server },
];

const KIND_LABELS: Record<string, string> = {
  casting: "Casting",
  diagnostic: "Diagnostic",
  scenario: "Scenario",
  config: "Config change",
  wifi: "Wi-Fi",
  dhcp: "DHCP",
};

const KIND_STYLES: Record<string, string> = {
  casting: "bg-brand-50 text-brand-800 ring-brand-600/20 dark:bg-brand-950/60 dark:text-brand-300",
  diagnostic: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300",
  scenario: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300",
  config: "bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300",
  wifi: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300",
  dhcp: "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-950/60 dark:text-violet-300",
};

export function LogsPage({ onNavigate }: { onNavigate?: (page: PageId) => void }) {
  const { revision, refresh } = useNetwork();
  const { toast } = useToast();
  const [kind, setKind] = useState("all");
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [totalStored, setTotalStored] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getHistory(kind === "all" ? undefined : kind, 100)
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setTotalStored(res.total_stored);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, revision, reloadTick]);

  const handleFilter = (nextKind: string) => {
    setKind(nextKind);
    setExpandedId(null);
  };

  const handleRefresh = () => {
    setReloadTick((value) => value + 1);
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      const res = await clearHistory();
      setItems([]);
      setTotalStored(0);
      setExpandedId(null);
      toast(`Cleared ${res.cleared} log ${res.cleared === 1 ? "entry" : "entries"}.`, "success");
      await refresh();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setClearing(false);
    }
  };

  const activeFilter = KIND_FILTERS.find((filter) => filter.id === kind) ?? KIND_FILTERS[0];
  const busy = clearing || loading;

  return (
    <div className="space-y-5">
      <PageIntro
        title="Diagnostic logs"
        description="History of simulated tests, casting diagnostics, scenario steps, configuration changes and Wi-Fi actions. Open an entry to see its structured details. Logs are stored in memory by the backend and are cleared by Reset simulation."
        actions={<Pill><ScrollText className="h-3 w-3 text-brand-600" aria-hidden="true" /> Newest first · simulated events</Pill>}
      />

      {/* Controls */}
      <section className="card p-3.5 sm:p-4" aria-label="Log filters and actions">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter logs by kind">
            {KIND_FILTERS.map((filter) => {
              const Icon = filter.icon;
              const active = kind === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => handleFilter(filter.id)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition-colors ${
                    active
                      ? "bg-brand-600 text-white ring-brand-600"
                      : "bg-white text-slate-600 ring-slate-200 hover:border-brand-300 hover:text-brand-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {filter.short}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={handleRefresh} disabled={busy}>
              {loading ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              Refresh
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm text-rose-600 dark:text-rose-400"
              onClick={() => void handleClear()}
              disabled={busy || items.length === 0}
              data-testid="clear-logs-button"
            >
              {clearing ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
              Clear logs
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400" data-testid="log-count">
          Showing <span className="font-semibold text-slate-700 dark:text-slate-200">{items.length}</span>{" "}
          {kind === "all" ? "" : `${activeFilter.short.toLowerCase()} `}
          {items.length === 1 ? "event" : "events"}
          {kind !== "all" && (
            <>
              {" "}· <span className="font-semibold text-slate-700 dark:text-slate-200">{totalStored}</span> stored in total
            </>
          )}
        </p>
      </section>

      {error && (
        <Alert tone="error" title="Could not load diagnostic logs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" className="btn-secondary btn-sm" onClick={handleRefresh}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
            </button>
          </div>
        </Alert>
      )}

      {loading && items.length === 0 && !error ? (
        <LoadingBlock label="Loading diagnostic logs…" />
      ) : items.length === 0 && !error ? (
        <section className="card" aria-label="Empty log">
          <EmptyState
            icon={<ScrollText className="h-7 w-7" />}
            title={kind === "all" ? "No simulated events yet" : `No ${activeFilter.label.toLowerCase()} yet`}
            description={
              kind === "all"
                ? "Run a check on the Smart-TV Casting page, a test in Troubleshooting, or start a scenario. Every simulated test and configuration change is written here."
                : "No events of this kind are stored. Choose another filter or run a related test."
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                {kind !== "all" && (
                  <button type="button" className="btn-secondary btn-sm" onClick={() => handleFilter("all")}>
                    Show all events
                  </button>
                )}
                {kind === "all" && onNavigate && (
                  <>
                    <button type="button" className="btn-primary btn-sm" onClick={() => onNavigate("casting")}>
                      Run a casting diagnostic
                    </button>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => onNavigate("scenarios")}>
                      Open scenarios
                    </button>
                  </>
                )}
              </div>
            }
          />
        </section>
      ) : (
        <ul className="space-y-2" aria-label="Diagnostic log entries" data-testid="logs-list">
          {items.map((item) => {
            const expanded = expandedId === item.id;
            const kindStyle = KIND_STYLES[item.kind] ?? "bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300";
            return (
              <li key={item.id} className="card overflow-hidden" data-testid={`log-item-${item.id}`}>
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : item.id)}
                  aria-expanded={expanded}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                >
                  <CheckBadge status={item.status} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</span>
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${kindStyle}`}>
                        {KIND_LABELS[item.kind] ?? item.kind}
                      </span>
                      {item.operation && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {OPERATION_LABELS[item.operation] ?? item.operation}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-slate-600 dark:text-slate-400">{item.summary}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 dark:text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" /> {formatDateTime(item.timestamp)}
                      </span>
                      {item.source_id && (
                        <span>
                          Source: <code className="font-mono text-slate-500 dark:text-slate-400">{item.source_id}</code>
                        </span>
                      )}
                      {item.destination_id && (
                        <span>
                          Destination: <code className="font-mono text-slate-500 dark:text-slate-400">{item.destination_id}</code>
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true">
                    {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </span>
                </button>
                {expanded && (
                  <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                    <p className="label">Structured details (simulated)</p>
                    <pre
                      className="mt-2 max-h-72 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 thin-scroll"
                      data-testid="log-details"
                    >
                      {JSON.stringify(item.details, null, 2)}
                    </pre>
                    {!item.details || Object.keys(item.details).length === 0 ? (
                      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">This event has no extra detail fields.</p>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
        Every log entry comes from HotelNet's simulated model. No real ping, scan, connection attempt or device change is
        recorded here.
      </p>
    </div>
  );
}
