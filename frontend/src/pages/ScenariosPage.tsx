import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  Cast,
  CheckCircle2,
  Circle,
  FlaskConical,
  GraduationCap,
  Lightbulb,
  Play,
  RotateCcw,
  ShieldCheck,
  Stethoscope,
  Target,
  Trophy,
  Wrench,
  XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNetwork } from "../state/NetworkContext";
import { useToast } from "../state/ToastContext";
import {
  executeScenario,
  exitScenario,
  fixScenario,
  getActiveScenario,
  getScenarios,
  revealScenario,
  runCasting,
  runDiagnostic,
  type DiagnosticPayload,
} from "../lib/api";
import { errorMessage, OPERATION_LABELS } from "../lib/format";
import type {
  CastingResult,
  Device,
  DiagnosticOperation,
  DiagnosticResult,
  ScenarioMode,
  ScenarioPreset,
  ScenarioState,
  ScenariosListResponse,
  ScenarioSummary,
} from "../lib/types";
import { CastingResultView } from "../components/CastingResultView";
import { DiagnosticResultCard } from "../components/DiagnosticResultCard";
import {
  Alert,
  CheckBadge,
  FieldHint,
  LoadingBlock,
  PageIntro,
  Pill,
  Spinner,
  StatusBadge,
} from "../components/ui";

const FALLBACK_MODES: { id: ScenarioMode; label: string; description: string }[] = [
  {
    id: "training",
    label: "Beginner training",
    description:
      "Beginner training mode: guided practice. You get step-by-step hints and one-click tests. Run the full casting diagnostic to unlock the root cause and the correct solution.",
  },
  {
    id: "challenge",
    label: "Technician challenge",
    description:
      "Technician challenge mode: assessment practice. Hints and test shortcuts are hidden. Choose your own devices and tests. Run the full casting diagnostic on the right phone and TV to unlock the root cause.",
  },
];

const MODE_ICONS: Record<ScenarioMode, LucideIcon> = {
  training: GraduationCap,
  challenge: Target,
};

const DIAGNOSTIC_OPS: DiagnosticOperation[] = ["ping", "ip_config", "dns", "gateway", "discovery", "vlan", "port"];

type ChallengeOp = "casting" | DiagnosticOperation;

type TestResult =
  | { type: "casting"; data: CastingResult }
  | { type: "diagnostic"; data: DiagnosticResult }
  | null;

function deviceOption(device: Device): string {
  const ip = device.ip_address ?? "no IP";
  const status = device.connection_status === "online" ? "" : ` — ${device.connection_status}`;
  return `${device.name} (${ip})${status}`;
}

export function ScenariosPage() {
  const { devices, refresh, revision } = useNetwork();
  const { toast } = useToast();

  const [library, setLibrary] = useState<ScenariosListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<ScenarioMode>("training");
  const [active, setActive] = useState<ScenarioState | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [runningTest, setRunningTest] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestResult>(null);
  const [busyAction, setBusyAction] = useState<"reveal" | "fix" | "exit" | null>(null);

  // Generic challenge test form
  const [chOp, setChOp] = useState<ChallengeOp>("casting");
  const [chSource, setChSource] = useState("phone-101");
  const [chDest, setChDest] = useState("tv-101");
  const [chHostname, setChHostname] = useState("cast.hotelnet.local");
  const [chPort, setChPort] = useState("8009");

  useEffect(() => {
    let cancelled = false;
    Promise.all([getScenarios(), getActiveScenario()])
      .then(([list, activeRes]) => {
        if (cancelled) return;
        setLibrary(list);
        setActive(activeRes.state);
        setLoadError(null);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  const phones = devices.filter((device) => device.type === "phone");
  const tvs = devices.filter((device) => device.type === "tv");
  const chSourcePool = chOp === "casting" || chOp === "discovery" ? phones : devices;
  const chDestPool = chOp === "casting" || chOp === "discovery" ? tvs : devices;
  const chNeedsDest = chOp !== "ip_config" && chOp !== "gateway" && chOp !== "dns";

  const handleChOpChange = (next: ChallengeOp) => {
    setChOp(next);
    setTestError(null);
    const nextSourcePool = next === "casting" || next === "discovery" ? phones : devices;
    const nextDestPool = next === "casting" || next === "discovery" ? tvs : devices;
    if (!nextSourcePool.some((device) => device.id === chSource)) {
      setChSource(nextSourcePool[0]?.id ?? "");
    }
    if (!nextDestPool.some((device) => device.id === chDest)) {
      setChDest(nextDestPool[0]?.id ?? "");
    }
  };

  const syncActive = async () => {
    const activeRes = await getActiveScenario();
    setActive(activeRes.state);
  };

  const runCastingTest = async (phoneId: string, tvId: string, presetId: string | null) => {
    setRunningTest(true);
    setActivePresetId(presetId);
    setTestError(null);
    try {
      const res = await runCasting(phoneId, tvId);
      setTestResult({ type: "casting", data: res });
      await syncActive();
      await refresh();
    } catch (err) {
      setTestError(errorMessage(err));
    } finally {
      setRunningTest(false);
      setActivePresetId(null);
    }
  };

  const runDiagnosticTest = async (payload: DiagnosticPayload, presetId: string | null) => {
    setRunningTest(true);
    setActivePresetId(presetId);
    setTestError(null);
    try {
      const res = await runDiagnostic(payload);
      setTestResult({ type: "diagnostic", data: res });
      await syncActive();
      await refresh();
    } catch (err) {
      setTestError(errorMessage(err));
    } finally {
      setRunningTest(false);
      setActivePresetId(null);
    }
  };

  const runPreset = async (preset: ScenarioPreset) => {
    if (preset.kind === "casting") {
      if (!preset.destination_id) return;
      await runCastingTest(preset.source_id, preset.destination_id, preset.id);
      return;
    }
    const payload: DiagnosticPayload = {
      source_id: preset.source_id,
      destination_id: preset.destination_id ?? undefined,
      operation: preset.operation as DiagnosticOperation,
      hostname: preset.hostname ?? undefined,
      port: preset.port ?? undefined,
    };
    await runDiagnosticTest(payload, preset.id);
  };

  const runChallengeTest = async () => {
    setTestError(null);
    if (!chSource) {
      setTestError("Choose a source device for the test.");
      return;
    }
    if (chOp === "casting") {
      if (!chDest) {
        setTestError("Choose a smart TV for the casting test.");
        return;
      }
      await runCastingTest(chSource, chDest, "challenge");
      return;
    }
    if (chNeedsDest && !chDest) {
      setTestError("This operation needs a destination device.");
      return;
    }
    const payload: DiagnosticPayload = {
      source_id: chSource,
      operation: chOp,
      ...(chNeedsDest && chDest ? { destination_id: chDest } : {}),
    };
    if (chOp === "dns") payload.hostname = chHostname.trim() || "cast.hotelnet.local";
    if (chOp === "port") {
      const portNumber = Number(chPort);
      if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
        setTestError("Port must be a whole number between 1 and 65535.");
        return;
      }
      payload.port = portNumber;
    }
    await runDiagnosticTest(payload, "challenge");
  };

  const handleStart = async (scenarioId: string) => {
    setStartingId(scenarioId);
    setTestResult(null);
    setTestError(null);
    try {
      const state = await executeScenario(scenarioId, mode);
      setActive(state);
      await refresh();
      toast(`Started scenario ${state.scenario.number}: ${state.scenario.title}`, "info");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setStartingId(null);
    }
  };

  const handleReveal = async () => {
    setBusyAction("reveal");
    try {
      const state = await revealScenario();
      setActive(state);
      await refresh();
      toast("Root cause and solution revealed.", "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleFix = async () => {
    setBusyAction("fix");
    setTestError(null);
    try {
      const res = await fixScenario();
      setActive(res.state);
      setTestResult({ type: "casting", data: res.verification });
      await refresh();
      toast(res.message, res.resolved ? "success" : "error");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleExit = async () => {
    setBusyAction("exit");
    try {
      await exitScenario();
      setActive(null);
      setTestResult(null);
      setTestError(null);
      await refresh();
      toast("Scenario exited. The simulated network is back to the healthy baseline.", "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const modeOptions = library?.modes ?? FALLBACK_MODES;
  const scenarios = library?.scenarios ?? [];
  const guarded = runningTest || busyAction !== null || startingId !== null;

  if (loading && !library) return <LoadingBlock label="Loading scenario library…" />;

  return (
    <div className="space-y-6">
      <PageIntro
        title="Troubleshooting scenarios"
        description="Twelve realistic hotel networking incidents. Each scenario resets the simulation, injects one fault, lets you run tests, and reveals the root cause only after you reproduce the key failing check. Then apply the correct fix and verify it."
        actions={<Pill><FlaskConical className="h-3 w-3" aria-hidden="true" /> 12 scenarios · 2 modes</Pill>}
      />

      {loadError && <Alert tone="error" title="Could not load scenarios">{loadError}</Alert>}

      {/* Active scenario player */}
      {active && (
        <section aria-label="Active scenario player" data-testid="scenario-player" className="space-y-5">
          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-4 dark:border-slate-800 dark:bg-slate-950/40 sm:px-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
                      {active.scenario.number}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{active.scenario.title}</h2>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${active.mode === "training" ? "bg-brand-50 text-brand-800 ring-brand-600/20 dark:bg-brand-950/60 dark:text-brand-200" : "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-200"}`}>
                      {active.mode === "training" ? <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> : <Target className="h-3.5 w-3.5" aria-hidden="true" />}
                      {active.mode_label}
                    </span>
                    <Pill>{active.scenario.category}</Pill>
                    <Pill>{active.scenario.difficulty}</Pill>
                    {active.resolved && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> Resolved
                      </span>
                    )}
                  </div>
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={handleExit} disabled={guarded}>
                  {busyAction === "exit" ? <Spinner className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                  Exit scenario &amp; restore baseline
                </button>
              </div>

              {/* Progress */}
              <ol className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3" aria-label="Scenario progress">
                {[
                  { label: "Reproduce the fault with tests", done: active.diagnosed, current: !active.diagnosed },
                  { label: "Reveal the root cause", done: active.root_cause_revealed, current: active.diagnosed && !active.root_cause_revealed },
                  { label: "Apply fix and verify", done: active.resolved, current: active.root_cause_revealed && !active.resolved },
                ].map((step, index) => (
                  <li key={step.label} className="flex items-center gap-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        step.done
                          ? "bg-emerald-500 text-white"
                          : step.current
                            ? "bg-brand-600 text-white"
                            : "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {step.done ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : index + 1}
                    </span>
                    <span className={`text-xs font-medium ${step.done ? "text-emerald-700 dark:text-emerald-300" : step.current ? "text-slate-900 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>
                      {step.label}
                    </span>
                    {index < 2 && <span className="hidden h-px flex-1 bg-slate-200 dark:bg-slate-700 sm:block sm:w-6" aria-hidden="true" />}
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-3 px-4 py-4 sm:px-5">
              <div>
                <p className="label">Problem reported</p>
                <p className="mt-1 max-w-4xl text-sm leading-relaxed text-slate-700 dark:text-slate-300">{active.scenario.problem}</p>
              </div>
              <div>
                <p className="label">Affected devices</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {active.scenario.affected_devices.map((device) => (
                    <span
                      key={device.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-200"
                      title={device.status_reason}
                    >
                      {device.name}
                      {device.connection_status && <StatusBadge status={device.connection_status} />}
                    </span>
                  ))}
                </div>
              </div>

              {active.mode === "training" ? (
                <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-3.5 dark:border-brand-800 dark:bg-brand-950/30">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-900 dark:text-brand-100">
                    <GraduationCap className="h-4 w-4" aria-hidden="true" /> Training hints (beginner mode)
                  </p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-brand-900/85 dark:text-brand-100/85">
                    {active.training_steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              ) : (
                <Alert tone="info" title="Technician challenge">
                  {active.challenge_note ?? "Hints are hidden. Run tests to collect evidence, then reveal the root cause."}
                </Alert>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
            {/* Tests */}
            <div className="space-y-5">
              <section className="card" aria-label="Scenario tests">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Run tests</h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {active.mode === "training"
                        ? "Guided tests for this incident. The full casting diagnostic reproduces all nine checks."
                        : "Challenge mode: choose the tool, devices and options yourself."}
                    </p>
                  </div>
                  <Stethoscope className="h-4 w-4 text-brand-600" aria-hidden="true" />
                </div>

                {active.mode === "training" ? (
                  <div className="space-y-2 p-3">
                    {active.test_presets.map((preset) => {
                      const isCasting = preset.kind === "casting";
                      const Icon = isCasting ? Cast : Stethoscope;
                      const isRunning = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => void runPreset(preset)}
                          disabled={guarded}
                          data-testid={`scenario-test-${preset.id}`}
                          className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-left transition-colors hover:border-brand-400 hover:bg-brand-50/40 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-500 dark:hover:bg-brand-950/20"
                        >
                          <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${isCasting ? "bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{preset.label}</span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-slate-500 dark:text-slate-400">{preset.description}</span>
                          </span>
                          {isRunning ? (
                            <Spinner className="mt-1 h-4 w-4 shrink-0 text-brand-600" />
                          ) : (
                            <Play className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3 p-4">
                    <div>
                      <label htmlFor="ch-op" className="label">Test tool</label>
                      <select
                        id="ch-op"
                        className="input mt-1"
                        value={chOp}
                        onChange={(event) => handleChOpChange(event.target.value as ChallengeOp)}
                        disabled={guarded}
                      >
                        <option value="casting">Casting diagnostic (full 9-step check: phone → TV)</option>
                        {DIAGNOSTIC_OPS.map((op) => (
                          <option key={op} value={op}>
                            {OPERATION_LABELS[op]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="ch-source" className="label">
                          {chOp === "casting" || chOp === "discovery" ? "Guest phone" : "Source device"}
                        </label>
                        <select
                          id="ch-source"
                          className="input mt-1"
                          value={chSource}
                          onChange={(event) => setChSource(event.target.value)}
                          disabled={guarded}
                        >
                          {chSourcePool.map((device) => (
                            <option key={device.id} value={device.id}>
                              {deviceOption(device)}
                            </option>
                          ))}
                        </select>
                      </div>
                      {chNeedsDest && (
                        <div>
                          <label htmlFor="ch-dest" className="label">
                            {chOp === "casting" || chOp === "discovery" ? "Smart TV" : "Destination device"}
                          </label>
                          <select
                            id="ch-dest"
                            className="input mt-1"
                            value={chDest}
                            onChange={(event) => setChDest(event.target.value)}
                            disabled={guarded}
                          >
                            {chDestPool.map((device) => (
                              <option key={device.id} value={device.id}>
                                {deviceOption(device)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {chOp === "dns" && (
                        <div>
                          <label htmlFor="ch-hostname" className="label">Hostname</label>
                          <input
                            id="ch-hostname"
                            className="input mt-1 font-mono"
                            value={chHostname}
                            onChange={(event) => setChHostname(event.target.value)}
                            disabled={guarded}
                            autoComplete="off"
                            spellCheck={false}
                          />
                        </div>
                      )}
                      {chOp === "port" && (
                        <div>
                          <label htmlFor="ch-port" className="label">TCP port</label>
                          <input
                            id="ch-port"
                            type="number"
                            min={1}
                            max={65535}
                            className="input mt-1 font-mono"
                            value={chPort}
                            onChange={(event) => setChPort(event.target.value)}
                            disabled={guarded}
                          />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn-primary w-full"
                      onClick={() => void runChallengeTest()}
                      disabled={guarded}
                      data-testid="challenge-run-test"
                    >
                      {runningTest && activePresetId === "challenge" ? <Spinner /> : <Play className="h-4 w-4" aria-hidden="true" />}
                      Run test
                    </button>
                    <FieldHint>
                      The full casting diagnostic is the key test. It must use the phone and TV involved in the incident
                      and reproduce the expected failing check to unlock the root cause.
                    </FieldHint>
                  </div>
                )}

                {testError && (
                  <div className="px-4 pb-4">
                    <Alert tone="error">{testError}</Alert>
                  </div>
                )}

                {/* Evidence log */}
                <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                  <p className="label">Evidence log ({active.completed_tests.length})</p>
                  {active.completed_tests.length === 0 ? (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      No tests yet. Run a test to record evidence. {active.mode === "training" ? "Start with the guided tests above." : "Pick the tools and devices you think are relevant."}
                    </p>
                  ) : (
                    <ul className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1 thin-scroll">
                      {active.completed_tests.map((test, index) => (
                        <li key={`${test.id ?? "test"}-${index}`} className="flex items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] dark:bg-slate-950/50">
                          <CheckBadge status={test.passed ? "PASS" : "FAIL"} className="mt-0.5 shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-slate-700 dark:text-slate-200">{test.title}</span>
                            <span className="mt-0.5 line-clamp-2 block leading-snug text-slate-500 dark:text-slate-400">{test.summary}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </div>

            {/* Test result */}
            <div className="min-w-0 space-y-5">
              {testResult ? (
                testResult.type === "casting" ? (
                  <CastingResultView result={testResult.data} />
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Latest test result</p>
                    <DiagnosticResultCard result={testResult.data} heading="Simulated test result" />
                  </div>
                )
              ) : (
                <div className="card flex min-h-[220px] flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                  <FlaskConical className="h-6 w-6 text-slate-400" aria-hidden="true" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">No test result yet</p>
                  <p className="max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {active.mode === "training"
                      ? "Use the guided tests on the left. Start with one or two diagnostic checks, then run the full casting diagnostic to reproduce the failing check."
                      : "Use the test tool on the left to investigate the affected devices. Try a ping, an IP inspection, or a discovery check, then run a full casting diagnostic."}
                  </p>
                </div>
              )}

              {active.diagnosed && !active.root_cause_revealed && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-4 dark:border-emerald-700 dark:bg-emerald-950/40" data-testid="reveal-panel">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Evidence collected — the failing check is reproduced</p>
                      <p className="mt-1 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
                        You ran the full casting diagnostic on the right phone and TV and reproduced the key failure. You
                        can now reveal the root cause and the correct solution.
                      </p>
                      <button type="button" className="btn-primary mt-3" onClick={() => void handleReveal()} disabled={guarded}>
                        {busyAction === "reveal" ? <Spinner /> : <Lightbulb className="h-4 w-4" aria-hidden="true" />}
                        Reveal root cause &amp; solution
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!active.diagnosed && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Root cause locked. </span>
                  Run tests until the evidence shows the failing check. The full casting diagnostic on the correct phone
                  and TV is the key test. You can also open the <span className="font-semibold">Smart-TV Casting</span>{" "}
                  or <span className="font-semibold">Troubleshooting</span> pages; their runs count here too.
                </div>
              )}
            </div>
          </div>

          {/* Revealed root cause and fix */}
          {active.root_cause_revealed && (
            <section className="space-y-4" aria-label="Root cause and solution" data-testid="root-cause-section">
              {active.resolved && (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50/80 px-4 py-3.5 dark:border-emerald-700 dark:bg-emerald-950/40">
                  <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Scenario resolved</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
                      The fault has been fixed in the simulated network and verified by a passing full casting diagnostic.
                      You can review the explanation below, try the tests again, or exit the scenario to restore the
                      healthy baseline.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
                    <Lightbulb className="h-4 w-4" aria-hidden="true" /> Root cause
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-amber-900/90 dark:text-amber-100/90">{active.root_cause}</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                    <Wrench className="h-4 w-4" aria-hidden="true" /> Correct solution
                  </h3>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-emerald-900/90 dark:text-emerald-100/90">
                    {(active.solution ?? []).map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <BookOpenCheck className="h-4 w-4 text-brand-600" aria-hidden="true" /> Learning explanation
                </h3>
                <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{active.learning}</p>
              </div>

              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                <button type="button" className="btn-primary" onClick={() => void handleFix()} disabled={guarded} data-testid="apply-fix-button">
                  {busyAction === "fix" ? <Spinner /> : <Wrench className="h-4 w-4" aria-hidden="true" />}
                  {active.resolved ? "Apply fix & verify again" : "Apply recommended fix & verify"}
                </button>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  This applies the solution to the simulated configuration, then reruns the full casting diagnostic as
                  verification. It changes nothing outside HotelNet.
                </p>
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>Completed tests: {active.completed_tests.length} · Last state updates automatically after each test.</span>
            <button type="button" className="btn-secondary btn-sm" onClick={handleExit} disabled={guarded}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Exit scenario
            </button>
          </div>
        </section>
      )}

      {/* Mode selector + library */}
      <section aria-label="Scenario library" className="space-y-4">
        <div className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="card-title">Choose a practice mode</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                The mode applies to the next scenario you start. Starting a scenario resets the simulated network to the
                healthy baseline.
              </p>
            </div>
            {active && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300">
                Starting a new scenario replaces the active one
              </span>
            )}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2" role="radiogroup" aria-label="Practice mode">
            {modeOptions.map((option) => {
              const Icon = MODE_ICONS[option.id];
              const selected = mode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setMode(option.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    selected
                      ? "border-brand-500 bg-brand-50/70 ring-2 ring-brand-500/25 dark:border-brand-400 dark:bg-brand-950/40"
                      : "border-slate-200 bg-white hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-600"
                  }`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{option.label}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{option.description}</span>
                  </span>
                  <span className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${selected ? "border-brand-600" : "border-slate-300 dark:border-slate-600"}`} aria-hidden="true">
                    {selected && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {scenarios.map((scenario: ScenarioSummary) => {
            const isActive = active?.scenario.id === scenario.id;
            const starting = startingId === scenario.id;
            return (
              <article key={scenario.id} className={`card flex flex-col p-4 ${isActive ? "ring-2 ring-brand-500/60" : ""}`} data-testid={`scenario-card-${scenario.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {scenario.number}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {scenario.category}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {scenario.difficulty}
                    </span>
                  </div>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                      <Circle className="h-2 w-2 fill-current" aria-hidden="true" /> Active
                    </span>
                  )}
                </div>
                <h3 className="mt-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">{scenario.title}</h3>
                <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{scenario.problem}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Affected:</span>
                  {scenario.affected_devices.map((device) => (
                    <span key={device.id} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {device.name}
                    </span>
                  ))}
                </div>
                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {mode === "training" ? <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> : <Target className="h-3.5 w-3.5" aria-hidden="true" />}
                    {mode === "training" ? "Guided training" : "Challenge (no hints)"}
                  </span>
                  <button
                    type="button"
                    className={isActive ? "btn-secondary btn-sm" : "btn-primary btn-sm"}
                    onClick={() => void handleStart(scenario.id)}
                    disabled={guarded}
                    aria-label={`${isActive ? "Restart" : "Start"} scenario ${scenario.number}: ${scenario.title} in ${mode} mode`}
                  >
                    {starting ? <Spinner className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                    {starting ? "Starting…" : isActive ? "Restart" : "Start scenario"}
                    {!starting && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <span>
          All scenario faults, tests, fixes and verification are simulated in memory. Exiting a scenario or starting a
          new one restores the healthy baseline network. No real device or network setting is changed.
        </span>
      </p>
    </div>
  );
}
