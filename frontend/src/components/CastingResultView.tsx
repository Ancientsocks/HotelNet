import {
  CheckCircle2,
  Info,
  Lightbulb,
  MinusCircle,
  ShieldAlert,
  Wrench,
  XCircle,
} from "lucide-react";
import type { CastingResult } from "../lib/types";
import { CheckBadge, Spinner } from "./ui";
import { formatDateTime } from "../lib/format";

interface CastingResultViewProps {
  result: CastingResult;
  onRunAgain?: () => void;
  running?: boolean;
}

export function CastingResultView({ result, onRunAgain, running = false }: CastingResultViewProps) {
  const passedCount = result.checks.filter((check) => check.status === "PASS").length;
  return (
    <div className="space-y-4" data-testid="casting-result">
      {/* Overall banner */}
      <div
        className={`rounded-xl border p-4 sm:p-5 ${
          result.success
            ? "border-emerald-200 bg-emerald-50/80 dark:border-emerald-800 dark:bg-emerald-950/40"
            : "border-rose-200 bg-rose-50/80 dark:border-rose-800 dark:bg-rose-950/40"
        }`}
        role="status"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {result.success ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            )}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Simulated result · {result.title}
              </p>
              <h2 className={`mt-0.5 text-lg font-bold ${result.success ? "text-emerald-900 dark:text-emerald-100" : "text-rose-900 dark:text-rose-100"}`}>
                {result.success ? "Casting successful" : "Casting failed"}
              </h2>
              <p className={`mt-1 max-w-3xl text-sm leading-relaxed ${result.success ? "text-emerald-800 dark:text-emerald-200" : "text-rose-800 dark:text-rose-200"}`}>
                {result.summary}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-bold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900/70 dark:text-slate-200 dark:ring-slate-700">
              {passedCount} / {result.checks.length} checks passed
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">{formatDateTime(result.timestamp)}</span>
            {onRunAgain && (
              <button type="button" className="btn-secondary btn-sm" onClick={onRunAgain} disabled={running}>
                {running ? <Spinner className="h-3.5 w-3.5" /> : <Wrench className="h-3.5 w-3.5" aria-hidden="true" />}
                Run again
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Likely cause + recommendations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {!result.success && result.likely_cause && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
              <Lightbulb className="h-4 w-4" aria-hidden="true" />
              Likely cause
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-amber-900/90 dark:text-amber-100/90">{result.likely_cause}</p>
          </div>
        )}
        <div className={`rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 ${result.success || !result.likely_cause ? "lg:col-span-2" : ""}`}>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Wrench className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden="true" />
            {result.success ? "Next step" : "Recommended troubleshooting steps"}
          </h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {result.recommendations.map((rec, index) => (
              <li key={`${index}-${rec}`}>{rec}</li>
            ))}
          </ol>
        </div>
      </div>

      {/* Checklist */}
      <div className="card overflow-hidden">
        <div className="card-header">
          <div>
            <h3 className="card-title">Nine-step casting checklist</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Each step is evaluated in order. A failed check makes later dependent checks BLOCKED.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" /> PASS</span>
            <span className="inline-flex items-center gap-1"><XCircle className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" /> FAIL</span>
            <span className="inline-flex items-center gap-1"><MinusCircle className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" /> BLOCKED</span>
          </div>
        </div>

        <ol className="divide-y divide-slate-100 dark:divide-slate-800">
          {result.checks.map((check) => {
            const isFirstFailure = check.id === result.failed_check;
            const tone =
              check.status === "PASS"
                ? "text-emerald-500"
                : check.status === "FAIL"
                  ? "text-rose-500"
                  : "text-amber-500";
            const StepIcon = check.status === "PASS" ? CheckCircle2 : check.status === "FAIL" ? XCircle : MinusCircle;
            return (
              <li
                key={check.id}
                data-testid={`cast-check-${check.id}`}
                data-status={check.status}
                className={`flex gap-3 px-4 py-3.5 sm:px-5 ${isFirstFailure ? "bg-rose-50/40 dark:bg-rose-950/20" : ""}`}
              >
                <div className="flex flex-col items-center gap-1">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {check.step}
                  </span>
                  <StepIcon className={`h-4 w-4 ${tone}`} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{check.title}</h4>
                    <div className="flex items-center gap-2">
                      {isFirstFailure && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          First failing step
                        </span>
                      )}
                      <CheckBadge status={check.status} />
                    </div>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{check.why}</p>
                  <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      <span className="font-semibold">What was checked:</span> {check.what_checked}
                    </span>
                  </p>
                  {check.status !== "PASS" && check.likely_cause && (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        <span className="font-semibold">Likely cause:</span> {check.likely_cause}
                      </span>
                    </p>
                  )}
                  {check.status !== "PASS" && check.recommendations.length > 0 && (
                    <ul className="mt-2 space-y-1 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {check.recommendations.map((rec, index) => (
                        <li key={`${index}-${rec}`} className="list-disc">
                          {rec}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{result.details.note} No real traffic is sent and no radio signal is measured.</span>
      </p>
    </div>
  );
}
