import { useState, type ReactNode } from "react";
import {
  Activity,
  BookOpenCheck,
  Cast,
  FlaskConical,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Moon,
  Network,
  RefreshCw,
  Router,
  ScrollText,
  SlidersHorizontal,
  Stethoscope,
  Sun,
  Wifi,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { useToast } from "../state/ToastContext";
import { Alert, Spinner } from "./ui";
import { errorMessage } from "../lib/format";

export type PageId =
  | "dashboard"
  | "topology"
  | "devices"
  | "wifi"
  | "casting"
  | "troubleshooting"
  | "scenarios"
  | "learning"
  | "controls"
  | "logs";

interface NavItem {
  id: PageId;
  label: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    title: "Operations Dashboard",
    subtitle: "Health of the simulated hotel network at a glance.",
  },
  {
    id: "topology",
    label: "Topology",
    icon: Network,
    title: "Interactive Network Topology",
    subtitle: "Select any device to inspect its role, addresses and live status.",
  },
  {
    id: "devices",
    label: "Devices",
    icon: Router,
    title: "Device Inventory & Configuration",
    subtitle: "Inspect, validate and change simulated device settings.",
  },
  {
    id: "wifi",
    label: "Wi-Fi",
    icon: Wifi,
    title: "Wi-Fi Simulation",
    subtitle: "Simulated SSIDs, access points, bands and guest client control.",
  },
  {
    id: "casting",
    label: "Smart-TV Casting",
    icon: Cast,
    title: "Smart-TV Casting Diagnostics",
    subtitle: "Run the nine-step simulated phone-to-TV casting checklist.",
  },
  {
    id: "troubleshooting",
    label: "Troubleshooting",
    icon: Stethoscope,
    title: "Troubleshooting Tool",
    subtitle: "Run simulated ping, DNS, gateway, VLAN, discovery and TCP port tests.",
  },
  {
    id: "scenarios",
    label: "Scenarios",
    icon: FlaskConical,
    title: "Troubleshooting Scenarios",
    subtitle: "Practise 12 realistic hotel networking incidents in two modes.",
  },
  {
    id: "learning",
    label: "Learning Center",
    icon: GraduationCap,
    title: "Networking Learning Center",
    subtitle: "Beginner-friendly networking concepts with hotel examples.",
  },
  {
    id: "controls",
    label: "Network Controls",
    icon: SlidersHorizontal,
    title: "Network Controls & Addressing Plan",
    subtitle: "Change simulated services and policies, and review VLANs and leases.",
  },
  {
    id: "logs",
    label: "Diagnostic Logs",
    icon: ScrollText,
    title: "Diagnostic Logs",
    subtitle: "History of simulated tests, configuration changes and scenarios.",
  },
];

const NAV_GROUP_LABELS: Record<string, string> = {
  dashboard: "Overview",
  topology: "Network",
  devices: "Network",
  wifi: "Connectivity",
  casting: "Connectivity",
  troubleshooting: "Support",
  scenarios: "Support",
  learning: "Learn",
  controls: "Learn",
  logs: "Support",
};

interface LayoutProps {
  page: PageId;
  onNavigate: (page: PageId) => void;
  dark: boolean;
  onToggleDark: () => void;
  children: ReactNode;
}

export function Layout({ page, onNavigate, dark, onToggleDark, children }: LayoutProps) {
  const { error, refresh, resetSimulation, loading, summary } = useNetwork();
  const { toast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const meta = NAV_ITEMS.find((item) => item.id === page) ?? NAV_ITEMS[0];

  const handleNavigate = (next: PageId) => {
    onNavigate(next);
    setMobileOpen(false);
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetSimulation();
      toast("The simulated network was reset to the healthy baseline.", "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setResetting(false);
    }
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 pb-5 pt-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
          <Activity className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="leading-tight">
          <p className="text-base font-bold tracking-tight text-slate-900 dark:text-white">HotelNet</p>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Network Simulator
          </p>
        </div>
        <button
          type="button"
          className="btn-ghost ml-auto rounded-lg p-2 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 thin-scroll" aria-label="Main navigation">
        {NAV_ITEMS.map((item, index) => {
          const Icon = item.icon;
          const active = item.id === page;
          const showGroup = index === 0 || NAV_GROUP_LABELS[NAV_ITEMS[index - 1].id] !== NAV_GROUP_LABELS[item.id];
          return (
            <div key={item.id}>
              {showGroup && (
                <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-widest text-slate-400 first:pt-1 dark:text-slate-500">
                  {NAV_GROUP_LABELS[item.id]}
                </p>
              )}
              <button
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                  active
                    ? "bg-brand-50 text-brand-800 dark:bg-brand-950/70 dark:text-brand-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-brand-600 dark:text-brand-300" : ""}`} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
                {item.id === "scenarios" && (
                  <span className="ml-auto rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    12
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
          Simulated environment
        </p>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          No real routers, switches, TVs or radios are touched. All tests run against software models.
        </p>
        <p className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">HotelNet v1.0 · Training build</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <button
              type="button"
              className="btn-ghost rounded-lg p-2 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                {meta.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">{meta.subtitle}</p>
            </div>
            <span className="hidden items-center gap-1.5 rounded-full border border-amber-300/70 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
              Simulation only
            </span>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={handleReset}
              disabled={resetting}
              title="Restore the healthy baseline network. This also exits any active scenario."
            >
              {resetting ? <Spinner /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              <span className="hidden sm:inline">Reset simulation</span>
              <span className="sm:hidden">Reset</span>
            </button>
            <button
              type="button"
              className="btn-ghost rounded-lg p-2"
              onClick={onToggleDark}
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
              title={dark ? "Light theme" : "Dark theme"}
            >
              {dark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-5 px-4 py-5 sm:px-6 lg:px-8">
          {error && (
            <Alert tone="error" title="Backend connection problem">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                <button type="button" className="btn-secondary btn-sm" onClick={() => void refresh()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            </Alert>
          )}
          {loading && !summary ? (
            <div className="card flex flex-col items-center justify-center gap-3 px-6 py-16 text-sm text-slate-500 dark:text-slate-400" role="status">
              <Spinner className="h-6 w-6 text-brand-600" />
              <span>Loading the simulated hotel network…</span>
            </div>
          ) : (
            children
          )}
        </main>

        <footer className="border-t border-slate-200 px-4 py-4 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-500 sm:px-6 lg:px-8">
          HotelNet is an educational simulator. Simulated connectivity is not real network connectivity.
        </footer>
      </div>
    </div>
  );
}

export { BookOpenCheck };
