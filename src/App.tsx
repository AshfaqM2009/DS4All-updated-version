import {useEffect, useState} from 'react';
import {
  Activity,
  GitMerge,
  Layers,
  ListFilter,
  Sparkles,
} from 'lucide-react';
import {CASE_FILES, type TrackId} from './data/practiceData';
import {useTheme} from './hooks/useTheme';
import {
  STORAGE_KEYS,
  readHintMap,
  readNumberMap,
  readStringArray,
  readStringMap,
  safeRemoveItem,
  safeSetItem,
} from './lib/storage';
import {Ds4AllLogo} from './components/Ds4AllLogo';
import {TerminalPreview} from './components/TerminalPreview';
import {ThemeToggle} from './components/ThemeToggle';
import {
  WorkspaceOverlay,
  type WorkspaceSection,
} from './components/WorkspaceOverlay';

interface PracticeArea {
  id: TrackId;
  title: string;
  description: string;
  icon: typeof Activity;
  section: WorkspaceSection;
  linkedCaseId: string;
}

const PRACTICE_AREAS: PracticeArea[] = [
  {
    id: 'anomalies',
    title: 'Spot Anomalies',
    description: 'Identify outliers and sudden spikes',
    icon: Activity,
    section: 'cases',
    linkedCaseId: 'case-01',
  },
  {
    id: 'joins',
    title: 'Master Joins',
    description: 'Link multi-table datasets cleanly',
    icon: GitMerge,
    section: 'drills',
    linkedCaseId: 'case-02',
  },
  {
    id: 'python',
    title: 'Clean Data',
    description: 'Fix missing and null values',
    icon: Sparkles,
    section: 'drills',
    linkedCaseId: 'case-01',
  },
  {
    id: 'windows',
    title: 'Window Functions',
    description: 'Rank rows and analyze trends',
    icon: Layers,
    section: 'cases',
    linkedCaseId: 'case-04',
  },
  {
    id: 'aggregations',
    title: 'Analyze Logs',
    description: 'Parse raw technical datasets',
    icon: ListFilter,
    section: 'cases',
    linkedCaseId: 'case-03',
  },
];

const METRICS = [
  {value: '15+', label: 'Cases Solved'},
  {value: '75+', label: 'Drills Completed'},
  {value: '30+', label: 'Tables Investigated'},
  {value: '200+', label: 'Errors Found'},
  {value: '1,000+', label: 'Mastery Points'},
];

export default function App() {
  const {theme, toggleTheme} = useTheme();
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [workspaceSection, setWorkspaceSection] =
    useState<WorkspaceSection>('cases');
  const [workspaceCaseId, setWorkspaceCaseId] = useState(CASE_FILES[0].id);
  const [workspaceTrack, setWorkspaceTrack] = useState<TrackId | 'all'>('all');

  const [solvedCaseIds, setSolvedCaseIds] = useState<string[]>([]);
  const [solvedDrillIds, setSolvedDrillIds] = useState<string[]>([]);
  const [openedHints, setOpenedHints] = useState<Record<string, 1 | 2 | 3>>({});
  const [wrongAttempts, setWrongAttempts] = useState<Record<string, number>>({});
  const [lastAttempts, setLastAttempts] = useState<Record<string, string>>({});
  const [needsReviewIds, setNeedsReviewIds] = useState<string[]>([]);

  useEffect(() => {
    setSolvedCaseIds(readStringArray(STORAGE_KEYS.solvedCases));
    setSolvedDrillIds(readStringArray(STORAGE_KEYS.solvedDrills));
    setOpenedHints(readHintMap(STORAGE_KEYS.openedHints));
    setWrongAttempts(readNumberMap(STORAGE_KEYS.wrongAttempts));
    setLastAttempts(readStringMap(STORAGE_KEYS.lastAttempts));
    setNeedsReviewIds(readStringArray(STORAGE_KEYS.needsReview));
  }, []);

  function handleSolveCase(caseId: string) {
    setSolvedCaseIds((prev) => {
      if (prev.includes(caseId)) return prev;
      const next = [...prev, caseId];
      safeSetItem(STORAGE_KEYS.solvedCases, JSON.stringify(next));
      return next;
    });
  }

  function handleSolveDrill(drillId: string) {
    setSolvedDrillIds((prev) => {
      if (prev.includes(drillId)) return prev;
      const next = [...prev, drillId];
      safeSetItem(STORAGE_KEYS.solvedDrills, JSON.stringify(next));
      return next;
    });
  }

  function handleRecordHint(itemId: string, step: 1 | 2 | 3) {
    setOpenedHints((prev) => {
      const existing = prev[itemId] ?? 0;
      if (existing >= step) return prev;
      const next: Record<string, 1 | 2 | 3> = {...prev, [itemId]: step};
      safeSetItem(STORAGE_KEYS.openedHints, JSON.stringify(next));
      return next;
    });
  }

  function handleRecordWrongAttempt(itemId: string, normalizedCode: string) {
    setWrongAttempts((prev) => {
      const next = {...prev, [itemId]: (prev[itemId] ?? 0) + 1};
      safeSetItem(STORAGE_KEYS.wrongAttempts, JSON.stringify(next));
      return next;
    });
    setLastAttempts((prev) => {
      const next = {...prev, [itemId]: normalizedCode};
      safeSetItem(STORAGE_KEYS.lastAttempts, JSON.stringify(next));
      return next;
    });
  }

  function handleMarkNeedsReview(itemId: string) {
    setNeedsReviewIds((prev) => {
      if (prev.includes(itemId)) return prev;
      const next = [...prev, itemId];
      safeSetItem(STORAGE_KEYS.needsReview, JSON.stringify(next));
      return next;
    });
  }

  function handleClearNeedsReview(itemId: string) {
    setNeedsReviewIds((prev) => {
      if (!prev.includes(itemId)) return prev;
      const next = prev.filter((id) => id !== itemId);
      safeSetItem(STORAGE_KEYS.needsReview, JSON.stringify(next));
      return next;
    });
  }

  function handleResetProgress() {
    safeRemoveItem(STORAGE_KEYS.solvedCases);
    safeRemoveItem(STORAGE_KEYS.solvedDrills);
    safeRemoveItem(STORAGE_KEYS.openedHints);
    safeRemoveItem(STORAGE_KEYS.wrongAttempts);
    safeRemoveItem(STORAGE_KEYS.lastAttempts);
    safeRemoveItem(STORAGE_KEYS.needsReview);
    setSolvedCaseIds([]);
    setSolvedDrillIds([]);
    setOpenedHints({});
    setWrongAttempts({});
    setLastAttempts({});
    setNeedsReviewIds([]);
  }

  function openWorkspace(
    section: WorkspaceSection,
    caseId = CASE_FILES[0].id,
    track: TrackId | 'all' = 'all',
  ) {
    setWorkspaceSection(section);
    setWorkspaceCaseId(caseId);
    setWorkspaceTrack(track);
    setWorkspaceOpen(true);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }

  if (workspaceOpen) {
    return (
      <WorkspaceOverlay
        initialSection={workspaceSection}
        initialCaseId={workspaceCaseId}
        initialTrackFilter={workspaceTrack}
        solvedCaseIds={solvedCaseIds}
        solvedDrillIds={solvedDrillIds}
        openedHints={openedHints}
        wrongAttempts={wrongAttempts}
        lastAttempts={lastAttempts}
        needsReviewIds={needsReviewIds}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSolveCase={handleSolveCase}
        onSolveDrill={handleSolveDrill}
        onRecordHint={handleRecordHint}
        onRecordWrongAttempt={handleRecordWrongAttempt}
        onMarkNeedsReview={handleMarkNeedsReview}
        onClearNeedsReview={handleClearNeedsReview}
        onResetProgress={handleResetProgress}
        onClose={() => setWorkspaceOpen(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      {/* Minimal single-row header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#FAF9F6]/95 backdrop-blur-sm dark:border-[#1E293B] dark:bg-[#0B1120]/95">
        <div className="mx-auto flex h-[76px] max-w-[1200px] items-center justify-between gap-6 px-5 sm:px-8">
          <a
            href="#top"
            aria-label="DS4All Home"
            className="flex shrink-0 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] dark:focus-visible:ring-offset-[#0B1120]"
          >
            <Ds4AllLogo heightClass="h-10 sm:h-11" />
          </a>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-4 sm:gap-7"
          >
            <button
              type="button"
              onClick={() => openWorkspace('cases', 'case-01')}
              className="hidden text-sm font-medium text-[#475569] transition-colors hover:text-[#0F172A] sm:inline whitespace-nowrap shrink-0 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
            >
              Challenges
            </button>
            <a
              href="#skill-tracks"
              className="hidden text-sm font-medium text-[#475569] transition-colors hover:text-[#0F172A] sm:inline whitespace-nowrap shrink-0 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
            >
              Skill Tracks
            </a>
            <div className="flex items-center gap-2.5 shrink-0">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <button
                type="button"
                onClick={() => openWorkspace('cases', 'case-01')}
                className="rounded-md bg-[#0F172A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] whitespace-nowrap shrink-0 dark:bg-[#F8FAFC] dark:text-[#0F172A] dark:hover:bg-[#E2E8F0] dark:focus-visible:ring-offset-[#0B1120]"
              >
                Enter Workspace
              </button>
            </div>
          </nav>
        </div>
      </header>

      <main id="top">
        {/* Section 1: Left-Aligned Hero + Elevated Terminal Preview */}
        <section className="mx-auto max-w-[1200px] px-5 pt-16 pb-20 sm:px-8 sm:pt-24 sm:pb-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-14">
            <div className="max-w-xl">
              <h1 className="text-[clamp(2.25rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[#0F172A] text-balance dark:text-[#F8FAFC]">
                Investigate real data anomalies in your browser
              </h1>

              <p className="mt-5 text-[17px] leading-[1.6] text-[#475569] dark:text-[#94A3B8]">
                Hands-on SQL and Python drills with guided hints. Zero setup. No
                sign-up required.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => openWorkspace('cases', 'case-01')}
                  className="rounded-md bg-[#3B82F6] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] whitespace-nowrap shrink-0 dark:focus-visible:ring-offset-[#0B1120]"
                >
                  Case 01: The 3 AM Spike →
                </button>
                <button
                  type="button"
                  onClick={() => openWorkspace('drills', 'case-02', 'joins')}
                  className="rounded-md border border-[#0F172A] bg-transparent px-5 py-3 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#0F172A] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] whitespace-nowrap shrink-0 dark:border-[#94A3B8] dark:text-[#F8FAFC] dark:hover:border-[#F8FAFC] dark:hover:bg-[#F8FAFC] dark:hover:text-[#0F172A] dark:focus-visible:ring-offset-[#0B1120]"
                >
                  Drill Joins
                </button>
              </div>
            </div>

            <div className="min-w-0">
              <TerminalPreview />
            </div>
          </div>
        </section>

        {/* Section 2: Focused Practice Areas (5 Minimal Cards) */}
        <section
          id="skill-tracks"
          className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-8 sm:pb-24"
        >
          <div className="mb-8 flex items-end justify-between gap-4">
            <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
              Focused Practice Areas
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PRACTICE_AREAS.map((area) => {
              const Icon = area.icon;
              return (
                <button
                  key={area.title}
                  type="button"
                  onClick={() =>
                    openWorkspace(area.section, area.linkedCaseId, area.id)
                  }
                  className="flex flex-col items-start rounded-md border border-[#E2E8F0] bg-white p-5 text-left transition-colors hover:border-[#0F172A]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] dark:border-[#1E293B] dark:bg-[#111827] dark:hover:border-[#3B82F6]/60 dark:focus-visible:ring-offset-[#0B1120]"
                >
                  <Icon
                    className="h-5 w-5 text-[#0F172A] dark:text-[#F8FAFC]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <h3 className="mt-5 text-[15px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    {area.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-snug text-[#475569] dark:text-[#94A3B8]">
                    {area.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 3: Horizontal Performance Metrics Strip */}
        <section
          aria-label="Performance metrics"
          className="mx-auto max-w-[1200px] px-5 pb-24 sm:px-8"
        >
          <div className="grid grid-cols-2 border-y border-[#CBD5E1] sm:grid-cols-3 lg:grid-cols-5 dark:border-[#1E293B]">
            {METRICS.map((item, idx) => (
              <div
                key={item.label}
                className={`px-4 py-7 text-center lg:px-6 lg:text-left ${
                  idx !== 0
                    ? 'lg:border-l lg:border-[#CBD5E1] dark:lg:border-[#1E293B]'
                    : ''
                } ${
                  idx % 2 === 1
                    ? 'border-l border-[#CBD5E1] sm:border-l-0 dark:border-[#1E293B]'
                    : ''
                } ${
                  idx >= 2
                    ? 'border-t border-[#CBD5E1] sm:border-t-0 dark:border-[#1E293B]'
                    : ''
                } ${
                  idx >= 3
                    ? 'sm:border-t sm:border-[#CBD5E1] lg:border-t-0 dark:sm:border-[#1E293B]'
                    : ''
                } ${
                  idx === 1 || idx === 2 || idx === 4
                    ? 'sm:border-l sm:border-[#CBD5E1] dark:sm:border-[#1E293B]'
                    : ''
                }`}
              >
                <p className="font-mono text-[26px] font-semibold tracking-tight text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                  {item.value}
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Minimal horizontal footer */}
      <footer className="border-t border-[#E2E8F0] bg-[#FAF9F6] dark:border-[#1E293B] dark:bg-[#0B1120]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-5 py-8 sm:flex-row sm:items-center sm:px-8">
          <Ds4AllLogo heightClass="h-9" />

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#475569] dark:text-[#94A3B8]">
            <button
              type="button"
              onClick={() => openWorkspace('cases', 'case-01')}
              className="transition-colors hover:text-[#0F172A] whitespace-nowrap dark:hover:text-[#F8FAFC]"
            >
              Challenges
            </button>
            <a
              href="#skill-tracks"
              className="transition-colors hover:text-[#0F172A] whitespace-nowrap dark:hover:text-[#F8FAFC]"
            >
              Skill Tracks
            </a>
            <button
              type="button"
              onClick={() => openWorkspace('drills', 'case-02', 'joins')}
              className="transition-colors hover:text-[#0F172A] whitespace-nowrap dark:hover:text-[#F8FAFC]"
            >
              SQL Drills
            </button>
            <span className="text-[#64748B] dark:text-[#64748B]">
              © 2026 DS4All
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
