import { Fragment } from "react";
import {
  Globe2,
  Network,
  Router as RouterIcon,
  Server,
  Smartphone,
  Tv,
  Wifi,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { DeviceType, Topology, TopologyEdge, TopologyNode } from "../lib/types";
import { CANVAS_HEIGHT, CANVAS_WIDTH, NODE_POSITIONS, shortNodeName } from "../lib/topologyLayout";
import { STATUS_DOT, STATUS_LABELS } from "../lib/format";

const ICONS: Record<DeviceType | "internet", LucideIcon> = {
  internet: Globe2,
  router: RouterIcon,
  switch: Network,
  access_point: Wifi,
  server: Server,
  tv: Tv,
  phone: Smartphone,
};

interface Size {
  w: number;
  h: number;
}

function nodeSize(type: DeviceType | "internet"): Size {
  if (type === "phone") return { w: 150, h: 42 };
  if (type === "tv") return { w: 122, h: 40 };
  if (type === "server") return { w: 146, h: 50 };
  if (type === "internet") return { w: 160, h: 50 };
  return { w: 152, h: 54 };
}

function nodeClasses(node: TopologyNode, selected: boolean): string {
  const base =
    "absolute flex items-center gap-2 rounded-xl border px-2.5 text-left shadow-sm transition-shadow focus-visible:z-20";
  const status =
    node.connection_status === "online"
      ? "border-slate-300 bg-white hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-500"
      : node.connection_status === "offline"
        ? "border-rose-400 bg-rose-50 hover:border-rose-500 dark:border-rose-700 dark:bg-rose-950/50"
        : node.connection_status === "degraded"
          ? "border-amber-400 bg-amber-50 hover:border-amber-500 dark:border-amber-600 dark:bg-amber-950/50"
          : "border-purple-400 bg-purple-50 hover:border-purple-500 dark:border-purple-600 dark:bg-purple-950/50";
  const external = node.external ? "border-dashed" : "";
  const ring = selected ? "ring-2 ring-brand-500 ring-offset-2 ring-offset-slate-50 dark:ring-offset-slate-950 z-10" : "";
  return `${base} ${status} ${external} ${ring}`;
}

function nodeSubtitle(node: TopologyNode): string {
  if (node.external) return `${node.ip_address ?? ""}`;
  if (node.type === "phone") {
    if (node.connection_status === "offline") return "No Wi-Fi link";
    // signal_strength is present at runtime on managed nodes (full device payload).
    const signal = (node as TopologyNode & { signal_strength?: number | null }).signal_strength;
    return signal !== null && signal !== undefined ? `${signal} dBm (simulated)` : "Wi-Fi client";
  }
  return node.ip_address ?? "No IP address";
}

function edgeColor(edge: TopologyEdge): string {
  if (edge.status === "degraded") return "#f59e0b";
  if (edge.status === "down") return "#ef4444";
  return "#14b8a6";
}

const BACKBONE_EDGES = new Set([
  "internet->router",
  "router->core-switch",
  "core-switch->access-switch",
  "core-switch->ap-1",
  "core-switch->ap-2",
]);

interface TopologyViewProps {
  topology: Topology;
  selectedId: string | null;
  onSelect: (id: string) => void;
  ariaLabel?: string;
}

export function TopologyView({ topology, selectedId, onSelect, ariaLabel = "Interactive simulated network topology" }: TopologyViewProps) {
  const nodeById = new Map(topology.nodes.map((node) => [node.id, node]));
  const selectedEdgeIds = new Set(
    topology.edges.filter((edge) => edge.source === selectedId || edge.target === selectedId).map((edge) => edge.id),
  );

  const visibleEdges = topology.edges.filter((edge) => {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) return false;
    return NODE_POSITIONS[edge.source] !== undefined && NODE_POSITIONS[edge.target] !== undefined;
  });

  return (
    <div className="space-y-3">
      <div className="thin-scroll overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/70">
        <div
          className="relative"
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            backgroundImage:
              "radial-gradient(circle, rgba(148,163,184,0.28) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
          role="group"
          aria-label={ariaLabel}
        >
          {/* Edges */}
          <svg
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
            className="absolute inset-0"
            aria-hidden="true"
            focusable="false"
          >
            {visibleEdges.map((edge) => {
              const from = NODE_POSITIONS[edge.source];
              const to = NODE_POSITIONS[edge.target];
              const incident = selectedEdgeIds.has(edge.id);
              const dashed = edge.kind === "wifi" ? "5 5" : edge.kind === "wan" ? "2 6" : undefined;
              return (
                <g key={edge.id} data-testid={`topology-edge-${edge.id}`} data-status={edge.status}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={edgeColor(edge)}
                    strokeWidth={incident ? 3 : edge.kind === "ethernet" ? 2 : 1.6}
                    strokeOpacity={incident ? 0.95 : edge.status === "up" ? 0.55 : 0.85}
                    strokeDasharray={dashed}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </svg>

          {/* Edge labels */}
          {visibleEdges.map((edge) => {
            const from = NODE_POSITIONS[edge.source];
            const to = NODE_POSITIONS[edge.target];
            const incident = selectedEdgeIds.has(edge.id);
            const targetNode = nodeById.get(edge.target);
            const isBackbone = BACKBONE_EDGES.has(edge.id);
            const isService = edge.target === "dhcp-service" || edge.target === "dns-service";
            const isTvLink = targetNode?.type === "tv";
            const isWifi = edge.kind === "wifi";
            const show =
              isBackbone ||
              incident ||
              edge.status !== "up" ||
              (isBackbone && !isService && !isTvLink && !isWifi);
            if (!show) return null;
            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2 + (isWifi ? 0 : isBackbone && !isService ? -1 : 0);
            return (
              <div
                key={`label-${edge.id}`}
                className={`pointer-events-none absolute z-[5] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-medium shadow-sm ${
                  edge.status === "down"
                    ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
                    : edge.status === "degraded"
                      ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300"
                      : "border-slate-200 bg-white/95 text-slate-600 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-300"
                }`}
                style={{ left: midX, top: midY }}
                data-testid={`topology-edge-label-${edge.id}`}
              >
                {edge.label}
              </div>
            );
          })}

          {/* Nodes */}
          {topology.nodes.map((node) => {
            const pos = NODE_POSITIONS[node.id];
            if (!pos) return null;
            const size = nodeSize(node.type);
            const Icon = ICONS[node.type] ?? Server;
            const selected = node.id === selectedId;
            const iconColor = node.external
              ? "text-slate-500 dark:text-slate-300"
              : ["router", "switch", "access_point", "server"].includes(node.type)
                ? "text-brand-600 dark:text-brand-300"
                : node.type === "tv"
                  ? "text-violet-600 dark:text-violet-300"
                  : "text-indigo-600 dark:text-indigo-300";
            return (
              <Fragment key={node.id}>
                <button
                  type="button"
                  onClick={() => onSelect(node.id)}
                  aria-pressed={selected}
                  aria-label={`${node.name}, ${STATUS_LABELS[node.connection_status]}${node.ip_address ? `, ${node.ip_address}` : ""}`}
                  title={`${node.name} — ${node.status_reason}`}
                  data-testid={`topology-node-${node.id}`}
                  data-status={node.connection_status}
                  className={nodeClasses(node, selected)}
                  style={{
                    left: pos.x - size.w / 2,
                    top: pos.y - size.h / 2,
                    width: size.w,
                    height: size.h,
                  }}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[12px] font-semibold text-slate-800 dark:text-slate-100">
                      {shortNodeName(node.name)}
                    </span>
                    <span className="block truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {nodeSubtitle(node)}
                    </span>
                  </span>
                  <span
                    className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${STATUS_DOT[node.connection_status]}`}
                    aria-hidden="true"
                  />
                </button>
              </Fragment>
            );
          })}

          {/* Legend */}
          <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[11px] text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-5 rounded bg-teal-500" /> Link up
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-5 rounded bg-amber-500" /> Degraded
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-5 rounded bg-rose-500" /> Down
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-5"
                style={{ backgroundImage: "repeating-linear-gradient(90deg, #14b8a6 0 5px, transparent 5px 9px)" }}
              />{" "}
              Wi-Fi
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-5"
                style={{ backgroundImage: "repeating-linear-gradient(90deg, #14b8a6 0 2px, transparent 2px 6px)" }}
              />{" "}
              WAN
            </span>
          </div>
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Scroll the canvas sideways on smaller screens. Node positions are fixed for clarity; link labels show simulated
        Ethernet, trunk, WAN and Wi-Fi relationships. Wi-Fi signal values are simulated, not radio measurements.
      </p>
    </div>
  );
}
