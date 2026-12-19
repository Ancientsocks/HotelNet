import type { ConnectionStatus } from "./types";

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function formatHours(seconds: number | undefined): string {
  if (seconds === undefined) return "—";
  if (seconds <= 0) return "Expired";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export const STATUS_LABELS: Record<ConnectionStatus, string> = {
  online: "Online",
  offline: "Offline",
  degraded: "Degraded",
  conflict: "IP conflict",
};

export const STATUS_DOT: Record<ConnectionStatus, string> = {
  online: "bg-emerald-500",
  offline: "bg-rose-500",
  degraded: "bg-amber-500",
  conflict: "bg-purple-500",
};

export const STATUS_BADGE: Record<ConnectionStatus, string> = {
  online:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/20",
  offline: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-400/20",
  degraded:
    "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/20",
  conflict:
    "bg-purple-50 text-purple-700 ring-purple-600/20 dark:bg-purple-950/60 dark:text-purple-300 dark:ring-purple-400/20",
};

export const CHECK_BADGE: Record<string, string> = {
  PASS: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/20",
  FAIL: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-400/20",
  BLOCKED:
    "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/20",
};

export const VLAN_BADGE: Record<number, string> = {
  10: "bg-brand-50 text-brand-800 ring-brand-600/20 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-400/20",
  20: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-400/20",
  30: "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-400/20",
};

export const OPERATION_LABELS: Record<string, string> = {
  ping: "Ping",
  ip_config: "IP configuration inspection",
  dns: "DNS lookup",
  gateway: "Gateway connectivity check",
  discovery: "Device discovery check",
  vlan: "VLAN compatibility check",
  port: "TCP port connectivity",
  casting: "Casting diagnostic",
};

export function truncate(text: string, max = 120): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Something went wrong.";
}
