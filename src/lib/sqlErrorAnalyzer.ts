export interface SmartErrorDiagnostic {
  kind:
    | 'quoting'
    | 'where-having'
    | 'group-by'
    | 'null-comparison'
    | 'syntax'
    | 'row-count';
  label: string;
  detail: string;
}

export interface SqlErrorContext {
  itemId: string;
  knownColumns: string[];
  expectedRowCount: number;
}

const SQL_KEYWORDS = new Set([
  'null',
  'true',
  'false',
  'and',
  'or',
  'not',
  'in',
  'is',
  'between',
  'like',
  'ilike',
  'case',
  'when',
  'then',
  'else',
  'end',
  'select',
  'from',
  'where',
  'group',
  'having',
  'order',
  'limit',
  'distinct',
]);

function stripComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ');
}

function maskSingleQuotedStrings(sql: string): string {
  return sql.replace(/'(?:''|[^'])*'/g, "'__STR__'");
}

function checkUnmatchedQuotes(noComments: string): SmartErrorDiagnostic | null {
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < noComments.length; i++) {
    const ch = noComments[i];
    if (ch === "'" && !inDouble) {
      if (inSingle && noComments[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    }
  }

  if (inSingle) {
    return {
      kind: 'quoting',
      label: 'Unclosed single quote',
      detail:
        "You have an opening single quote (') without a matching closing quote. Check your text filter values.",
    };
  }
  if (inDouble) {
    return {
      kind: 'quoting',
      label: 'Unclosed double quote',
      detail:
        'You have an unmatched double quote ("). SQL uses single quotes (\'...\') around text values.',
    };
  }
  return null;
}

function checkDoubleQuotedLiterals(noComments: string): SmartErrorDiagnostic | null {
  const maskedSingles = maskSingleQuotedStrings(noComments);
  const match = maskedSingles.match(
    /(?:=|!=|<>|\bbetween\b|\blike\b|\bilike\b)\s*"([^"]+)"/i,
  );
  if (!match) return null;
  const val = match[1];
  return {
    kind: 'quoting',
    label: 'Double quotes used on text value',
    detail: `In SQL, double quotes around "${val}" refer to a column name. Wrap text values in single quotes instead: '${val}'.`,
  };
}

function checkUnquotedStringLiteral(
  noComments: string,
  knownColumns: string[],
): SmartErrorDiagnostic | null {
  const masked = maskSingleQuotedStrings(noComments).replace(/"[^"]*"/g, '"__ID__"');
  const colSet = new Set(knownColumns.map((c) => c.toLowerCase()));

  // Check equality/inequality comparisons outside ON clauses by inspecting WHERE / HAVING segments
  const filterMatch = masked.match(/\b(?:where|having)\b([\s\S]*?)(?:\bgroup\s+by\b|\border\s+by\b|\blimit\b|;|$)/gi);
  if (!filterMatch) return null;

  for (const segment of filterMatch) {
    const regex = /\b([a-z_][a-z0-9_.]*)\s*(?:=|!=|<>)\s*([a-z_][a-z0-9_]*)\b/gi;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(segment)) !== null) {
      const lhsRaw = m[1];
      const rhsRaw = m[2];
      const rhs = rhsRaw.toLowerCase();

      if (SQL_KEYWORDS.has(rhs)) continue;
      if (colSet.has(rhs)) continue;
      if (rhs.startsWith('__str__') || rhs.startsWith('__id__')) continue;

      // Skip table-qualified comparisons like a.id = b.id
      const after = segment.slice(regex.lastIndex, regex.lastIndex + 1);
      if (after === '.') continue;
      if (lhsRaw.includes('.') && rhsRaw.includes('.')) continue;

      // Skip function calls like col = COUNT(...)
      if (after === '(') continue;

      return {
        kind: 'quoting',
        label: 'Missing quotes around text value',
        detail: `SQL treats bare words like ${rhsRaw} as column names. If it is a text value, wrap it in single quotes: '${rhsRaw}'.`,
      };
    }
  }
  return null;
}

function checkAggregateInWhere(noComments: string): SmartErrorDiagnostic | null {
  const masked = maskSingleQuotedStrings(noComments);
  const whereMatch = masked.match(
    /\bwhere\b([\s\S]*?)(?:\bgroup\s+by\b|\bhaving\b|\border\s+by\b|\blimit\b|;|$)/i,
  );
  if (!whereMatch) return null;

  // Strip nested subqueries (SELECT ...) so valid subqueries inside WHERE don't false-positive
  const whereBody = whereMatch[1].replace(/\(\s*select[\s\S]*?\)/gi, ' ');
  const aggMatch = whereBody.match(/\b(count|sum|avg|max|min)\s*\(/i);
  if (!aggMatch) return null;

  const fnName = aggMatch[1].toUpperCase();
  return {
    kind: 'where-having',
    label: `${fnName}() cannot run inside WHERE`,
    detail:
      'WHERE filters raw rows before SQL groups them together. Move your aggregate condition into a HAVING clause after GROUP BY.',
  };
}

function checkMissingGroupBy(noComments: string): SmartErrorDiagnostic | null {
  const masked = maskSingleQuotedStrings(noComments);
  if (/\bgroup\s+by\b/i.test(masked)) return null;

  const selectMatch = masked.match(/\bselect\b(?:\s+distinct)?\s+([\s\S]*?)\bfrom\b/i);
  if (!selectMatch) return null;

  // Remove window expressions like COUNT(*) OVER (...) so they aren't confused with aggregates
  const selectBody = selectMatch[1].replace(
    /\b[a-z_][a-z0-9_]*\s*\([^)]*\)\s+over\s*\([\s\S]*?\)/gi,
    '__WINDOW__',
  );

  const hasAggregate = /\b(count|sum|avg|max|min)\s*\(/i.test(selectBody);
  if (!hasAggregate) return null;

  // Split top-level comma-separated expressions in SELECT
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of selectBody) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());

  const nonAggCols: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (/\b(count|sum|avg|max|min)\s*\(/i.test(part)) continue;
    if (part.includes('__WINDOW__')) continue;
    // Drop alias if present
    const withoutAlias = part.replace(/\s+as\s+[a-z_][a-z0-9_]*$/i, '').trim();
    if (/^[a-z_][a-z0-9_.]*$/i.test(withoutAlias) && !SQL_KEYWORDS.has(withoutAlias.toLowerCase())) {
      nonAggCols.push(withoutAlias);
    }
  }

  if (nonAggCols.length === 0) return null;

  const colList = nonAggCols.slice(0, 2).join(', ');
  return {
    kind: 'group-by',
    label: 'Missing GROUP BY clause',
    detail: `You selected ${colList} alongside an aggregate function without GROUP BY. Add GROUP BY ${colList} so SQL knows how to bucket the rows.`,
  };
}

function checkNullComparison(noComments: string): SmartErrorDiagnostic | null {
  const masked = maskSingleQuotedStrings(noComments);
  if (/(?:=|!=|<>)\s*null\b/i.test(masked)) {
    return {
      kind: 'null-comparison',
      label: 'Invalid NULL comparison',
      detail:
        'In SQL, NULL is not equal to anything—not even NULL. Use IS NULL or IS NOT NULL instead of = NULL or != NULL.',
    };
  }
  return null;
}

function checkUnbalancedParens(noComments: string): SmartErrorDiagnostic | null {
  const masked = maskSingleQuotedStrings(noComments);
  let depth = 0;
  for (const ch of masked) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (depth < 0) {
      return {
        kind: 'syntax',
        label: 'Extra closing parenthesis',
        detail: 'You have a closing ")" without a matching opening "(".',
      };
    }
  }
  if (depth > 0) {
    return {
      kind: 'syntax',
      label: 'Unclosed parenthesis',
      detail: 'You have an opening "(" without a matching closing ")".',
    };
  }
  return null;
}

function estimateSqlRowCount(
  itemId: string,
  noComments: string,
  expectedRows: number,
): { returnedRows: number; reason: string } | null {
  const code = noComments.toLowerCase();
  const hasWhere = /\bwhere\b/.test(code);
  const hasGroup = /\bgroup\s+by\b/.test(code);
  const hasHaving = /\bhaving\b/.test(code);

  if (itemId === 'case-01') {
    const hasFailed = /status\s*=\s*['"]failed['"]/i.test(noComments);
    const numMatch = code.match(/having[\s\S]*?>\s*(\d+)/);
    const gteMatch = code.match(/having[\s\S]*?>=\s*(\d+)/);
    const threshold = numMatch ? Number(numMatch[1]) : gteMatch ? Number(gteMatch[1]) - 1 : null;

    if (!hasWhere) {
      return {
        returnedRows: hasGroup ? 24 : 120,
        reason: 'without filtering raw rows first',
      };
    }
    if (!hasFailed) {
      return {
        returnedRows: 0,
        reason: 'no rows matched your status filter',
      };
    }
    if (hasFailed && !hasGroup) {
      return {
        returnedRows: 48,
        reason: 'raw failed rows are still ungrouped',
      };
    }
    if (hasGroup && !hasHaving) {
      return {
        returnedRows: 18,
        reason: 'groups were not filtered by minimum count',
      };
    }
    if (threshold !== null && threshold > 10) {
      return {
        returnedRows: threshold >= 47 ? 0 : threshold >= 29 ? 1 : 2,
        reason: 'your HAVING threshold is higher than required',
      };
    }
    if (threshold !== null && threshold < 10) {
      return {
        returnedRows: Math.min(18, expectedRows + Math.max(1, 10 - threshold)),
        reason: 'your HAVING threshold is lower than required',
      };
    }
    return {
      returnedRows: 18,
      reason: 'check your grouping and HAVING condition',
    };
  }

  if (itemId === 'case-02') {
    const hasInnerJoin = /\binner\s+join\b/.test(code) || (/\bjoin\b/.test(code) && !/\bleft\s+(?:outer\s+)?join\b/.test(code));
    const hasLeftJoin = /\bleft\s+(?:outer\s+)?join\b/.test(code);
    const hasIsNull = /\bis\s+null\b/.test(code);
    const hasEqualsNull = /(?:=|!=|<>)\s*null\b/.test(code);
    const hasIsNotNull = /\bis\s+not\s+null\b/.test(code);

    if (hasEqualsNull) {
      return {
        returnedRows: 0,
        reason: '= NULL evaluates to UNKNOWN for every row',
      };
    }
    if (hasInnerJoin && hasIsNull) {
      return {
        returnedRows: 0,
        reason: 'INNER JOIN drops unmatched rows before WHERE runs',
      };
    }
    if (hasIsNotNull) {
      return {
        returnedRows: 38,
        reason: 'IS NOT NULL returns active rows instead of missing ones',
      };
    }
    if (hasLeftJoin && !hasIsNull) {
      return {
        returnedRows: 42,
        reason: 'both matched and unmatched rows are still included',
      };
    }
    if (!/\bjoin\b/.test(code)) {
      return {
        returnedRows: 42,
        reason: 'the second table has not been joined yet',
      };
    }
    if (hasInnerJoin) {
      return {
        returnedRows: 38,
        reason: 'only matched rows were returned',
      };
    }
    return {
      returnedRows: 42,
      reason: 'filter down to unmatched rows after the join',
    };
  }

  if (itemId === 'case-03') {
    const hasUser = /group\s+by[\s\S]*user_id/.test(code);
    const hasDate = /group\s+by[\s\S]*paid_on/.test(code);
    if (!hasGroup) {
      return {
        returnedRows: 96,
        reason: 'individual ledger rows are not grouped yet',
      };
    }
    if (hasUser && !hasDate) {
      return {
        returnedRows: hasHaving ? 11 : 61,
        reason: 'grouping by only one column merges different dates together',
      };
    }
    if (!hasHaving) {
      return {
        returnedRows: 94,
        reason: 'unique single-payout groups are still included',
      };
    }
    const numMatch = code.match(/having[\s\S]*?>\s*(\d+)/);
    if (numMatch && Number(numMatch[1]) > 1) {
      return {
        returnedRows: 0,
        reason: 'no pairs exceed that threshold',
      };
    }
    return {
      returnedRows: 94,
      reason: 'check both GROUP BY columns and your HAVING filter',
    };
  }

  if (itemId === 'case-04') {
    if (!/\blag\s*\(/.test(code)) {
      return {
        returnedRows: 340,
        reason: 'rows are returned without comparing prior timestamps',
      };
    }
    if (!/\bover\s*\(/.test(code)) {
      return {
        returnedRows: 0,
        reason: 'window functions require an OVER (...) clause',
      };
    }
    if (!/\bpartition\s+by\b/.test(code)) {
      return {
        returnedRows: 7,
        reason: 'without PARTITION BY, timelines bleed across different groups',
      };
    }
    return {
      returnedRows: 340,
      reason: 'check your window partitioning and ordering',
    };
  }

  if (itemId === 'drill-failed-filter') {
    if (!hasWhere) {
      return {
        returnedRows: 120,
        reason: 'all rows were returned without filtering',
      };
    }
    return {
      returnedRows: 0,
      reason: 'no rows matched your filter condition',
    };
  }

  if (itemId === 'drill-left-join') {
    if (/\binner\s+join\b/.test(code) || (/\bjoin\b/.test(code) && !/\bleft\s+(?:outer\s+)?join\b/.test(code))) {
      return {
        returnedRows: 38,
        reason: 'unmatched rows were dropped by the join',
      };
    }
    return {
      returnedRows: 42,
      reason: 'make sure the second table is joined with LEFT JOIN',
    };
  }

  if (itemId === 'drill-group-by') {
    if (!hasGroup) {
      return {
        returnedRows: 96,
        reason: 'rows are not grouped yet',
      };
    }
    if (!hasHaving) {
      return {
        returnedRows: 61,
        reason: 'groups with count 1 were not filtered out',
      };
    }
    return {
      returnedRows: 61,
      reason: 'check your grouping column and HAVING threshold',
    };
  }

  if (itemId === 'drill-rank-window') {
    if (hasGroup) {
      return {
        returnedRows: 4,
        reason: 'GROUP BY collapsed rows instead of keeping each row intact',
      };
    }
    return {
      returnedRows: 0,
      reason: 'window ranking could not be computed without OVER (...)',
    };
  }

  return null;
}

export function analyzeSqlError(
  rawCode: string,
  context: SqlErrorContext,
): SmartErrorDiagnostic[] {
  const noComments = stripComments(rawCode);
  const diagnostics: SmartErrorDiagnostic[] = [];

  const quoteBalance = checkUnmatchedQuotes(noComments);
  if (quoteBalance) diagnostics.push(quoteBalance);

  const parenBalance = checkUnbalancedParens(noComments);
  if (parenBalance) diagnostics.push(parenBalance);

  const doubleQuote = checkDoubleQuotedLiterals(noComments);
  if (doubleQuote) diagnostics.push(doubleQuote);

  if (!quoteBalance && !doubleQuote) {
    const unquoted = checkUnquotedStringLiteral(noComments, context.knownColumns);
    if (unquoted) diagnostics.push(unquoted);
  }

  const nullCmp = checkNullComparison(noComments);
  if (nullCmp) diagnostics.push(nullCmp);

  const whereHaving = checkAggregateInWhere(noComments);
  if (whereHaving) diagnostics.push(whereHaving);

  const missingGroup = checkMissingGroupBy(noComments);
  if (missingGroup) diagnostics.push(missingGroup);

  const hasFatalSqlError = Boolean(
    quoteBalance || parenBalance || doubleQuote || whereHaving || missingGroup,
  );
  if (!hasFatalSqlError) {
    const rowEstimate = estimateSqlRowCount(
      context.itemId,
      noComments,
      context.expectedRowCount,
    );
    if (rowEstimate && rowEstimate.returnedRows !== context.expectedRowCount) {
      const direction =
        rowEstimate.returnedRows > context.expectedRowCount
          ? 'too many rows'
          : 'too few rows';
      const advice =
        rowEstimate.returnedRows > context.expectedRowCount
          ? 'Check your filter condition or grouping.'
          : 'Check if your filter or join condition is too strict.';
      diagnostics.push({
        kind: 'row-count',
        label: `Returned ${rowEstimate.returnedRows} rows (expected ${context.expectedRowCount})`,
        detail: `Your query returned ${direction} — ${rowEstimate.reason}. ${advice}`,
      });
    }
  }

  return diagnostics;
}
