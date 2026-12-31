export type TrackId =
  | 'anomalies'
  | 'joins'
  | 'aggregations'
  | 'windows'
  | 'python';

export interface ConceptGuide {
  title: string;
  idea: string;
  blueprint: string;
  commonTrap: string;
}

export interface WalkthroughStep {
  line: string;
  explanation: string;
}

export interface HintLadder {
  conceptClue: string;
  skeleton: string;
  solution: string;
  walkthrough: WalkthroughStep[];
}

export interface CoachFeedback {
  passed: boolean;
  headline: string;
  message: string;
  matchedNotes: string[];
  missingNotes: string[];
}

export interface CaseFile {
  id: string;
  code: string;
  title: string;
  shortTitle: string;
  track: TrackId;
  trackLabel: string;
  tableName: string;
  difficulty: 'Core' | 'Intermediate' | 'Advanced';
  brief: string;
  schemaSummary: string;
  starterCode: string;
  previewQuery: string;
  passLabel: string;
  expectedPattern: RegExp;
  rowFlow: string;
  whyThisWorks: string;
  conceptGuide: ConceptGuide;
  hintLadder: HintLadder;
  coach: (code: string) => CoachFeedback;
  resultHeaders: string[];
  resultRows: (string | number)[][];
  sampleSchemaRows: {
    headers: string[];
    rows: (string | number)[][];
  };
}

export interface SkillDrill {
  id: string;
  title: string;
  track: TrackId;
  trackLabel: string;
  language: 'SQL' | 'Python';
  prompt: string;
  starterCode: string;
  expectedPattern: RegExp;
  passSummary: string;
  rowFlow: string;
  whyThisWorks: string;
  estimatedTime: string;
  conceptGuide: ConceptGuide;
  hintLadder: HintLadder;
  coach: (code: string) => CoachFeedback;
}

export interface CategoryCardItem {
  id: TrackId;
  title: string;
  snippet: string;
  description: string;
  bgColor: string;
  linkedCaseId: string;
}

export interface StatItem {
  value: string;
  label: string;
}

export const CASE_FILES: CaseFile[] = [
  {
    id: 'case-01',
    code: 'Case 01',
    title: 'Case 01: The 3 AM Spike',
    shortTitle: 'The 3 AM Spike',
    track: 'anomalies',
    trackLabel: 'Data Anomalies',
    tableName: 'access_logs',
    difficulty: 'Core',
    brief:
      'Failed authentication requests surged between 03:00 and 03:15 UTC. Isolate every account with more than 10 failed attempts during that window.',
    schemaSummary:
      'access_logs(account_id TEXT, ip_addr TEXT, status TEXT, logged_at TIMESTAMP)',
    starterCode: `-- Find accounts with > 10 failed logins between 03:00 and 03:15\nSELECT account_id, COUNT(*) AS failed_attempts\nFROM access_logs\nWHERE \n`,
    previewQuery: `SELECT
  account_id,
  COUNT(*) AS failed_attempts,
  MIN(logged_at) AS first_seen
FROM access_logs
WHERE status = 'FAILED'
  AND logged_at BETWEEN '2026-03-14 03:00' AND '2026-03-14 03:15'
GROUP BY account_id
HAVING COUNT(*) > 10
ORDER BY failed_attempts DESC;`,
    passLabel: 'PASS — 3 flagged accounts isolated',
    expectedPattern:
      /where[\s\S]*failed[\s\S]*group\s+by[\s\S]*having[\s\S]*>\s*10/i,
    rowFlow: '120 raw rows → 48 failed in window → 3 flagged accounts',
    whyThisWorks:
      'Filtering with WHERE removes successful logins and out-of-window noise before grouping, so HAVING COUNT(*) > 10 tests the exact failure count per account.',
    conceptGuide: {
      title: 'WHERE vs. HAVING',
      idea: 'WHERE filters individual rows before your database groups them together. HAVING filters the summary groups after functions like COUNT(*) have been calculated.',
      blueprint: `SELECT account_id, COUNT(*) AS failed_attempts\nFROM access_logs\nWHERE status = 'FAILED'     -- filter raw rows first\nGROUP BY account_id         -- collapse rows into 1 bucket per account\nHAVING COUNT(*) > 10;       -- filter the grouped totals`,
      commonTrap:
        'Putting COUNT(*) > 10 inside WHERE causes an error because individual rows have not been grouped or counted yet.',
    },
    hintLadder: {
      conceptClue:
        'Split the job into two filter stages: keep only failed rows inside the 03:00–03:15 window first, group those rows by account, then keep only groups with a count above 10.',
      skeleton: `SELECT account_id, COUNT(*) AS failed_attempts\nFROM access_logs\nWHERE status = '___'\n  AND logged_at BETWEEN '03:00' AND '03:15'\nGROUP BY ___\nHAVING COUNT(*) > ___;`,
      solution: `SELECT account_id, COUNT(*) AS failed_attempts\nFROM access_logs\nWHERE status = 'FAILED'\n  AND logged_at BETWEEN '03:00' AND '03:15'\nGROUP BY account_id\nHAVING COUNT(*) > 10\nORDER BY failed_attempts DESC;`,
      walkthrough: [
        {
          line: "WHERE status = 'FAILED'",
          explanation:
            'Drops all successful login rows immediately so only failed events remain.',
        },
        {
          line: "AND logged_at BETWEEN '03:00' AND '03:15'",
          explanation:
            'Narrows the failed events to the 15-minute spike window.',
        },
        {
          line: 'GROUP BY account_id',
          explanation:
            'Combines all matching rows for the same account into a single summary row.',
        },
        {
          line: 'HAVING COUNT(*) > 10',
          explanation:
            'Keeps only the account summaries that recorded more than 10 failures.',
        },
      ],
    },
    coach: (raw) => {
      const code = raw.trim();
      const hasFailed = /status\s*=\s*['"]failed['"]/i.test(code);
      const hasGroup = /group\s+by\s+account_id/i.test(code);
      const hasHaving = /having[\s\S]*count\s*\(\s*\*\s*\)\s*>\s*10/i.test(code);
      const countInWhere =
        /where[\s\S]*count\s*\(/i.test(code) && !/group\s+by/i.test(code);

      const matchedNotes: string[] = [];
      const missingNotes: string[] = [];

      if (hasFailed) matchedNotes.push("Filtered status = 'FAILED'");
      else missingNotes.push("Add WHERE status = 'FAILED' to ignore successful logins");

      if (hasGroup) matchedNotes.push('Grouped rows by account_id');
      else missingNotes.push('Add GROUP BY account_id to count failures per account');

      if (hasHaving) matchedNotes.push('Filtered totals with HAVING COUNT(*) > 10');
      else if (countInWhere)
        missingNotes.push('Move COUNT(*) > 10 out of WHERE and into HAVING after GROUP BY');
      else
        missingNotes.push('Add HAVING COUNT(*) > 10 after GROUP BY to isolate spike accounts');

      const passed = hasFailed && hasGroup && hasHaving;
      return {
        passed,
        headline: passed
          ? 'Clean isolation of the 3 AM spike'
          : hasFailed
            ? "You filtered status = 'FAILED', now finish grouping and counting"
            : 'Filter the raw failed events before grouping',
        message: passed
          ? 'Your query removes unrelated traffic before grouping and accurately flags accounts crossing the 10-failure threshold.'
          : countInWhere
            ? 'COUNT(*) cannot run inside WHERE because SQL filters raw rows first. Group by account_id, then check the count inside HAVING.'
            : 'Check the step list below—make sure you filter raw rows with WHERE, combine per account with GROUP BY, and filter totals with HAVING.',
        matchedNotes,
        missingNotes,
      };
    },
    resultHeaders: ['account_id', 'failed_attempts', 'first_seen'],
    resultRows: [
      ['acct_4821', 47, '03:01:12'],
      ['acct_1094', 29, '03:04:08'],
      ['acct_7730', 14, '03:09:44'],
    ],
    sampleSchemaRows: {
      headers: ['account_id', 'ip_addr', 'status', 'logged_at'],
      rows: [
        ['acct_4821', '203.0.113.19', 'FAILED', '03:01:12'],
        ['acct_4821', '203.0.113.19', 'FAILED', '03:01:18'],
        ['acct_1094', '198.51.100.4', 'FAILED', '03:04:08'],
        ['acct_2205', '192.0.2.88', 'SUCCESS', '03:06:31'],
      ],
    },
  },
  {
    id: 'case-02',
    code: 'Case 02',
    title: 'Case 02: Ghost Accounts',
    shortTitle: 'Ghost Accounts',
    track: 'joins',
    trackLabel: 'SQL Joins',
    tableName: 'sessions',
    difficulty: 'Core',
    brief:
      'Active profile rows exist with no corresponding login activity in the sessions log. Identify every account that has never opened a session.',
    schemaSummary:
      'accounts(account_id TEXT, created_at DATE) · sessions(session_id TEXT, account_id TEXT)',
    starterCode: `-- Return accounts with zero matching rows in sessions\nSELECT a.account_id, a.created_at\nFROM accounts a\n`,
    previewQuery: `SELECT
  a.account_id,
  a.created_at
FROM accounts a
LEFT JOIN sessions s
  ON a.account_id = s.account_id
WHERE s.session_id IS NULL
ORDER BY a.created_at ASC;`,
    passLabel: 'PASS — 4 inactive accounts isolated',
    expectedPattern: /left\s+(?:outer\s+)?join[\s\S]*sessions[\s\S]*is\s+null/i,
    rowFlow: '42 accounts → 42 left-joined rows → 4 unmatched (NULL) accounts',
    whyThisWorks:
      'LEFT JOIN keeps every account even when no matching session exists, filling empty session columns with NULL so WHERE s.session_id IS NULL isolates ghost accounts.',
    conceptGuide: {
      title: 'Finding Missing Matches with LEFT JOIN',
      idea: 'An INNER JOIN hides rows that do not match on both tables. A LEFT JOIN keeps every row from the left table and puts NULL wherever the right table has no match.',
      blueprint: `SELECT a.account_id\nFROM accounts a\nLEFT JOIN sessions s\n  ON a.account_id = s.account_id  -- keep all accounts, attach sessions\nWHERE s.session_id IS NULL;       -- keep only rows with NO session`,
      commonTrap:
        'Using INNER JOIN instead of LEFT JOIN silently drops the exact inactive accounts you are trying to find.',
    },
    hintLadder: {
      conceptClue:
        'Attach the sessions table in a way that preserves every account row, even if no session matches. Then filter for rows where the session side came back empty.',
      skeleton: `SELECT a.account_id, a.created_at\nFROM accounts a\nLEFT JOIN ___ s\n  ON a.account_id = s.___\nWHERE s.session_id IS ___;`,
      solution: `SELECT a.account_id, a.created_at\nFROM accounts a\nLEFT JOIN sessions s\n  ON a.account_id = s.account_id\nWHERE s.session_id IS NULL\nORDER BY a.created_at ASC;`,
      walkthrough: [
        {
          line: 'FROM accounts a',
          explanation:
            'Starts with all 42 registered accounts as the preserved left table.',
        },
        {
          line: 'LEFT JOIN sessions s ON a.account_id = s.account_id',
          explanation:
            'Matches session records by account_id and fills unmatched accounts with NULL session fields.',
        },
        {
          line: 'WHERE s.session_id IS NULL',
          explanation:
            'Discards every active account that had a session, leaving only the 4 ghost accounts.',
        },
      ],
    },
    coach: (raw) => {
      const code = raw.trim();
      const hasInnerJoin = /\binner\s+join\b/i.test(code);
      const hasLeftJoin = /\bleft\s+(?:outer\s+)?join\s+sessions\b/i.test(code);
      const hasOnClause = /\bon\b[\s\S]*account_id/i.test(code);
      const hasIsNull = /\bis\s+null\b/i.test(code);
      const usedEqualsNull = /=\s*null/i.test(code);

      const matchedNotes: string[] = [];
      const missingNotes: string[] = [];

      if (hasLeftJoin) matchedNotes.push('Used LEFT JOIN on sessions');
      else if (hasInnerJoin)
        missingNotes.push('Switch INNER JOIN to LEFT JOIN so unmatched accounts are kept');
      else missingNotes.push('Add LEFT JOIN sessions s ON a.account_id = s.account_id');

      if (hasOnClause) matchedNotes.push('Joined tables on account_id');
      else missingNotes.push('Specify the matching key with ON a.account_id = s.account_id');

      if (hasIsNull) matchedNotes.push('Filtered missing rows with IS NULL');
      else if (usedEqualsNull)
        missingNotes.push('In SQL, use IS NULL instead of = NULL (NULL never equals anything)');
      else missingNotes.push('Add WHERE s.session_id IS NULL to isolate accounts with zero sessions');

      const passed = hasLeftJoin && hasOnClause && hasIsNull;
      return {
        passed,
        headline: passed
          ? 'Unmatched accounts isolated cleanly'
          : usedEqualsNull
            ? 'Replace = NULL with IS NULL'
            : hasInnerJoin
              ? 'INNER JOIN drops the ghost accounts before WHERE runs'
              : 'Preserve unmatched rows with LEFT JOIN + IS NULL',
        message: passed
          ? 'LEFT JOIN keeps every account and IS NULL accurately filters down to the ones with zero sessions.'
          : 'Check which join or NULL comparison needs adjustment below.',
        matchedNotes,
        missingNotes,
      };
    },
    resultHeaders: ['account_id', 'created_at'],
    resultRows: [
      ['acct_3012', '2026-01-08'],
      ['acct_3098', '2026-01-19'],
      ['acct_3144', '2026-02-02'],
      ['acct_3201', '2026-02-15'],
    ],
    sampleSchemaRows: {
      headers: ['account_id', 'created_at', 'session_id'],
      rows: [
        ['acct_2990', '2026-01-04', 'ses_88412'],
        ['acct_3012', '2026-01-08', 'NULL'],
        ['acct_3098', '2026-01-19', 'NULL'],
        ['acct_3105', '2026-01-22', 'ses_89004'],
      ],
    },
  },
  {
    id: 'case-03',
    code: 'Case 03',
    title: 'Case 03: Duplicate Payouts',
    shortTitle: 'Duplicate Payouts',
    track: 'aggregations',
    trackLabel: 'Aggregations',
    tableName: 'payouts',
    difficulty: 'Intermediate',
    brief:
      'A retry loop fired twice for select transfers on the same day. Group the ledger by user and payout date to surface duplicate entries.',
    schemaSummary:
      'payouts(payout_id INT, user_id TEXT, amount_usd NUMERIC, paid_on DATE)',
    starterCode: `-- Find (user_id, paid_on) pairs with more than one payout\nSELECT user_id, paid_on, COUNT(*) AS tx_count\nFROM payouts\n`,
    previewQuery: `SELECT
  user_id,
  paid_on,
  COUNT(*) AS tx_count,
  SUM(amount_usd) AS total_usd
FROM payouts
GROUP BY user_id, paid_on
HAVING COUNT(*) > 1
ORDER BY total_usd DESC;`,
    passLabel: 'PASS — 2 duplicate payout pairs found',
    expectedPattern: /group\s+by[\s\S]*user_id[\s\S]*paid_on[\s\S]*having[\s\S]*>\s*1/i,
    rowFlow: '96 ledger rows → 94 (user, day) buckets → 2 duplicate buckets',
    whyThisWorks:
      'Grouping by both user_id and paid_on creates one bucket per person per calendar day, letting HAVING COUNT(*) > 1 spot retry duplicates instantly.',
    conceptGuide: {
      title: 'Detecting Duplicates with Multi-Column GROUP BY',
      idea: 'To spot duplicate events that happen on the same day, group by every column that defines a unique event. Any group with COUNT(*) greater than 1 occurred more than once.',
      blueprint: `SELECT user_id, paid_on, COUNT(*) AS tx_count\nFROM payouts\nGROUP BY user_id, paid_on   -- 1 bucket per user per day\nHAVING COUNT(*) > 1;        -- keep only repeated buckets`,
      commonTrap:
        'Grouping only by user_id mixes legitimate payouts from different dates together and triggers false duplicate alerts.',
    },
    hintLadder: {
      conceptClue:
        'Define uniqueness using two columns together—who got paid and on which date—then keep only combinations appearing more than once.',
      skeleton: `SELECT user_id, paid_on, COUNT(*) AS tx_count\nFROM payouts\nGROUP BY ___, ___\nHAVING COUNT(*) > ___;`,
      solution: `SELECT user_id, paid_on, COUNT(*) AS tx_count, SUM(amount_usd) AS total_usd\nFROM payouts\nGROUP BY user_id, paid_on\nHAVING COUNT(*) > 1\nORDER BY total_usd DESC;`,
      walkthrough: [
        {
          line: 'GROUP BY user_id, paid_on',
          explanation:
            'Merges payouts made to the same user on the same date into a single bucket.',
        },
        {
          line: 'COUNT(*) AS tx_count',
          explanation: 'Counts how many payout rows landed inside each bucket.',
        },
        {
          line: 'HAVING COUNT(*) > 1',
          explanation:
            'Returns only the 2 buckets where the retry loop created duplicate transfers.',
        },
      ],
    },
    coach: (raw) => {
      const code = raw.trim();
      const hasUser = /group\s+by[\s\S]*user_id/i.test(code);
      const hasDate = /group\s+by[\s\S]*paid_on/i.test(code);
      const hasHaving = /having[\s\S]*>\s*1/i.test(code);

      const matchedNotes: string[] = [];
      const missingNotes: string[] = [];

      if (hasUser) matchedNotes.push('Grouped by user_id');
      else missingNotes.push('Include user_id in your GROUP BY clause');

      if (hasDate) matchedNotes.push('Included paid_on in GROUP BY');
      else
        missingNotes.push('Also include paid_on in GROUP BY so payouts on different days stay separate');

      if (hasHaving) matchedNotes.push('Filtered duplicates with HAVING COUNT(*) > 1');
      else missingNotes.push('Add HAVING COUNT(*) > 1 to return only repeated pairs');

      const passed = hasUser && hasDate && hasHaving;
      return {
        passed,
        headline: passed
          ? 'Duplicate payout pairs found'
          : hasUser && !hasDate
            ? 'You grouped by user_id—add paid_on too'
            : 'Group by both user and date, then filter > 1',
        message: passed
          ? 'Multi-column grouping isolates same-day retries without flagging normal multi-day payouts.'
          : 'Make sure both uniqueness columns appear in GROUP BY before checking COUNT(*) > 1.',
        matchedNotes,
        missingNotes,
      };
    },
    resultHeaders: ['user_id', 'paid_on', 'tx_count', 'total_usd'],
    resultRows: [
      ['usr_882', '2026-03-11', 2, '$1,480.00'],
      ['usr_419', '2026-03-12', 2, '$620.00'],
    ],
    sampleSchemaRows: {
      headers: ['payout_id', 'user_id', 'amount_usd', 'paid_on'],
      rows: [
        [901, 'usr_882', 740, '2026-03-11'],
        [902, 'usr_882', 740, '2026-03-11'],
        [903, 'usr_419', 310, '2026-03-12'],
        [904, 'usr_419', 310, '2026-03-12'],
      ],
    },
  },
  {
    id: 'case-04',
    code: 'Case 04',
    title: 'Case 04: Missing Telemetry',
    shortTitle: 'Missing Telemetry',
    track: 'windows',
    trackLabel: 'Window Functions',
    tableName: 'telemetry_events',
    difficulty: 'Advanced',
    brief:
      'Sensor heartbeats went silent for brief windows across two nodes. Compare each timestamp with the previous event using LAG() to detect gaps over 60 seconds.',
    schemaSummary:
      'telemetry_events(node_id TEXT, recorded_at INT, latency_ms INT)',
    starterCode: `-- Compute gap_sec between consecutive heartbeats per node\nSELECT node_id, recorded_at,\n`,
    previewQuery: `WITH gaps AS (
  SELECT
    node_id,
    recorded_at,
    recorded_at - LAG(recorded_at) OVER (
      PARTITION BY node_id
      ORDER BY recorded_at
    ) AS gap_sec
  FROM telemetry_events
)
SELECT node_id, recorded_at, gap_sec
FROM gaps
WHERE gap_sec > 60;`,
    passLabel: 'PASS — 2 telemetry gaps detected',
    expectedPattern: /lag\s*\([\s\S]*over\s*\(/i,
    rowFlow: '340 heartbeats → lagged per node → 2 silence gaps > 60s',
    whyThisWorks:
      'PARTITION BY node_id keeps each sensor timeline isolated while ORDER BY recorded_at lines up consecutive pings so LAG() fetches the true prior timestamp.',
    conceptGuide: {
      title: 'Row-to-Row Comparisons with LAG()',
      idea: 'LAG() lets you look back at the previous row without collapsing your table like GROUP BY does. Pairing it with PARTITION BY keeps each node timeline completely separate.',
      blueprint: `LAG(recorded_at) OVER (\n  PARTITION BY node_id    -- splits data into per-node buckets\n  ORDER BY recorded_at    -- sorts timestamps oldest to newest\n) AS prev_ts`,
      commonTrap:
        'Omitting PARTITION BY node_id compares the first heartbeat of one server against the last heartbeat of a completely different server.',
    },
    hintLadder: {
      conceptClue:
        'Use a window function that reaches one row backward inside each sensor node timeline, ordered chronologically.',
      skeleton: `SELECT node_id, recorded_at,\n  recorded_at - LAG(___) OVER (\n    PARTITION BY ___\n    ORDER BY ___\n  ) AS gap_sec\nFROM telemetry_events;`,
      solution: `WITH gaps AS (\n  SELECT node_id, recorded_at,\n    recorded_at - LAG(recorded_at) OVER (\n      PARTITION BY node_id\n      ORDER BY recorded_at\n    ) AS gap_sec\n  FROM telemetry_events\n)\nSELECT node_id, recorded_at, gap_sec\nFROM gaps\nWHERE gap_sec > 60;`,
      walkthrough: [
        {
          line: 'PARTITION BY node_id',
          explanation:
            'Resets the LAG() lookback separately for node_east_02, node_west_01, and every other sensor.',
        },
        {
          line: 'ORDER BY recorded_at',
          explanation:
            'Sorts heartbeats chronologically so the previous row is genuinely the preceding ping.',
        },
        {
          line: 'recorded_at - LAG(recorded_at)',
          explanation:
            'Subtracts the previous timestamp to compute the exact elapsed gap in seconds.',
        },
        {
          line: 'WHERE gap_sec > 60',
          explanation: 'Flags the 2 silent outages exceeding 60 seconds.',
        },
      ],
    },
    coach: (raw) => {
      const code = raw.trim();
      const hasLag = /\blag\s*\(/i.test(code);
      const hasOver = /\bover\s*\(/i.test(code);
      const hasPartition = /partition\s+by\s+node_id/i.test(code);
      const hasOrder = /order\s+by\s+recorded_at/i.test(code);

      const matchedNotes: string[] = [];
      const missingNotes: string[] = [];

      if (hasLag) matchedNotes.push('Used LAG() to read prior heartbeat');
      else missingNotes.push('Use LAG(recorded_at) to grab the previous row timestamp');

      if (hasOver) matchedNotes.push('Defined window with OVER (...)');
      else missingNotes.push('Pair LAG() with an OVER (...) clause');

      if (hasPartition) matchedNotes.push('Isolated nodes with PARTITION BY node_id');
      else missingNotes.push('Add PARTITION BY node_id so different nodes are never subtracted');

      if (hasOrder) matchedNotes.push('Ordered timeline by recorded_at');
      else missingNotes.push('Add ORDER BY recorded_at inside OVER (...)');

      const passed = hasLag && hasOver && hasPartition;
      return {
        passed,
        headline: passed
          ? 'Node heartbeat gaps isolated accurately'
          : hasLag && !hasPartition
            ? 'You added LAG()—add PARTITION BY node_id next'
            : 'Use LAG() with OVER (PARTITION BY node_id ORDER BY recorded_at)',
        message: passed
          ? 'Your window frame isolates each sensor timeline cleanly and surfaces every silence window.'
          : 'Review the window components below to make sure rows are compared within the same node.',
        matchedNotes,
        missingNotes,
      };
    },
    resultHeaders: ['node_id', 'recorded_at', 'gap_sec'],
    resultRows: [
      ['node_east_02', 1742080180, 145],
      ['node_west_01', 1742080420, 92],
    ],
    sampleSchemaRows: {
      headers: ['node_id', 'recorded_at', 'latency_ms'],
      rows: [
        ['node_east_02', 1742080035, 24],
        ['node_east_02', 1742080180, 31],
        ['node_west_01', 1742080328, 19],
        ['node_west_01', 1742080420, 27],
      ],
    },
  },
];

export const SKILL_DRILLS: SkillDrill[] = [
  {
    id: 'drill-failed-filter',
    title: 'Filter failed events in time window',
    track: 'anomalies',
    trackLabel: 'Data Anomalies',
    language: 'SQL',
    prompt:
      "Select all rows from `access_logs` where `status` equals 'FAILED' and attempts happened after '03:00'.",
    starterCode: 'SELECT *\nFROM access_logs\nWHERE \n',
    expectedPattern: /where[\s\S]*status[\s\S]*failed/i,
    passSummary: 'Matched failed status filter on access_logs.',
    rowFlow: '120 raw rows → 48 failed events after 03:00',
    whyThisWorks:
      'Combining predicates with AND ensures only rows passing both the status check and the timestamp cutoff survive.',
    estimatedTime: '2 min',
    conceptGuide: {
      title: 'Combining WHERE Conditions with AND',
      idea: 'WHERE evaluates each row one at a time and keeps it only if the condition is true. Joining two conditions with AND requires both checks to pass simultaneously.',
      blueprint: `SELECT *\nFROM access_logs\nWHERE status = 'FAILED'    -- exact text match in single quotes\n  AND logged_at >= '03:00'; -- second condition must also be true`,
      commonTrap:
        'Using double quotes or forgetting quotes around FAILED makes SQL treat it as a column name instead of a text value.',
    },
    hintLadder: {
      conceptClue:
        'Check two columns inside WHERE: status must equal the failure string, and logged_at must be at or after 03:00.',
      skeleton: `SELECT *\nFROM access_logs\nWHERE status = '___'\n  AND logged_at >= '___';`,
      solution: `SELECT *\nFROM access_logs\nWHERE status = 'FAILED'\n  AND logged_at >= '03:00';`,
      walkthrough: [
        {
          line: "WHERE status = 'FAILED'",
          explanation: 'Discards every successful login row.',
        },
        {
          line: "AND logged_at >= '03:00'",
          explanation: 'Drops any older failures from earlier in the night.',
        },
      ],
    },
    coach: (raw) => {
      const hasFailed = /status\s*=\s*['"]failed['"]/i.test(raw);
      const hasTime = /03:00/i.test(raw);
      return {
        passed: hasFailed,
        headline: hasFailed
          ? 'Exact WHERE filter applied'
          : "Filter status = 'FAILED' with single quotes",
        message: hasFailed
          ? hasTime
            ? 'Both status and timestamp filters are in place.'
            : "Your status filter works! For full precision, also chain AND logged_at >= '03:00'."
          : "Wrap the text literal in single quotes: WHERE status = 'FAILED'.",
        matchedNotes: [
          ...(hasFailed ? ["Matched status = 'FAILED'"] : []),
          ...(hasTime ? ["Included '03:00' time cutoff"] : []),
        ],
        missingNotes: [
          ...(!hasFailed ? ["Add status = 'FAILED' inside WHERE"] : []),
          ...(!hasTime ? ["Consider adding AND logged_at >= '03:00'"] : []),
        ],
      };
    },
  },
  {
    id: 'drill-left-join',
    title: 'Preserve unmatched records with LEFT JOIN',
    track: 'joins',
    trackLabel: 'SQL Joins',
    language: 'SQL',
    prompt:
      'Join `accounts` with `sessions` so accounts without any sessions stay visible with NULL values.',
    starterCode: 'SELECT a.account_id, s.session_id\nFROM accounts a\n',
    expectedPattern: /left\s+(?:outer\s+)?join[\s\S]*sessions/i,
    passSummary: 'LEFT JOIN preserves every row from accounts.',
    rowFlow: '42 accounts + 38 active sessions → 42 joined rows (4 NULLs)',
    whyThisWorks:
      'LEFT JOIN guarantees zero rows are lost from the left table (`accounts`), filling empty right-side columns with NULL.',
    estimatedTime: '3 min',
    conceptGuide: {
      title: 'LEFT JOIN vs. INNER JOIN',
      idea: 'INNER JOIN keeps only rows that match in both tables. LEFT JOIN keeps every row from the left table, even when the right table has no matching key.',
      blueprint: `SELECT a.account_id, s.session_id\nFROM accounts a\nLEFT JOIN sessions s              -- keep every account\n  ON a.account_id = s.account_id; -- match on shared ID`,
      commonTrap:
        'Writing just JOIN defaults to INNER JOIN, which silently drops accounts that have no sessions.',
    },
    hintLadder: {
      conceptClue:
        'Explicitly ask for the join type that keeps all rows from the first (left) table.',
      skeleton: `SELECT a.account_id, s.session_id\nFROM accounts a\n___ JOIN sessions s\n  ON a.account_id = s.___;`,
      solution: `SELECT a.account_id, s.session_id\nFROM accounts a\nLEFT JOIN sessions s\n  ON a.account_id = s.account_id;`,
      walkthrough: [
        {
          line: 'LEFT JOIN sessions s',
          explanation:
            'Keeps every account row while attaching matching session IDs where available.',
        },
        {
          line: 'ON a.account_id = s.account_id',
          explanation:
            'Tells SQL which column links the two tables together.',
        },
      ],
    },
    coach: (raw) => {
      const hasLeft = /left\s+(?:outer\s+)?join/i.test(raw);
      const hasSessions = /sessions/i.test(raw);
      return {
        passed: hasLeft && hasSessions,
        headline:
          hasLeft && hasSessions
            ? 'Unmatched accounts preserved'
            : 'Use LEFT JOIN on the sessions table',
        message:
          hasLeft && hasSessions
            ? 'Every account stays in the output, with NULL in session_id for inactive accounts.'
            : 'Plain JOIN behaves like INNER JOIN and hides unmatched rows. Use LEFT JOIN sessions s ON a.account_id = s.account_id.',
        matchedNotes: [
          ...(hasLeft ? ['Used LEFT JOIN'] : []),
          ...(hasSessions ? ['Referenced sessions table'] : []),
        ],
        missingNotes: [
          ...(!hasLeft ? ['Switch to LEFT JOIN'] : []),
          ...(!hasSessions ? ['Include the sessions table'] : []),
        ],
      };
    },
  },
  {
    id: 'drill-group-by',
    title: 'Count events per user with HAVING',
    track: 'aggregations',
    trackLabel: 'Aggregations',
    language: 'SQL',
    prompt:
      'Group `payouts` by `user_id` and return only users with total count greater than 1.',
    starterCode: 'SELECT user_id, COUNT(*) AS n\nFROM payouts\n',
    expectedPattern: /group\s+by[\s\S]*user_id[\s\S]*having/i,
    passSummary: 'Aggregated per user and filtered groups with HAVING.',
    rowFlow: '96 payouts → 61 users → 2 users with n > 1',
    whyThisWorks:
      'GROUP BY rolls each user’s payout rows into one bucket so HAVING COUNT(*) > 1 can keep only multi-payout users.',
    estimatedTime: '3 min',
    conceptGuide: {
      title: 'Counting Groups with GROUP BY + HAVING',
      idea: 'GROUP BY merges rows sharing the same key into a single summary row. HAVING then filters those summary rows using aggregate checks like COUNT(*) > 1.',
      blueprint: `SELECT user_id, COUNT(*) AS n\nFROM payouts\nGROUP BY user_id      -- 1 summary row per user\nHAVING COUNT(*) > 1;  -- filter after counting`,
      commonTrap:
        'Forgetting to list user_id in GROUP BY when it appears unaggregated inside SELECT.',
    },
    hintLadder: {
      conceptClue:
        'Group rows by user first, then apply a post-aggregation filter checking that the count exceeds 1.',
      skeleton: `SELECT user_id, COUNT(*) AS n\nFROM payouts\nGROUP BY ___\nHAVING COUNT(*) > ___;`,
      solution: `SELECT user_id, COUNT(*) AS n\nFROM payouts\nGROUP BY user_id\nHAVING COUNT(*) > 1;`,
      walkthrough: [
        {
          line: 'GROUP BY user_id',
          explanation: 'Collapses multiple payouts per user into one row.',
        },
        {
          line: 'HAVING COUNT(*) > 1',
          explanation: 'Keeps only users with two or more payouts.',
        },
      ],
    },
    coach: (raw) => {
      const hasGroup = /group\s+by[\s\S]*user_id/i.test(raw);
      const hasHaving = /having/i.test(raw);
      return {
        passed: hasGroup && hasHaving,
        headline:
          hasGroup && hasHaving
            ? 'Grouped and filtered cleanly'
            : 'Pair GROUP BY user_id with HAVING',
        message:
          hasGroup && hasHaving
            ? 'Every user is summarized before HAVING filters down to counts above 1.'
            : 'Remember the order: GROUP BY user_id first, then HAVING COUNT(*) > 1.',
        matchedNotes: [
          ...(hasGroup ? ['Grouped by user_id'] : []),
          ...(hasHaving ? ['Added HAVING filter'] : []),
        ],
        missingNotes: [
          ...(!hasGroup ? ['Add GROUP BY user_id'] : []),
          ...(!hasHaving ? ['Add HAVING COUNT(*) > 1'] : []),
        ],
      };
    },
  },
  {
    id: 'drill-rank-window',
    title: 'Rank records per partition',
    track: 'windows',
    trackLabel: 'Window Functions',
    language: 'SQL',
    prompt:
      'Add a `rank_in_group` column using `RANK() OVER (PARTITION BY ... ORDER BY ...)` without collapsing rows.',
    starterCode: 'SELECT region, account_id, total_usd,\n',
    expectedPattern: /rank\s*\(\)[\s\S]*over\s*\(/i,
    passSummary: 'Window ranking applied without collapsing rows.',
    rowFlow: '24 accounts → partitioned by region → ranked 1..N per region',
    whyThisWorks:
      'Window functions calculate rankings across neighboring rows while keeping every individual account row intact.',
    estimatedTime: '4 min',
    conceptGuide: {
      title: 'Ranking Without Collapsing Rows',
      idea: 'RANK() assigns a position (1, 2, 3...) to every row inside its group while keeping all original columns intact. PARTITION BY resets the ranking back to 1 for each new region.',
      blueprint: `RANK() OVER (\n  PARTITION BY region       -- restart rank per region\n  ORDER BY total_usd DESC   -- highest spend gets rank 1\n) AS rank_in_group`,
      commonTrap:
        'Using ASC (the default) instead of DESC puts the smallest spender at rank 1.',
    },
    hintLadder: {
      conceptClue:
        'Call RANK() followed by OVER, splitting buckets by region and sorting totals highest-to-lowest.',
      skeleton: `SELECT region, account_id, total_usd,\n  RANK() OVER (\n    PARTITION BY ___\n    ORDER BY ___ DESC\n  ) AS rank_in_group\nFROM account_totals;`,
      solution: `SELECT region, account_id, total_usd,\n  RANK() OVER (\n    PARTITION BY region\n    ORDER BY total_usd DESC\n  ) AS rank_in_group\nFROM account_totals;`,
      walkthrough: [
        {
          line: 'PARTITION BY region',
          explanation: 'Splits the dataset into independent buckets per region.',
        },
        {
          line: 'ORDER BY total_usd DESC',
          explanation: 'Gives the highest-spend account rank 1 in each region.',
        },
      ],
    },
    coach: (raw) => {
      const hasRank = /rank\s*\(\)/i.test(raw);
      const hasOver = /over\s*\(/i.test(raw);
      const hasPartition = /partition\s+by/i.test(raw);
      return {
        passed: hasRank && hasOver,
        headline:
          hasRank && hasOver
            ? 'Window ranking looks right'
            : 'Add RANK() OVER (PARTITION BY ... ORDER BY ...)',
        message:
          hasRank && hasOver
            ? hasPartition
              ? 'PARTITION BY resets the rank cleanly for every region.'
              : 'Your RANK() works—add PARTITION BY region so each region ranks from 1.'
            : 'Every window function requires an OVER (...) clause right after the function call.',
        matchedNotes: [
          ...(hasRank ? ['Called RANK()'] : []),
          ...(hasOver ? ['Defined OVER (...) window'] : []),
          ...(hasPartition ? ['Partitioned groups cleanly'] : []),
        ],
        missingNotes: [
          ...(!hasRank ? ['Call RANK()'] : []),
          ...(!hasOver ? ['Follow RANK() with OVER (...)'] : []),
          ...(!hasPartition ? ['Include PARTITION BY region'] : []),
        ],
      };
    },
  },
  {
    id: 'drill-dropna',
    title: 'Remove rows missing critical values',
    track: 'python',
    trackLabel: 'Python Cleaning',
    language: 'Python',
    prompt:
      'Drop rows in dataframe `df` where `account_id` or `amount` is missing using pandas.',
    starterCode: '# Clean missing values in df\n',
    expectedPattern: /\.dropna\(/i,
    passSummary: 'Incomplete rows removed via df.dropna().',
    rowFlow: '500 raw rows → 14 incomplete rows dropped → 486 clean rows',
    whyThisWorks:
      'Passing subset= targets only critical columns so harmless nulls in optional fields do not cause valid rows to be thrown away.',
    estimatedTime: '2 min',
    conceptGuide: {
      title: 'Dropping Null Rows Selectively',
      idea: 'df.dropna() removes rows containing missing values (NaN or None). Adding subset=[...] ensures you only drop rows missing the specific columns your calculation needs.',
      blueprint: `df = df.dropna(subset=['account_id', 'amount'])  # keep rows with both ID and amount`,
      commonTrap:
        'Calling df.dropna() with no subset argument drops rows even when an unrelated optional column is blank.',
    },
    hintLadder: {
      conceptClue:
        'Use the pandas method that drops missing rows and assign the cleaned DataFrame back to df.',
      skeleton: `df = df.___(subset=['account_id', '___'])`,
      solution: `df = df.dropna(subset=['account_id', 'amount'])`,
      walkthrough: [
        {
          line: 'df.dropna(...)',
          explanation: 'Scans the DataFrame and discards rows with NaN values.',
        },
        {
          line: "subset=['account_id', 'amount']",
          explanation: 'Checks only the two required columns instead of every field.',
        },
      ],
    },
    coach: (raw) => {
      const hasDropna = /\.dropna\(/i.test(raw);
      const hasSubset = /subset\s*=/i.test(raw);
      return {
        passed: hasDropna,
        headline: hasDropna
          ? 'Missing rows removed cleanly'
          : 'Call df.dropna(...) to remove missing rows',
        message: hasDropna
          ? hasSubset
            ? 'Great practice using subset= so optional nulls are preserved.'
            : "Your dropna() works! Tip: pass subset=['account_id', 'amount'] to avoid dropping unrelated rows."
          : 'In pandas, use df.dropna() to discard rows containing NaN values.',
        matchedNotes: [
          ...(hasDropna ? ['Called .dropna()'] : []),
          ...(hasSubset ? ['Scoped with subset='] : []),
        ],
        missingNotes: [
          ...(!hasDropna ? ['Call df.dropna(...)'] : []),
        ],
      };
    },
  },
  {
    id: 'drill-fillna',
    title: 'Impute missing numeric values with median',
    track: 'python',
    trackLabel: 'Python Cleaning',
    language: 'Python',
    prompt:
      "Fill missing values in `df['latency_ms']` using the column median so outliers do not skew results.",
    starterCode: '# Impute missing latency_ms entries\n',
    expectedPattern: /\.fillna\([\s\S]*median\(/i,
    passSummary: 'Missing latencies filled cleanly using median.',
    rowFlow: '500 rows → 18 NaN latencies imputed → 0 missing values',
    whyThisWorks:
      'Using the column median fills gaps without letting one extreme latency spike pull every imputed value upward.',
    estimatedTime: '2 min',
    conceptGuide: {
      title: 'Median Imputation with fillna()',
      idea: 'fillna() replaces missing numeric cells with a value you choose instead of deleting the entire row. For skewed metrics like latency or price, the median stays safer than the mean against outliers.',
      blueprint: `df['latency_ms'] = df['latency_ms'].fillna(\n    df['latency_ms'].median()  # middle value ignores extreme spikes\n)`,
      commonTrap:
        'Forgetting to assign the result back to df["latency_ms"] leaves the original column unchanged.',
    },
    hintLadder: {
      conceptClue:
        'Combine pandas fill-missing syntax with the column’s middle (50th percentile) statistic.',
      skeleton: `df['latency_ms'] = df['latency_ms'].___(df['latency_ms'].___())`,
      solution: `df['latency_ms'] = df['latency_ms'].fillna(df['latency_ms'].median())`,
      walkthrough: [
        {
          line: "df['latency_ms'].median()",
          explanation: 'Computes the middle non-null latency value.',
        },
        {
          line: '.fillna(...)',
          explanation: 'Replaces every NaN entry in the column with that median.',
        },
      ],
    },
    coach: (raw) => {
      const hasFillna = /\.fillna\(/i.test(raw);
      const hasMedian = /median\(/i.test(raw);
      const hasMean = /mean\(/i.test(raw);
      return {
        passed: hasFillna && hasMedian,
        headline:
          hasFillna && hasMedian
            ? 'Median imputation applied'
            : hasMean
              ? 'Use median() instead of mean() to resist outliers'
              : 'Combine .fillna() with .median()',
        message:
          hasFillna && hasMedian
            ? 'Missing latencies are replaced cleanly without distortion from spike outliers.'
            : 'Call df["latency_ms"].fillna(df["latency_ms"].median()).',
        matchedNotes: [
          ...(hasFillna ? ['Called .fillna()'] : []),
          ...(hasMedian ? ['Used .median()'] : []),
        ],
        missingNotes: [
          ...(!hasFillna ? ['Call .fillna(...)'] : []),
          ...(!hasMedian ? ['Pass df["latency_ms"].median() inside fillna()'] : []),
        ],
      };
    },
  },
];

export const CATEGORY_CARDS: CategoryCardItem[] = [
  {
    id: 'anomalies',
    title: 'Data Anomalies',
    snippet: "WHERE status = 'FAILED'",
    description: 'Spot spikes & outliers',
    bgColor: '#1d4ed8',
    linkedCaseId: 'case-01',
  },
  {
    id: 'joins',
    title: 'SQL Joins',
    snippet: 'LEFT JOIN sessions',
    description: 'Connect multi-table logs',
    bgColor: '#0f766e',
    linkedCaseId: 'case-02',
  },
  {
    id: 'aggregations',
    title: 'Aggregations',
    snippet: 'GROUP BY user_id',
    description: 'Summarize records cleanly',
    bgColor: '#1e293b',
    linkedCaseId: 'case-03',
  },
  {
    id: 'windows',
    title: 'Window Functions',
    snippet: 'RANK() OVER (...)',
    description: 'Track trends over time',
    bgColor: '#0369a1',
    linkedCaseId: 'case-04',
  },
  {
    id: 'python',
    title: 'Python Cleaning',
    snippet: 'df.dropna()',
    description: 'Fix messy datasets',
    bgColor: '#c2410c',
    linkedCaseId: 'case-01',
  },
];

export const STAT_ITEMS: StatItem[] = [
  {value: '15+', label: 'Case Files to solve'},
  {value: '75+', label: 'Focused skill drills'},
  {value: '100%', label: 'In-browser execution'},
  {value: '$0', label: 'Setup or installs needed'},
];

export const TERMINAL_PRESETS = [
  {
    id: 'spike',
    label: 'access_logs spike',
    query: `SELECT account_id, COUNT(*) AS failures
FROM access_logs
WHERE status = 'FAILED'
GROUP BY account_id
HAVING COUNT(*) > 10;`,
    headers: ['account_id', 'failures'],
    rows: [
      ['acct_4821', 47],
      ['acct_1094', 29],
      ['acct_7730', 14],
    ],
  },
];
