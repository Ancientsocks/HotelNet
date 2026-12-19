import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  MapPin,
  MessageCircleQuestion,
  Router,
  Search,
  Send,
  Stethoscope,
  Wrench,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  LEARNING_CATEGORIES,
  LEARNING_TOPICS,
  type LearningCategory,
  type LearningTopic,
} from "../lib/learningContent";
import { EmptyState, PageIntro, Pill } from "../components/ui";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Fundamentals: BookOpen,
  Addressing: MapPin,
  "Protocols & services": Send,
  "Devices & design": Router,
  Troubleshooting: Stethoscope,
};

const CATEGORY_STYLES: Record<string, string> = {
  Fundamentals: "bg-brand-50 text-brand-800 ring-brand-600/20 dark:bg-brand-950/60 dark:text-brand-300",
  Addressing: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300",
  "Protocols & services": "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-950/60 dark:text-violet-300",
  "Devices & design": "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300",
  Troubleshooting: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300",
};

function matchesTopic(topic: LearningTopic, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    topic.title,
    topic.category,
    topic.definition,
    topic.hotel_example,
    topic.why_it_matters,
    topic.interview_question,
    topic.practical_example,
  ]
    .join(" ")
    .toLowerCase();
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}

export function LearningPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<LearningCategory>("All");
  const [selectedId, setSelectedId] = useState(LEARNING_TOPICS[0].id);
  const [answerVisible, setAnswerVisible] = useState(false);

  const visibleTopics = useMemo(
    () =>
      LEARNING_TOPICS.filter(
        (topic) => (category === "All" || topic.category === category) && matchesTopic(topic, query),
      ),
    [query, category],
  );

  const activeTopic = visibleTopics.find((topic) => topic.id === selectedId) ?? visibleTopics[0] ?? null;

  useEffect(() => {
    setAnswerVisible(false);
  }, [activeTopic?.id]);

  const activeIndexAll = activeTopic ? LEARNING_TOPICS.findIndex((topic) => topic.id === activeTopic.id) : -1;
  const prevTopic = activeIndexAll > 0 ? LEARNING_TOPICS[activeIndexAll - 1] : null;
  const nextTopic = activeIndexAll >= 0 && activeIndexAll < LEARNING_TOPICS.length - 1 ? LEARNING_TOPICS[activeIndexAll + 1] : null;

  const selectTopic = (id: string) => {
    setSelectedId(id);
    setAnswerVisible(false);
  };

  const clearFilters = () => {
    setQuery("");
    setCategory("All");
  };

  const hasFilters = query.trim() !== "" || category !== "All";

  return (
    <div className="space-y-5">
      <PageIntro
        title="Networking Learning Center"
        description="Simple explanations of the networking ideas behind HotelNet. Each topic has a plain definition, a hotel example, why it matters, an interview question with a sample answer, and a practical example you can try in the simulator."
        actions={<Pill><GraduationCap className="h-3 w-3 text-brand-600" aria-hidden="true" /> {LEARNING_TOPICS.length} topics</Pill>}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* Topic navigator */}
        <aside className="card h-fit lg:sticky lg:top-20" aria-label="Topic navigator">
          <div className="border-b border-slate-200 p-4 dark:border-slate-800">
            <label htmlFor="topic-search" className="label">Search topics</label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="topic-search"
                type="search"
                className="input pl-9 pr-9"
                placeholder="e.g. VLAN, DNS, mDNS, mask…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
              {LEARNING_CATEGORIES.map((item) => {
                const count =
                  item === "All"
                    ? LEARNING_TOPICS.length
                    : LEARNING_TOPICS.filter((topic) => topic.category === item).length;
                const active = category === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(item)}
                    aria-pressed={active}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition-colors ${
                      active
                        ? "bg-brand-600 text-white ring-brand-600"
                        : "bg-white text-slate-600 ring-slate-200 hover:border-brand-300 hover:text-brand-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                    }`}
                  >
                    {item} <span className={active ? "text-white/80" : "text-slate-400"}>{count}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              Showing {visibleTopics.length} of {LEARNING_TOPICS.length} topics
            </p>
          </div>

          <nav className="max-h-[420px] space-y-1 overflow-y-auto p-2 thin-scroll lg:max-h-[calc(100vh-22rem)]" aria-label="Topics">
            {visibleTopics.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                <p>No topics match your search.</p>
                <button type="button" className="btn-secondary btn-sm mt-3" onClick={clearFilters}>
                  Clear search &amp; filters
                </button>
              </div>
            ) : (
              visibleTopics.map((topic) => {
                const Icon = CATEGORY_ICONS[topic.category] ?? BookOpen;
                const active = activeTopic?.id === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    data-testid="topic-item"
                    onClick={() => selectTopic(topic.id)}
                    aria-current={active ? "true" : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      active
                        ? "bg-brand-50 text-brand-900 dark:bg-brand-950/60 dark:text-brand-100"
                        : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
                        active
                          ? "bg-brand-600 text-white"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {LEARNING_TOPICS.findIndex((item) => item.id === topic.id) + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{topic.title}</span>
                      <span className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {topic.category}
                      </span>
                    </span>
                    {active && <span className="text-[10px] font-semibold text-brand-600 dark:text-brand-300">Viewing</span>}
                  </button>
                );
              })
            )}
          </nav>
        </aside>

        {/* Article */}
        <div className="min-w-0">
          {activeTopic ? (
            <article className="card overflow-hidden" aria-label={activeTopic.title}>
              <header className="border-b border-slate-200 bg-slate-50/70 px-5 py-5 dark:border-slate-800 dark:bg-slate-950/40 sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${CATEGORY_STYLES[activeTopic.category] ?? ""}`}>
                    {activeTopic.category}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Topic {activeIndexAll + 1} of {LEARNING_TOPICS.length}
                  </span>
                </div>
                <h2 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl" data-testid="learning-topic-title">
                  {activeTopic.title}
                </h2>
                <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">{activeTopic.definition}</p>
              </header>

              <div className="space-y-4 p-5 sm:p-6">
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <Building2 className="h-4 w-4 text-brand-600" aria-hidden="true" /> Real hotel example
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{activeTopic.hotel_example}</p>
                  </section>
                  <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <Lightbulb className="h-4 w-4 text-amber-500" aria-hidden="true" /> Why it matters
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{activeTopic.why_it_matters}</p>
                  </section>
                </div>

                <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <Wrench className="h-4 w-4 text-brand-600" aria-hidden="true" /> Practical example in HotelNet
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{activeTopic.practical_example}</p>
                </section>

                <section className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 dark:border-brand-800 dark:bg-brand-950/30">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-brand-900 dark:text-brand-100">
                    <MessageCircleQuestion className="h-4 w-4" aria-hidden="true" /> Interview question
                  </h3>
                  <p className="mt-2 flex items-start gap-2 text-sm font-medium leading-relaxed text-brand-950 dark:text-brand-50">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />
                    <span>{activeTopic.interview_question}</span>
                  </p>
                  <button
                    type="button"
                    className="btn-secondary btn-sm mt-3"
                    onClick={() => setAnswerVisible((value) => !value)}
                    aria-expanded={answerVisible}
                  >
                    {answerVisible ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                    {answerVisible ? "Hide sample answer" : "Show sample answer"}
                  </button>
                  {answerVisible && (
                    <div className="mt-3 rounded-lg border border-brand-200 bg-white/80 px-3.5 py-3 text-sm leading-relaxed text-slate-700 dark:border-brand-800 dark:bg-slate-900/70 dark:text-slate-200" data-testid="sample-answer">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Sample answer (simple English)</p>
                      <p className="mt-1.5">{activeTopic.interview_answer}</p>
                    </div>
                  )}
                </section>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => prevTopic && selectTopic(prevTopic.id)}
                    disabled={!prevTopic}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    {prevTopic ? prevTopic.title : "First topic"}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => nextTopic && selectTopic(nextTopic.id)}
                    disabled={!nextTopic}
                  >
                    {nextTopic ? nextTopic.title : "Last topic"}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ) : (
            <section className="card">
              <EmptyState
                icon={<Search className="h-7 w-7" />}
                title="No topics match your search"
                description="Try a shorter word such as VLAN, DNS, mask or router, or clear the search and category filters to see all 21 topics."
                action={
                  hasFilters ? (
                    <button type="button" className="btn-primary btn-sm" onClick={clearFilters}>
                      Clear search &amp; filters
                    </button>
                  ) : undefined
                }
              />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
