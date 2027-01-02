import {useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Lock,
  Play,
  XCircle,
} from 'lucide-react';
import {
  CASE_FILES,
  SKILL_DRILLS,
  type CoachFeedback,
  type TrackId,
} from '../data/practiceData';
import type {ThemeMode} from '../hooks/useTheme';
import {
  analyzeSqlError,
  type SmartErrorDiagnostic,
} from '../lib/sqlErrorAnalyzer';
import {Ds4AllLogo} from './Ds4AllLogo';
import {ThemeToggle} from './ThemeToggle';

export type WorkspaceSection = 'cases' | 'drills';

type ActiveHintPanel = 0 | 1 | 2 | 3 | 'solution';

interface WorkspaceOverlayProps {
  initialSection: WorkspaceSection;
  initialCaseId: string;
  initialTrackFilter: TrackId | 'all';
  solvedCaseIds: string[];
  solvedDrillIds: string[];
  openedHints: Record<string, 1 | 2 | 3>;
  wrongAttempts: Record<string, number>;
  lastAttempts: Record<string, string>;
  needsReviewIds: string[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSolveCase: (caseId: string) => void;
  onSolveDrill: (drillId: string) => void;
  onRecordHint: (itemId: string, step: 1 | 2 | 3) => void;
  onRecordWrongAttempt: (itemId: string, normalizedCode: string) => void;
  onMarkNeedsReview: (itemId: string) => void;
  onClearNeedsReview: (itemId: string) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function WorkspaceOverlay({
  initialSection,
  initialCaseId,
  initialTrackFilter,
  solvedCaseIds,
  solvedDrillIds,
  openedHints,
  wrongAttempts,
  lastAttempts,
  needsReviewIds,
  theme,
  onToggleTheme,
  onSolveCase,
  onSolveDrill,
  onRecordHint,
  onRecordWrongAttempt,
  onMarkNeedsReview,
  onClearNeedsReview,
  onResetProgress,
  onClose,
}: WorkspaceOverlayProps) {
  const [section, setSection] = useState<WorkspaceSection>(initialSection);
  const [activeCaseId, setActiveCaseId] = useState(initialCaseId);
  const [activeDrillId, setActiveDrillId] = useState(() => {
    if (initialTrackFilter === 'all') return SKILL_DRILLS[0].id;
    return (
      SKILL_DRILLS.find((d) => d.track === initialTrackFilter)?.id ??
      SKILL_DRILLS[0].id
    );
  });

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [conceptOpen, setConceptOpen] = useState(false);
  const [activePanel, setActivePanel] = useState<ActiveHintPanel>(0);
  const [revealedInSession, setRevealedInSession] = useState<
    Record<string, boolean>
  >({});
  const [feedback, setFeedback] = useState<CoachFeedback | null>(null);
  const [smartDiagnostics, setSmartDiagnostics] = useState<
    SmartErrorDiagnostic[]
  >([]);
  const [repeatNotice, setRepeatNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const activeCase =
    CASE_FILES.find((item) => item.id === activeCaseId) ?? CASE_FILES[0];
  const activeDrill =
    SKILL_DRILLS.find((item) => item.id === activeDrillId) ?? SKILL_DRILLS[0];

  const activeItem = section === 'cases' ? activeCase : activeDrill;
  const currentKey = activeItem.id;
  const currentCode = drafts[currentKey] ?? activeItem.starterCode;
  const attemptCount = wrongAttempts[currentKey] ?? 0;
  const isCurrentNeedsReview = needsReviewIds.includes(currentKey);
  const isSqlItem = section === 'cases' || activeDrill.language === 'SQL';

  function selectItem() {
    setFeedback(null);
    setSmartDiagnostics([]);
    setRepeatNotice(null);
    setActivePanel(0);
    setConceptOpen(false);
  }

  function handleToggleHint(step: 1 | 2 | 3) {
    if (attemptCount < step) return;
    if (activePanel === step) {
      setActivePanel(0);
      return;
    }
    setActivePanel(step);
    onRecordHint(currentKey, step);
  }

  function handleToggleSolution() {
    if (attemptCount < 3) return;
    if (activePanel === 'solution') {
      setActivePanel(0);
      return;
    }
    setActivePanel('solution');
    setRevealedInSession((prev) => ({...prev, [currentKey]: true}));
    onMarkNeedsReview(currentKey);
  }

  function handleRun() {
    const normalized = currentCode.trim().replace(/\r\n/g, '\n');
    setRepeatNotice(null);

    if (!normalized) {
      setSmartDiagnostics([]);
      setFeedback({
        passed: false,
        headline: 'Editor is empty',
        message:
          'Write your query or code before running. Empty submissions do not count toward your attempt counter.',
        matchedNotes: [],
        missingNotes: [],
      });
      return;
    }

    const coachResult = activeItem.coach(currentCode);
    setFeedback(coachResult);

    if (coachResult.passed) {
      setSmartDiagnostics([]);
      if (section === 'cases') onSolveCase(activeCase.id);
      else onSolveDrill(activeDrill.id);

      if (!revealedInSession[currentKey]) {
        onClearNeedsReview(currentKey);
      }
      return;
    }

    if (isSqlItem) {
      setSmartDiagnostics(
        analyzeSqlError(currentCode, {
          itemId: currentKey,
          knownColumns: activeItem.knownColumns,
          expectedRowCount: activeItem.expectedRowCount,
        }),
      );
    } else {
      setSmartDiagnostics([]);
    }

    if (normalized === (lastAttempts[currentKey] ?? '')) {
      setRepeatNotice(
        'Same submission as your last attempt — modify your query before running again to count as a new try.',
      );
      return;
    }

    onRecordWrongAttempt(currentKey, normalized);
  }

  function loadSolutionIntoEditor() {
    setDrafts((prev) => ({
      ...prev,
      [currentKey]: activeItem.hintLadder.solution,
    }));
    setRevealedInSession((prev) => ({...prev, [currentKey]: true}));
    onMarkNeedsReview(currentKey);
    setFeedback(null);
    setSmartDiagnostics([]);
    setRepeatNotice(null);
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      {/* Workspace header with Sun/Moon toggle */}
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-[#FAF9F6]/95 backdrop-blur-sm dark:border-[#1E293B] dark:bg-[#0B1120]/95">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-[#475569] transition-colors hover:text-[#0F172A] whitespace-nowrap dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Home</span>
            </button>
            <span
              className="hidden h-4 w-px bg-[#CBD5E1] sm:block dark:bg-[#1E293B]"
              aria-hidden="true"
            />
            <div className="hidden sm:block">
              <Ds4AllLogo heightClass="h-8" />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              role="tablist"
              aria-label="Workspace mode"
              className="flex items-center rounded-md border border-[#E2E8F0] bg-white p-0.5 dark:border-[#1E293B] dark:bg-[#111827]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={section === 'cases'}
                onClick={() => {
                  setSection('cases');
                  selectItem();
                }}
                className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  section === 'cases'
                    ? 'bg-[#0F172A] text-white dark:bg-[#3B82F6] dark:text-white'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Challenges
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={section === 'drills'}
                onClick={() => {
                  setSection('drills');
                  selectItem();
                }}
                className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  section === 'drills'
                    ? 'bg-[#0F172A] text-white dark:bg-[#3B82F6] dark:text-white'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Skill Drills
              </button>
            </div>

            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1200px] grid-cols-1 gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[268px_minmax(0,1fr)]">
        {/* Sidebar index */}
        <aside className="space-y-4">
          <div className="space-y-1">
            <p className="px-3 pb-2 font-mono text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {section === 'cases' ? 'Challenges' : 'Skill Drills'}
            </p>

            {section === 'cases'
              ? CASE_FILES.map((item) => {
                  const selected = item.id === activeCase.id;
                  const solved = solvedCaseIds.includes(item.id);
                  const needsReview = needsReviewIds.includes(item.id);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveCaseId(item.id);
                        selectItem();
                      }}
                      className={`flex w-full items-start justify-between gap-2 rounded-md border px-3 py-2.5 text-left text-[13px] transition-colors ${
                        selected
                          ? 'border-[#3B82F6]/60 bg-white font-semibold text-[#0F172A] dark:border-[#3B82F6]/60 dark:bg-[#111827] dark:text-[#F8FAFC]'
                          : 'border-transparent text-[#475569] hover:border-[#E2E8F0] hover:bg-white dark:text-[#94A3B8] dark:hover:border-[#1E293B] dark:hover:bg-[#111827]'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{item.title}</span>
                        {needsReview && (
                          <span className="mt-0.5 block font-mono text-[10.5px] font-normal text-[#B45309] dark:text-[#FBBF24]">
                            Needs Review
                          </span>
                        )}
                      </span>
                      {solved && (
                        <Check
                          aria-label="Completed"
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]"
                        />
                      )}
                    </button>
                  );
                })
              : SKILL_DRILLS.map((drill) => {
                  const selected = drill.id === activeDrill.id;
                  const solved = solvedDrillIds.includes(drill.id);
                  const needsReview = needsReviewIds.includes(drill.id);

                  return (
                    <button
                      key={drill.id}
                      type="button"
                      onClick={() => {
                        setActiveDrillId(drill.id);
                        selectItem();
                      }}
                      className={`flex w-full items-start justify-between gap-2 rounded-md border px-3 py-2.5 text-left text-[13px] transition-colors ${
                        selected
                          ? 'border-[#3B82F6]/60 bg-white font-semibold text-[#0F172A] dark:border-[#3B82F6]/60 dark:bg-[#111827] dark:text-[#F8FAFC]'
                          : 'border-transparent text-[#475569] hover:border-[#E2E8F0] hover:bg-white dark:text-[#94A3B8] dark:hover:border-[#1E293B] dark:hover:bg-[#111827]'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{drill.title}</span>
                        <span className="block font-mono text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                          {drill.language} · {drill.estimatedTime}
                          {needsReview && (
                            <span className="text-[#B45309] dark:text-[#FBBF24]">
                              {' '}
                              · Needs Review
                            </span>
                          )}
                        </span>
                      </span>
                      {solved && (
                        <Check
                          aria-label="Completed"
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]"
                        />
                      )}
                    </button>
                  );
                })}
          </div>

          <div className="border-t border-[#E2E8F0] px-3 pt-4 dark:border-[#1E293B]">
            <p className="font-mono text-[11px] text-[#64748B] tabular-nums dark:text-[#94A3B8]">
              {solvedCaseIds.length}/{CASE_FILES.length} cases ·{' '}
              {solvedDrillIds.length}/{SKILL_DRILLS.length} drills
            </p>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="mt-2.5 text-xs font-medium text-[#64748B] transition-colors hover:text-[#B91C1C] dark:text-[#94A3B8] dark:hover:text-[#F87171]"
              >
                Reset progress
              </button>
            ) : (
              <div className="mt-2.5 flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setActivePanel(0);
                    setRevealedInSession({});
                    setFeedback(null);
                    setSmartDiagnostics([]);
                    setRepeatNotice(null);
                    setDrafts({});
                    setConfirmReset(false);
                  }}
                  className="rounded border border-[#DC2626] bg-[#DC2626] px-2.5 py-1 font-semibold text-white transition-colors hover:bg-[#B91C1C]"
                >
                  Confirm reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Main teaching & editor card */}
        <section className="space-y-6 rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_6px_20px_-14px_rgba(15,23,42,0.08)] sm:p-8 dark:border-[#1E293B] dark:bg-[#111827] dark:shadow-none">
          {/* Header */}
          <div className="border-b border-[#E2E8F0] pb-5 dark:border-[#1E293B]">
            <p className="font-mono text-[11px] font-medium text-[#3B82F6]">
              {section === 'cases'
                ? `${activeCase.trackLabel} · ${activeCase.difficulty}`
                : `${activeDrill.trackLabel} · ${activeDrill.language}`}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {activeItem.title}
            </h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              {section === 'cases' ? activeCase.brief : activeDrill.prompt}
            </p>
          </div>

          {/* Sample table for Challenges */}
          {section === 'cases' && (
            <div className="overflow-x-auto rounded-md border border-[#E2E8F0] dark:border-[#1E293B]">
              <div className="border-b border-[#E2E8F0] bg-[#FAF9F6] px-4 py-2 font-mono text-[11px] text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                {activeCase.schemaSummary}
              </div>
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-white text-[#64748B] dark:border-[#1E293B] dark:bg-[#111827] dark:text-[#94A3B8]">
                    {activeCase.sampleSchemaRows.headers.map((header) => (
                      <th key={header} className="px-4 py-2 font-medium">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[#0F172A] dark:divide-[#1E293B] dark:text-[#E2E8F0]">
                  {activeCase.sampleSchemaRows.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-4 py-2 tabular-nums whitespace-nowrap"
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 1. Concept Guide (Learn First) */}
          <div className="rounded-md border border-[#E2E8F0] bg-[#FAF9F6] dark:border-[#1E293B] dark:bg-[#0B1120]">
            <button
              type="button"
              onClick={() => setConceptOpen((prev) => !prev)}
              aria-expanded={conceptOpen}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] rounded-md"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <BookOpen className="h-4 w-4 text-[#3B82F6]" strokeWidth={1.75} />
                <span>Concept Guide: {activeItem.conceptGuide.title}</span>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                <span>{conceptOpen ? 'Hide' : 'Show Concept Guide'}</span>
                {conceptOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </span>
            </button>

            {conceptOpen && (
              <div className="space-y-4 border-t border-[#E2E8F0] px-4 py-4 dark:border-[#1E293B]">
                <div>
                  <p className="font-mono text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    The Idea
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[#0F172A] dark:text-[#E2E8F0]">
                    {activeItem.conceptGuide.idea}
                  </p>
                </div>

                <div>
                  <p className="font-mono text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Syntax Blueprint
                  </p>
                  <pre className="mt-1.5 overflow-x-auto rounded border border-[#E2E8F0] bg-white px-3.5 py-3 font-mono text-[12px] leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#111827] dark:text-[#E2E8F0]">
                    <code>{activeItem.conceptGuide.blueprint}</code>
                  </pre>
                </div>

                <div className="flex items-start gap-2 text-[13px] leading-snug text-[#475569] dark:text-[#94A3B8]">
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309] dark:text-[#FBBF24]"
                    strokeWidth={1.75}
                  />
                  <p>
                    <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      Common trap:{' '}
                    </span>
                    {activeItem.conceptGuide.commonTrap}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* 2. Code editor */}
          <div>
            <textarea
              value={currentCode}
              onChange={(e) =>
                setDrafts((prev) => ({
                  ...prev,
                  [currentKey]: e.target.value,
                }))
              }
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleRun();
                }
              }}
              spellCheck={false}
              aria-label="Query editor"
              className="min-h-[190px] w-full resize-y rounded-md border border-[#E2E8F0] bg-[#FAF9F6] p-4 font-mono text-[13px] leading-relaxed text-[#0F172A] focus:border-[#3B82F6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/20 dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:focus:bg-[#0F172A]"
            />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Cmd/Ctrl + Enter to run
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setDrafts((prev) => ({
                      ...prev,
                      [currentKey]: activeItem.starterCode,
                    }));
                    setFeedback(null);
                    setSmartDiagnostics([]);
                    setRepeatNotice(null);
                  }}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-[#475569] transition-colors hover:bg-[#FAF9F6] dark:border-[#1E293B] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]/60 dark:hover:text-[#F8FAFC]"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleRun}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Run query</span>
                </button>
              </div>
            </div>
          </div>

          {/* 3. Query Coach feedback box */}
          {feedback && (
            <div
              aria-live="polite"
              className={`rounded-md border p-5 ${
                feedback.passed
                  ? 'border-[#BFDBFE] bg-[#EFF6FF] dark:border-[#1E3A8A] dark:bg-[#172554]/40'
                  : 'border-[#FDE68A] bg-[#FFFBEB] dark:border-[#78350F] dark:bg-[#451A03]/30'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {feedback.passed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309] dark:text-[#FBBF24]" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    Query Coach
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {feedback.headline}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                    {feedback.message}
                  </p>
                  {repeatNotice && (
                    <p className="mt-2 font-mono text-[11px] text-[#B45309] dark:text-[#FBBF24]">
                      {repeatNotice}
                    </p>
                  )}
                </div>
              </div>

              {!feedback.passed && smartDiagnostics.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-[#FDE68A]/80 pt-3.5 dark:border-[#78350F]/80">
                  <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wide text-[#92400E] dark:text-[#FBBF24]">
                    Smart Error Feedback
                  </p>
                  <ul className="space-y-2">
                    {smartDiagnostics.map((diag, idx) => (
                      <li
                        key={`${diag.kind}-${idx}`}
                        className="rounded border border-[#FDE68A] bg-white px-3 py-2 text-xs dark:border-[#78350F] dark:bg-[#111827]"
                      >
                        <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {diag.label}
                        </p>
                        <p className="mt-0.5 leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                          {diag.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(feedback.matchedNotes.length > 0 ||
                feedback.missingNotes.length > 0) && (
                <ul className="mt-4 space-y-1.5 border-t border-[#CBD5E1]/70 pt-3.5 text-xs dark:border-[#1E293B]">
                  {feedback.matchedNotes.map((note) => (
                    <li
                      key={note}
                      className="flex items-start gap-2 text-[#0F172A] dark:text-[#E2E8F0]"
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                      <span>{note}</span>
                    </li>
                  ))}
                  {feedback.missingNotes.map((note) => (
                    <li
                      key={note}
                      className="flex items-start gap-2 text-[#475569] dark:text-[#CBD5E1]"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-0.5 font-mono text-[11px] font-semibold text-[#B45309] dark:text-[#FBBF24]"
                      >
                        &gt;
                      </span>
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Why This Works card when solved */}
              {feedback.passed && (
                <div className="mt-4 rounded border border-[#E2E8F0] bg-white p-4 dark:border-[#1E293B] dark:bg-[#111827]">
                  <p className="font-mono text-[11px] font-semibold text-[#3B82F6]">
                    Why This Works
                  </p>
                  <p className="mt-1.5 font-mono text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                    {activeItem.rowFlow}
                  </p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                    {activeItem.whyThisWorks}
                  </p>

                  {section === 'cases' && (
                    <div className="mt-4 overflow-x-auto rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                      <table className="w-full text-left font-mono text-xs">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] bg-[#FAF9F6] text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                            {activeCase.resultHeaders.map((header) => (
                              <th key={header} className="px-3.5 py-2 font-medium">
                                {header}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] text-[#0F172A] dark:divide-[#1E293B] dark:text-[#E2E8F0]">
                          {activeCase.resultRows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((val, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="px-3.5 py-2 tabular-nums whitespace-nowrap"
                                >
                                  {val}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. 3-Try Attempt Gate + Progressive Hint Ladder */}
          <div className="border-t border-[#E2E8F0] pt-5 dark:border-[#1E293B]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <Lightbulb className="h-3.5 w-3.5 text-[#3B82F6]" strokeWidth={1.75} />
                <span>Hints &amp; Solution</span>
                <span className="font-mono text-[11px] font-normal text-[#64748B] tabular-nums dark:text-[#94A3B8]">
                  · {attemptCount} {attemptCount === 1 ? 'try' : 'tries'}
                </span>
                {isCurrentNeedsReview && (
                  <span className="font-mono text-[10.5px] font-normal text-[#B45309] dark:text-[#FBBF24]">
                    · Needs Review
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  {step: 1 as const, label: 'Hint 1'},
                  {step: 2 as const, label: 'Hint 2'},
                  {step: 3 as const, label: 'Hint 3'},
                ].map((opt) => {
                  const unlocked = attemptCount >= opt.step;
                  const active = activePanel === opt.step;
                  const viewed = (openedHints[currentKey] ?? 0) >= opt.step;
                  return (
                    <button
                      key={opt.step}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleToggleHint(opt.step)}
                      title={
                        unlocked
                          ? undefined
                          : `Submit ${opt.step} wrong ${opt.step === 1 ? 'attempt' : 'attempts'} to unlock ${opt.label}`
                      }
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        !unlocked
                          ? 'cursor-not-allowed border-[#E2E8F0] bg-[#FAF9F6] text-[#94A3B8] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#475569]'
                          : active
                            ? 'border-[#3B82F6] bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#172554]/50 dark:text-[#93C5FD]'
                            : viewed
                              ? 'border-[#BFDBFE] bg-white text-[#0F172A] hover:border-[#3B82F6] dark:border-[#1E3A8A] dark:bg-[#0B1120] dark:text-[#E2E8F0]'
                              : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#0F172A]/40 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#94A3B8] dark:hover:border-[#3B82F6]/50 dark:hover:text-[#F8FAFC]'
                      }`}
                    >
                      {!unlocked && <Lock className="h-3 w-3 shrink-0" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={attemptCount < 3}
                  onClick={handleToggleSolution}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    attemptCount < 3
                      ? 'cursor-not-allowed border-[#E2E8F0] bg-[#FAF9F6] text-[#94A3B8] tabular-nums dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#475569]'
                      : activePanel === 'solution'
                        ? 'border-[#B45309] bg-[#FFFBEB] text-[#92400E] dark:border-[#FBBF24]/60 dark:bg-[#451A03]/40 dark:text-[#FDE68A]'
                        : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#B45309]/50 hover:text-[#92400E] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#94A3B8] dark:hover:border-[#FBBF24]/50 dark:hover:text-[#FBBF24]'
                  }`}
                >
                  {attemptCount < 3 && <Lock className="h-3 w-3 shrink-0" />}
                  <span>
                    {attemptCount < 3
                      ? `Reveal Solution (${Math.min(attemptCount, 3)}/3 tries)`
                      : 'Reveal Solution'}
                  </span>
                </button>
              </div>
            </div>

            {attemptCount === 0 && activePanel === 0 && (
              <p className="mt-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                Submit your first attempt to unlock Hint 1.
              </p>
            )}

            {activePanel === 1 && (
              <div className="mt-4 rounded-md border border-[#E2E8F0] bg-[#FAF9F6] px-4 py-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]">
                <p className="font-mono text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Hint 1 · Directional Nudge
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#0F172A] dark:text-[#E2E8F0]">
                  {activeItem.hintLadder.conceptClue}
                </p>
              </div>
            )}

            {activePanel === 2 && (
              <div className="mt-4 rounded-md border border-[#E2E8F0] bg-[#FAF9F6] px-4 py-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]">
                <p className="font-mono text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Hint 2 · Key Clause / Method
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#0F172A] dark:text-[#E2E8F0]">
                  {activeItem.hintLadder.clauseHint}
                </p>
              </div>
            )}

            {activePanel === 3 && (
              <div className="mt-4 rounded-md border border-[#E2E8F0] bg-[#FAF9F6] px-4 py-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]">
                <p className="font-mono text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Hint 3 · Structural Guidance
                </p>
                <pre className="mt-2 overflow-x-auto rounded border border-[#E2E8F0] bg-white px-3.5 py-3 font-mono text-[12.5px] leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#111827] dark:text-[#E2E8F0]">
                  <code>{activeItem.hintLadder.skeleton}</code>
                </pre>
              </div>
            )}

            {activePanel === 'solution' && (
              <div className="mt-4 space-y-4 rounded-md border border-[#FDE68A] bg-[#FFFBEB]/60 px-4 py-4 dark:border-[#78350F] dark:bg-[#451A03]/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] font-medium text-[#92400E] dark:text-[#FBBF24]">
                      Solution &amp; Line-by-Line Walkthrough · Marked Needs Review
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadSolutionIntoEditor}
                    className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#3B82F6] hover:text-[#3B82F6] dark:border-[#1E293B] dark:bg-[#111827] dark:text-[#F8FAFC] dark:hover:border-[#3B82F6]"
                  >
                    Load into editor
                  </button>
                </div>

                <pre className="overflow-x-auto rounded border border-[#E2E8F0] bg-white px-3.5 py-3 font-mono text-[12.5px] leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#111827] dark:text-[#E2E8F0]">
                  <code>{activeItem.hintLadder.solution}</code>
                </pre>

                <ol className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0] bg-white dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#111827]">
                  {activeItem.hintLadder.walkthrough.map((step, idx) => (
                    <li
                      key={idx}
                      className="grid grid-cols-1 gap-1.5 px-3.5 py-2.5 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)] sm:gap-4"
                    >
                      <code className="font-mono text-[12px] font-medium text-[#3B82F6] break-words">
                        {step.line}
                      </code>
                      <span className="text-[13px] leading-snug text-[#475569] dark:text-[#CBD5E1]">
                        {step.explanation}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
