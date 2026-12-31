const SAMPLE_SQL = `WITH baseline AS (
  SELECT
    user_id,
    tx_date,
    amount_usd,
    AVG(amount_usd) OVER (
      PARTITION BY user_id
      ORDER BY tx_date
      ROWS BETWEEN 4 PRECEDING AND 1 PRECEDING
    ) AS avg_prior_tx
  FROM spend_ledger
)
SELECT
  user_id,
  tx_date,
  amount_usd,
  ROUND(amount_usd / avg_prior_tx, 1) AS spike_x
FROM baseline
WHERE amount_usd > avg_prior_tx * 3.0;`;

interface ResultRow {
  userId: string;
  txDate: string;
  amount: string;
  spike: string;
  flagged: boolean;
}

const RESULT_ROWS: ResultRow[] = [
  {
    userId: 'usr_104',
    txDate: '2026-03-14',
    amount: '$184.00',
    spike: '1.1x',
    flagged: false,
  },
  {
    userId: 'usr_289',
    txDate: '2026-03-14',
    amount: '$2,460.00',
    spike: '6.0x',
    flagged: true,
  },
  {
    userId: 'usr_517',
    txDate: '2026-03-14',
    amount: '$94.20',
    spike: '1.1x',
    flagged: false,
  },
];

export function TerminalPreview() {
  return (
    <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-[0_14px_34px_-16px_rgba(15,23,42,0.12),0_2px_6px_-2px_rgba(15,23,42,0.04)] dark:border-[#1E293B] dark:bg-[#111827] dark:shadow-none">
      {/* Flat console header */}
      <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-white px-4 py-2.5 dark:border-[#1E293B] dark:bg-[#111827]">
        <div className="flex items-center gap-2 font-mono text-[12px] text-[#475569] dark:text-[#94A3B8]">
          <span className="font-semibold text-[#3B82F6]" aria-hidden="true">
            &gt;
          </span>
          <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
            spend_anomaly.sql
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
          spend_ledger
        </span>
      </div>

      {/* Monochrome SQL query */}
      <div className="overflow-x-auto border-b border-[#E2E8F0] bg-[#FDFDFC] px-5 py-4 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <pre className="font-mono text-[12.5px] leading-[1.68] text-[#0F172A] dark:text-[#E2E8F0]">
          <code>{SAMPLE_SQL}</code>
        </pre>
      </div>

      {/* Compact results table with softly highlighted anomaly row */}
      <div className="bg-white px-5 py-4 dark:bg-[#111827]">
        <div className="mb-2.5 flex items-center justify-between font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
          <span>Results</span>
          <span className="tabular-nums">3 rows · 1 anomaly flagged</span>
        </div>

        <div className="overflow-x-auto rounded border border-[#E2E8F0] dark:border-[#1E293B]">
          <table className="w-full text-left font-mono text-[12px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#FAF9F6] text-[11px] text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                <th className="px-3 py-2 font-medium">user_id</th>
                <th className="px-3 py-2 font-medium">tx_date</th>
                <th className="px-3 py-2 text-right font-medium">amount_usd</th>
                <th className="px-3 py-2 text-right font-medium">spike_x</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {RESULT_ROWS.map((row) => (
                <tr
                  key={row.userId}
                  className={
                    row.flagged
                      ? 'bg-[#EFF6FF] text-[#0F172A] dark:bg-[#172554]/55 dark:text-[#F8FAFC]'
                      : 'bg-white text-[#475569] dark:bg-[#111827] dark:text-[#94A3B8]'
                  }
                >
                  <td className="px-3 py-2 whitespace-nowrap font-medium">
                    {row.flagged && (
                      <span
                        className="mr-1.5 font-semibold text-[#3B82F6]"
                        aria-label="Flagged anomaly"
                      >
                        &gt;
                      </span>
                    )}
                    {row.userId}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                    {row.txDate}
                  </td>
                  <td
                    className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${
                      row.flagged
                        ? 'font-semibold text-[#0F172A] dark:text-[#F8FAFC]'
                        : ''
                    }`}
                  >
                    {row.amount}
                  </td>
                  <td
                    className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${
                      row.flagged ? 'font-semibold text-[#3B82F6]' : ''
                    }`}
                  >
                    {row.spike}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
