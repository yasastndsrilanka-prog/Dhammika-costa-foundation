export interface ReportTransactionLike {
  id?: string | number | null;
  direction?: string | null;
  receiptNo?: string | null;
  mNo?: string | number | null;
  date?: string | null;
  category?: string | null;
  amount?: number | string | null;
  details?: string | null;
  branchId?: string | number | null;
  loanId?: string | number | null;
  principal?: number | string | null;
  interest?: number | string | null;
  status?: string | null;
  mName?: string | null;
  mGroup?: string | null;
  mBranch?: string | null;
}

export interface ReportMemberLike {
  mNo?: string | number | null;
  name?: string | null;
  branchId?: string | number | null;
  groupId?: string | number | null;
  status?: string | null;
}

export interface LoanMatrixMonthColumn {
  id: string; // e.g. "2026-06" or "2026"
  yearLabel: string; // e.g. "2026"
  monthLabel: string; // e.g. "ජූනි"
}

export interface LoanMatrixMemberEntry {
  mNo: string;
  name: string;
  principalTotals: Record<string, number>;
  interestTotals: Record<string, number>;
  penaltyTotals: Record<string, number>;
  principalRowTotal: number;
  interestRowTotal: number;
  penaltyRowTotal: number;
  txCount: number;
}

export interface LoanMatrixGroupEntry {
  key: string;
  branch: string;
  name: string;
  members: Record<string, LoanMatrixMemberEntry>;
  principalColTotals: Record<string, number>;
  interestColTotals: Record<string, number>;
  penaltyColTotals: Record<string, number>;
  principalGroupTotal: number;
  interestGroupTotal: number;
  penaltyGroupTotal: number;
}

export interface LoanRepaymentMatrixResult {
  yearGroups: Array<{ yearLabel: string; cols: LoanMatrixMonthColumn[] }>;
  cols: LoanMatrixMonthColumn[];
  groups: LoanMatrixGroupEntry[];
  grandPrincipalTotal: number;
  grandInterestTotal: number;
  grandPenaltyTotal: number;
  grandCombinedTotal: number;
  totalMembers: number;
  unpaidMembers: number;
}

export interface IncomeExpenseAccountItem {
  code: string;
  name: string;
  label: string;
  amount: number;
}

export interface IncomeExpenditureReportData {
  titleYearLabel: string;
  branchLabel: string;
  periodStart: string;
  periodEnd: string;
  prevYearAsset: number;
  memberFees: number;
  interestIncome: number;
  finesIncome: number;
  otherIn: number;
  entranceFees: number;
  totalReceipts: number;
  officeExpenseBreakdown: IncomeExpenseAccountItem[];
  officeExpensesTotal: number;
  otherPayments: number;
  welfarePayments: number;
  officeExpenses: number;
  salaryPayments: number;
  totalPayments: number;
  prevLoansReceivable: number;
  fyLoansIssued: number;
  loansSubtotal: number;
  fyLoanPrincipalRepaid: number;
  closingLoansReceivable: number;
  closingCashAsset: number;
  closingNetAsset: number;
  grandAssetTotal: number;
}

export interface ReportBranchLike {
  id?: string | number | null;
  name?: string | null;
  status?: string | null;
  expenseSettings?: Record<string, string> | null;
}

export interface MemberLoanHistoryTimelineRow {
  id: string;
  date: string;
  receiptNo: string;
  kind: 'LOAN_ISSUE' | 'LOAN_REPAYMENT' | 'FINE';
  typeLabel: string;
  loanIssued: number;
  principalPaid: number;
  interestPaid: number;
  penaltyPaid: number;
  totalPaid: number;
  runningLoanBalance: number;
  details: string;
}

export interface MemberLoanHistoryRecord {
  loanId: string;
  receiptNo: string;
  issueDate: string;
  issuedAmount: number;
  principalRepaid: number;
  interestCollected: number;
  penaltyPaid: number;
  outstandingPrincipal: number;
  status: 'Settled' | 'Active';
}

export interface MemberLoanHistoryEntry {
  mNo: string;
  name: string;
  branchId: string;
  branchName: string;
  groupId: string;
  groupName: string;
  loanCount: number;
  activeLoanCount: number;
  totalLoansIssued: number;
  totalPrincipalRepaid: number;
  totalInterestCollected: number;
  totalLoanPenalty: number;
  totalFinesPaid: number;
  totalPenaltyAndFines: number;
  outstandingBalance: number;
  loans: MemberLoanHistoryRecord[];
  timelineRows: MemberLoanHistoryTimelineRow[];
}

export interface MemberLoanHistoryReportResult {
  members: MemberLoanHistoryEntry[];
  grandLoansIssued: number;
  grandPrincipalRepaid: number;
  grandInterestCollected: number;
  grandLoanPenalty: number;
  grandFinesPaid: number;
  grandPenaltyAndFines: number;
  grandOutstandingBalance: number;
  totalLoanCount: number;
  activeLoanCount: number;
}

const SINHALA_MONTHS: Record<string, string> = {
  '01': 'ජනවාරි',
  '02': 'පෙබරවාරි',
  '03': 'මාර්තු',
  '04': 'අප්‍රේල්',
  '05': 'මැයි',
  '06': 'ජූනි',
  '07': 'ජූලි',
  '08': 'අගෝස්තු',
  '09': 'සැප්තැම්බර්',
  '10': 'ඔක්තෝම්බර්',
  '11': 'නොවැම්බර්',
  '12': 'දෙසැම්බර්',
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function extractLoanRepaymentParts(tx: ReportTransactionLike): {
  principal: number;
  interest: number;
  penalty: number;
} {
  const hasExplicitAmount =
    tx.amount !== null && tx.amount !== undefined && String(tx.amount).trim() !== '';
  const hasExplicitPrincipal =
    tx.principal !== null && tx.principal !== undefined && String(tx.principal).trim() !== '';
  const hasExplicitInterest =
    tx.interest !== null && tx.interest !== undefined && String(tx.interest).trim() !== '';

  let principal = hasExplicitPrincipal ? round2(Number(tx.principal) || 0) : 0;
  let interest = hasExplicitInterest ? round2(Number(tx.interest) || 0) : 0;
  const amt = hasExplicitAmount ? round2(Number(tx.amount) || 0) : round2(principal + interest);

  if (!hasExplicitPrincipal && !hasExplicitInterest && amt > 0) {
    principal = amt;
  }

  let penalty = 0;
  const penMatch = String(tx.details || '').match(/Penalty:\s*(\d+(?:\.\d+)?)/i);
  if (penMatch && penMatch[1]) {
    penalty = round2(Number(penMatch[1]) || 0);
  }

  // Reconcile if transaction `amount` was edited down in History without updating `principal`/`interest`
  if (hasExplicitAmount && amt >= 0 && round2(principal + interest) > round2(amt + 0.009)) {
    if (principal <= 0 && interest > 0) {
      principal = 0;
      interest = amt;
      penalty = 0;
    } else if (interest <= 0 && principal > 0) {
      interest = 0;
      principal = amt;
      penalty = 0;
    } else {
      principal = Math.min(principal, amt);
      interest = round2(Math.min(interest, Math.max(0, amt - principal)));
      penalty = 0;
    }
  } else if (hasExplicitAmount && !penMatch && (hasExplicitPrincipal || hasExplicitInterest)) {
    const remainder = round2(amt - principal - interest);
    if (remainder > 0.009) penalty = remainder;
  }

  return {
    principal: round2(principal),
    interest: round2(interest),
    penalty: round2(penalty),
  };
}

/**
 * Generates ordered month columns matching Photo 3 (year-grouped Sinhala month headers).
 */
export function buildLoanReportColumns(params: {
  dateType: 'YEAR' | 'MONTH' | 'CUSTOM' | 'ALL';
  fyStartMonth: number;
  yFrom?: number;
  yTo?: number;
  rY?: string;
  rM?: string[];
  rF?: string;
  rT?: string;
  txDates?: string[];
}): LoanMatrixMonthColumn[] {
  const fyStart = params.fyStartMonth >= 1 && params.fyStartMonth <= 12 ? params.fyStartMonth : 1;

  if (params.dateType === 'MONTH') {
    const yr = String(params.rY || new Date().getFullYear());
    const months = [...(params.rM || [])].sort((a, b) => Number(a) - Number(b));
    return months.map((m) => {
      const mId = String(m).padStart(2, '0');
      return {
        id: `${yr}-${mId}`,
        yearLabel: yr,
        monthLabel: SINHALA_MONTHS[mId] || mId,
      };
    });
  }

  if (params.dateType === 'YEAR') {
    const yFrom = Number(params.yFrom || new Date().getFullYear());
    const yTo = Number(params.yTo || yFrom);
    if (yFrom === yTo) {
      const cols: LoanMatrixMonthColumn[] = [];
      for (let i = 0; i < 12; i++) {
        const mNum = ((fyStart - 1 + i) % 12) + 1;
        const actualYear = yFrom + Math.floor((fyStart - 1 + i) / 12);
        const mId = String(mNum).padStart(2, '0');
        cols.push({
          id: `${actualYear}-${mId}`,
          yearLabel: String(actualYear),
          monthLabel: SINHALA_MONTHS[mId] || mId,
        });
      }
      return cols;
    }

    // Multi-year range: if <= 24 months total span, show monthly columns; otherwise show Annual FY columns
    const spanMonths = (yTo - yFrom + 1) * 12;
    if (spanMonths <= 24) {
      const cols: LoanMatrixMonthColumn[] = [];
      for (let yr = yFrom; yr <= yTo; yr++) {
        for (let i = 0; i < 12; i++) {
          const mNum = ((fyStart - 1 + i) % 12) + 1;
          const actualYear = yr + Math.floor((fyStart - 1 + i) / 12);
          const mId = String(mNum).padStart(2, '0');
          cols.push({
            id: `${actualYear}-${mId}`,
            yearLabel: String(actualYear),
            monthLabel: SINHALA_MONTHS[mId] || mId,
          });
        }
      }
      return cols;
    }

    const cols: LoanMatrixMonthColumn[] = [];
    for (let yr = yFrom; yr <= yTo; yr++) {
      const fyLabel = fyStart === 1 ? `${yr}` : `${yr}-${yr + 1}`;
      cols.push({
        id: `FY:${fyLabel}`,
        yearLabel: 'වර්ෂය',
        monthLabel: fyLabel,
      });
    }
    return cols;
  }

  // CUSTOM / ALL
  let startYm = params.rF ? params.rF.slice(0, 7) : '';
  let endYm = params.rT ? params.rT.slice(0, 7) : '';
  const validDates = (params.txDates || []).filter((d) => /^\d{4}-\d{2}/.test(d)).sort();
  if (!startYm && validDates.length > 0) startYm = validDates[0].slice(0, 7);
  if (!endYm && validDates.length > 0) endYm = validDates[validDates.length - 1].slice(0, 7);

  if (startYm && endYm && startYm <= endYm) {
    const [sy, sm] = startYm.split('-').map(Number);
    const [ey, em] = endYm.split('-').map(Number);
    const diffMonths = (ey - sy) * 12 + (em - sm) + 1;
    if (diffMonths >= 1 && diffMonths <= 18) {
      const cols: LoanMatrixMonthColumn[] = [];
      for (let i = 0; i < diffMonths; i++) {
        const curY = sy + Math.floor((sm - 1 + i) / 12);
        const curM = ((sm - 1 + i) % 12) + 1;
        const mId = String(curM).padStart(2, '0');
        cols.push({
          id: `${curY}-${mId}`,
          yearLabel: String(curY),
          monthLabel: SINHALA_MONTHS[mId] || mId,
        });
      }
      return cols;
    }
  }

  // Fallback 12-month generic FY order
  const baseYr = validDates.length > 0 ? Number(validDates[0].slice(0, 4)) : new Date().getFullYear();
  const cols: LoanMatrixMonthColumn[] = [];
  for (let i = 0; i < 12; i++) {
    const mNum = ((fyStart - 1 + i) % 12) + 1;
    const actualYear = baseYr + Math.floor((fyStart - 1 + i) / 12);
    const mId = String(mNum).padStart(2, '0');
    cols.push({
      id: `M:${mId}`,
      yearLabel: 'සියලු කාලයන්',
      monthLabel: SINHALA_MONTHS[mId] || mId,
    });
  }
  return cols;
}

/**
 * Builds Detailed Loan Repayment Report data matching Photo 3:
 * Two rows per member: Row 1 = "ණය ලැබීම" (principal), Row 2 = "පොලිය" (interest),
 * grouped by Branch -> Group -> Member across year-grouped month columns.
 */
export function buildLoanRepaymentMatrixData(params: {
  transactions: ReportTransactionLike[];
  members: ReportMemberLike[];
  cols: LoanMatrixMonthColumn[];
  fyStartMonth: number;
  includeAllActiveMembers: boolean;
  includeFinesCategory?: boolean;
  withoutGroupSplit?: boolean;
  sessionBranchId: string;
  selectedBranchId: string;
  selectedGroupId: string;
  resolveBranchId: (val: unknown) => string;
  resolveGroupId: (val: unknown) => string;
  resolveBranchName: (val: unknown) => string;
  resolveGroupName: (val: unknown) => string;
}): LoanRepaymentMatrixResult {
  const { cols, fyStartMonth } = params;
  const includeFinesCategory = params.includeFinesCategory !== false;
  const withoutGroupSplit = Boolean(params.withoutGroupSplit);
  const colIdSet = new Set(cols.map((c) => c.id));
  const useFyBuckets = cols.some((c) => c.id.startsWith('FY:'));
  const useMonthOnlyBuckets = cols.some((c) => c.id.startsWith('M:'));

  const groupMap = new Map<string, LoanMatrixGroupEntry>();

  const ensureMember = (bRaw: unknown, gRaw: unknown, mNo: string, mName: string): LoanMatrixMemberEntry => {
    const bName = params.resolveBranchName(bRaw) || '-';
    const gName = withoutGroupSplit ? 'සියලුම සාමාජිකයින් (All Members)' : (params.resolveGroupName(gRaw) || '-');
    const gKey = withoutGroupSplit ? `${bName}|||__ALL_MEMBERS__` : `${bName}|||${gName}`;
    let group = groupMap.get(gKey);
    if (!group) {
      group = {
        key: gKey,
        branch: bName,
        name: gName,
        members: {},
        principalColTotals: {},
        interestColTotals: {},
        penaltyColTotals: {},
        principalGroupTotal: 0,
        interestGroupTotal: 0,
        penaltyGroupTotal: 0,
      };
      cols.forEach((c) => {
        group!.principalColTotals[c.id] = 0;
        group!.interestColTotals[c.id] = 0;
        group!.penaltyColTotals[c.id] = 0;
      });
      groupMap.set(gKey, group);
    }
    if (!group.members[mNo]) {
      group.members[mNo] = {
        mNo,
        name: mName || '-',
        principalTotals: {},
        interestTotals: {},
        penaltyTotals: {},
        principalRowTotal: 0,
        interestRowTotal: 0,
        penaltyRowTotal: 0,
        txCount: 0,
      };
    }
    return group.members[mNo];
  };

  if (params.includeAllActiveMembers) {
    const sessB =
      params.sessionBranchId && params.sessionBranchId !== 'ALL'
        ? String(params.resolveBranchId(params.sessionBranchId))
        : 'ALL';
    const selB =
      params.selectedBranchId && params.selectedBranchId !== 'ALL'
        ? String(params.resolveBranchId(params.selectedBranchId))
        : 'ALL';
    const selG =
      !withoutGroupSplit && params.selectedGroupId && params.selectedGroupId !== 'ALL'
        ? String(params.resolveGroupId(params.selectedGroupId))
        : 'ALL';

    for (const m of params.members) {
      if (!m || m.mNo === undefined || m.mNo === null || String(m.mNo).trim() === '') continue;
      const st = String(m.status || 'Active').trim().toLowerCase();
      if (st && st !== 'active') continue;
      const mb = String(params.resolveBranchId(m.branchId));
      const mg = String(params.resolveGroupId(m.groupId));
      if (sessB !== 'ALL' && mb !== sessB) continue;
      if (selB !== 'ALL' && mb !== selB) continue;
      if (selG !== 'ALL' && mg !== selG) continue;
      ensureMember(m.branchId, m.groupId, String(m.mNo), String(m.name || '-'));
    }
  }

  let grandPrincipalTotal = 0;
  let grandInterestTotal = 0;
  let grandPenaltyTotal = 0;

  for (const r of params.transactions) {
    if (String(r.status || '').trim().toLowerCase() === 'cancelled' || r.direction !== 'IN') continue;
    const isRepayment = r.category === 'Loan Repayment';
    const isFine = includeFinesCategory && r.category === 'Fines';
    if (!isRepayment && !isFine) continue;

    const txDate = String(r.date || '').trim();
    if (!txDate || txDate.length < 7) continue;

    let colKey = txDate.slice(0, 7);
    if (useFyBuckets) {
      const y = Number(txDate.slice(0, 4));
      const m = Number(txDate.slice(5, 7));
      const fy = m < fyStartMonth ? y - 1 : y;
      colKey = `FY:${fyStartMonth === 1 ? `${fy}` : `${fy}-${fy + 1}`}`;
    } else if (useMonthOnlyBuckets) {
      colKey = `M:${txDate.slice(5, 7)}`;
    }

    const memEntry = ensureMember(r.mBranch ?? r.branchId, r.mGroup ?? '-', String(r.mNo || '-'), String(r.mName || '-'));
    const bName = params.resolveBranchName(r.mBranch ?? r.branchId) || '-';
    const gName = withoutGroupSplit ? 'සියලුම සාමාජිකයින් (All Members)' : (params.resolveGroupName(r.mGroup ?? '-') || '-');
    const gKey = withoutGroupSplit ? `${bName}|||__ALL_MEMBERS__` : `${bName}|||${gName}`;
    const group = groupMap.get(gKey)!;

    let principal = 0;
    let interest = 0;
    let penalty = 0;
    if (isRepayment) {
      const parts = extractLoanRepaymentParts(r);
      principal = parts.principal;
      interest = parts.interest;
      penalty = parts.penalty;
    } else if (isFine) {
      penalty = round2(Number(r.amount) || 0);
    }

    memEntry.txCount += 1;

    if (colIdSet.has(colKey)) {
      memEntry.principalTotals[colKey] = round2((memEntry.principalTotals[colKey] || 0) + principal);
      memEntry.interestTotals[colKey] = round2((memEntry.interestTotals[colKey] || 0) + interest);
      memEntry.penaltyTotals[colKey] = round2((memEntry.penaltyTotals[colKey] || 0) + penalty);
      group.principalColTotals[colKey] = round2((group.principalColTotals[colKey] || 0) + principal);
      group.interestColTotals[colKey] = round2((group.interestColTotals[colKey] || 0) + interest);
      group.penaltyColTotals[colKey] = round2((group.penaltyColTotals[colKey] || 0) + penalty);
    }

    memEntry.principalRowTotal = round2(memEntry.principalRowTotal + principal);
    memEntry.interestRowTotal = round2(memEntry.interestRowTotal + interest);
    memEntry.penaltyRowTotal = round2(memEntry.penaltyRowTotal + penalty);
    group.principalGroupTotal = round2(group.principalGroupTotal + principal);
    group.interestGroupTotal = round2(group.interestGroupTotal + interest);
    group.penaltyGroupTotal = round2(group.penaltyGroupTotal + penalty);
    grandPrincipalTotal = round2(grandPrincipalTotal + principal);
    grandInterestTotal = round2(grandInterestTotal + interest);
    grandPenaltyTotal = round2(grandPenaltyTotal + penalty);
  }

  const groups = Array.from(groupMap.values()).sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));

  // Build consecutive year groups for colgroup/double-header rendering
  const yearGroups: Array<{ yearLabel: string; cols: LoanMatrixMonthColumn[] }> = [];
  for (const col of cols) {
    const last = yearGroups[yearGroups.length - 1];
    if (last && last.yearLabel === col.yearLabel) {
      last.cols.push(col);
    } else {
      yearGroups.push({ yearLabel: col.yearLabel, cols: [col] });
    }
  }

  let totalMembers = 0;
  let unpaidMembers = 0;
  for (const g of groups) {
    for (const mem of Object.values(g.members)) {
      totalMembers++;
      if (mem.txCount === 0 && mem.principalRowTotal <= 0 && mem.interestRowTotal <= 0 && mem.penaltyRowTotal <= 0) {
        unpaidMembers++;
      }
    }
  }

  return {
    yearGroups,
    cols,
    groups,
    grandPrincipalTotal,
    grandInterestTotal,
    grandPenaltyTotal,
    grandCombinedTotal: round2(grandPrincipalTotal + grandInterestTotal + grandPenaltyTotal),
    totalMembers,
    unpaidMembers,
  };
}

export function getSpecificTypeTransactionAmount(
  tx: ReportTransactionLike,
  specificType: string
): { matched: boolean; amount: number } {
  const cat = String(tx.category || '').trim();
  const amt = round2(Number(tx.amount) || 0);
  if (specificType === 'ALL') {
    return { matched: true, amount: amt };
  }
  if (specificType === 'Loan Interest') {
    if (tx.direction !== 'IN') return { matched: false, amount: 0 };
    if (cat === 'Loan Repayment') {
      const parts = extractLoanRepaymentParts(tx);
      return parts.interest > 0 ? { matched: true, amount: parts.interest } : { matched: false, amount: 0 };
    }
    if (cat === 'Interest' || cat === 'Loan Interest' || cat.toLowerCase().includes('interest')) {
      return amt > 0 ? { matched: true, amount: amt } : { matched: false, amount: 0 };
    }
    return { matched: false, amount: 0 };
  }
  if (specificType === 'Loan Repayment') {
    if (tx.direction === 'IN' && (cat === 'Loan Repayment' || cat === 'Fines')) {
      return { matched: true, amount: amt };
    }
    return { matched: false, amount: 0 };
  }
  return cat === specificType ? { matched: true, amount: amt } : { matched: false, amount: 0 };
}

export function buildBranchExpenseMap(
  branches: ReportBranchLike[],
  resolveBranchId: (val: unknown) => string
): Map<string, Record<string, string>> {
  const branchExpenseMap = new Map<string, Record<string, string>>();
  for (const b of branches || []) {
    const bId = String(resolveBranchId(b.id));
    const settings: Record<string, string> = {};
    if (b.expenseSettings && typeof b.expenseSettings === 'object') {
      for (const [k, v] of Object.entries(b.expenseSettings)) {
        settings[String(k).trim().toUpperCase()] = String(v || '').trim();
      }
    }
    branchExpenseMap.set(bId, settings);
  }
  return branchExpenseMap;
}

export function extractExpenseAccountInfo(
  tx: ReportTransactionLike,
  branchExpenseMap: Map<string, Record<string, string>>
): { code: string; name: string; label: string } {
  const details = String(tx.details || '').trim();
  const branchId = String(tx.branchId || '').trim();
  const branchAccs = branchExpenseMap.get(branchId) || {};

  // 1. Explicit "Account: CODE (Name)" format saved by payment.html
  const explicitMatch = details.match(/Account:\s*([A-Za-z0-9_-]+)(?:\s*\(([^)]+)\))?/i);
  if (explicitMatch && explicitMatch[1]) {
    const code = explicitMatch[1].trim().toUpperCase();
    const mappedName = branchAccs[code] || (explicitMatch[2] ? explicitMatch[2].trim() : '');
    const label = mappedName ? `${code} - ${mappedName}` : code;
    return { code, name: mappedName, label };
  }

  // 2. Prefix format like "E01 - Stationery & Printing" (used in seed/legacy rows)
  const prefixMatch = details.match(/^([A-Za-z0-9_-]+)\s*-\s*(.+)$/);
  if (prefixMatch && prefixMatch[1]) {
    const code = prefixMatch[1].trim().toUpperCase();
    if (branchAccs[code]) {
      return { code, name: branchAccs[code], label: `${code} - ${branchAccs[code]}` };
    }
  }

  // 3. Match any configured branch expense code or exact account name inside details
  const codes = Object.keys(branchAccs).sort();
  for (const code of codes) {
    const accName = branchAccs[code];
    const codeRegex = new RegExp(`\\b${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (codeRegex.test(details) || (accName && details.toLowerCase().includes(accName.toLowerCase()))) {
      return { code: code.toUpperCase(), name: accName, label: accName ? `${code.toUpperCase()} - ${accName}` : code.toUpperCase() };
    }
  }

  return { code: 'OTHER_OFFICE', name: 'වෙනත් කාර්යාල වියදම්', label: 'වෙනත් කාර්යාල වියදම්' };
}

/**
 * Builds Complete Income & Expenditure Statement (`අයවැය ලේඛනය`) matching the updated layout
 * with per-branch Office Expense Accounts from `branch.expenseSettings`.
 */
export function buildIncomeExpenditureReport(params: {
  transactions: ReportTransactionLike[];
  members: ReportMemberLike[];
  branches?: ReportBranchLike[];
  selectedBranchId: string;
  sessionBranchId: string;
  branchLabel: string;
  periodStart: string;
  periodEnd: string;
  titleYearLabel: string;
  resolveBranchId: (val: unknown) => string;
}): IncomeExpenditureReportData {
  const {
    transactions,
    members,
    branches = [],
    selectedBranchId,
    sessionBranchId,
    branchLabel,
    periodStart,
    periodEnd,
    titleYearLabel,
    resolveBranchId,
  } = params;

  const memberBranchMap = new Map<string, string>();
  for (const m of members) {
    if (m.mNo !== undefined && m.mNo !== null) {
      memberBranchMap.set(String(m.mNo), String(resolveBranchId(m.branchId)));
    }
  }

  const sessBranchNorm =
    sessionBranchId && sessionBranchId !== 'ALL' ? String(resolveBranchId(sessionBranchId)) : 'ALL';
  const selBranchNorm =
    selectedBranchId && selectedBranchId !== 'ALL' ? String(resolveBranchId(selectedBranchId)) : 'ALL';
  const effectiveBranchId = selBranchNorm !== 'ALL' ? selBranchNorm : sessBranchNorm;

  const branchExpenseMap = new Map<string, Record<string, string>>();
  const scopedBranches: ReportBranchLike[] = [];
  for (const b of branches) {
    const bId = String(resolveBranchId(b.id));
    const settings: Record<string, string> = {};
    if (b.expenseSettings && typeof b.expenseSettings === 'object') {
      for (const [k, v] of Object.entries(b.expenseSettings)) {
        settings[String(k).trim().toUpperCase()] = String(v || '').trim();
      }
    }
    branchExpenseMap.set(bId, settings);

    const isActiveBranch = !b.status || String(b.status).trim().toLowerCase() === 'active';
    if (effectiveBranchId !== 'ALL') {
      if (bId === effectiveBranchId) scopedBranches.push(b);
    } else if (isActiveBranch) {
      scopedBranches.push(b);
    }
  }

  // Build ordered office expense account buckets from scoped branches' expenseSettings
  const officeBuckets = new Map<string, IncomeExpenseAccountItem>();
  const ensureBucket = (key: string, code: string, name: string, label: string) => {
    if (!officeBuckets.has(key)) {
      officeBuckets.set(key, { code, name, label, amount: 0 });
    }
    return officeBuckets.get(key)!;
  };

  // Detect if multiple branches define the same code with different names when viewing ALL branches
  const codeNamesMap = new Map<string, Set<string>>();
  for (const b of scopedBranches) {
    const settings = branchExpenseMap.get(String(resolveBranchId(b.id))) || {};
    for (const [code, name] of Object.entries(settings)) {
      if (!codeNamesMap.has(code)) codeNamesMap.set(code, new Set());
      codeNamesMap.get(code)!.add(name);
    }
  }

  for (const b of scopedBranches) {
    const bId = String(resolveBranchId(b.id));
    const bName = String(b.name || bId).trim();
    const settings = branchExpenseMap.get(bId) || {};
    for (const code of Object.keys(settings).sort()) {
      const accName = settings[code];
      const hasNameCollision = effectiveBranchId === 'ALL' && (codeNamesMap.get(code)?.size || 0) > 1;
      const bucketKey = hasNameCollision ? `${bId}::${code}` : code;
      const label = hasNameCollision
        ? `[${bName}] ${code}${accName ? ` - ${accName}` : ''}`
        : `${code}${accName ? ` - ${accName}` : ''}`;
      ensureBucket(bucketKey, code, accName, label);
    }
  }

  const scopedTxs = transactions.filter((t) => {
    if (String(t.status || '').trim().toLowerCase() === 'cancelled') return false;
    const mB = t.mNo && memberBranchMap.has(String(t.mNo)) ? memberBranchMap.get(String(t.mNo))! : '';
    const txB = mB || String(resolveBranchId(t.branchId));
    if (sessBranchNorm !== 'ALL' && txB !== sessBranchNorm) return false;
    if (selBranchNorm !== 'ALL' && txB !== selBranchNorm) return false;
    return true;
  });

  let priorRevenueIn = 0;
  let priorRevenueOut = 0;
  let priorLoansIssued = 0;
  let priorLoansRepaid = 0;

  let memberFees = 0;
  let interestIncome = 0;
  let finesIncome = 0;
  let otherIn = 0;
  let entranceFees = 0;

  let welfarePayments = 0;
  let otherPayments = 0;
  let officeExpensesTotal = 0;
  let salaryPayments = 0;

  let fyLoansIssued = 0;
  let fyLoanPrincipalRepaid = 0;

  for (const t of scopedTxs) {
    const d = String(t.date || '').trim();
    if (!d) continue;
    if (periodEnd && d > periodEnd) continue;

    const amt = Number(t.amount) || 0;
    const cat = String(t.category || '').trim();
    const isBefore = Boolean(periodStart && d < periodStart);

    if (isBefore) {
      if (t.direction === 'IN') {
        if (cat === 'Loan Repayment') {
          const parts = extractLoanRepaymentParts(t);
          priorLoansRepaid = round2(priorLoansRepaid + parts.principal);
          priorRevenueIn = round2(priorRevenueIn + parts.interest + parts.penalty);
        } else {
          priorRevenueIn = round2(priorRevenueIn + amt);
        }
      } else if (t.direction === 'OUT') {
        if (cat === 'Loan Issue') {
          priorLoansIssued = round2(priorLoansIssued + amt);
        } else {
          priorRevenueOut = round2(priorRevenueOut + amt);
        }
      }
      continue;
    }

    // Within reporting period
    if (t.direction === 'IN') {
      if (cat === 'Membership Fee') {
        memberFees = round2(memberFees + amt);
      } else if (cat === 'Entrance Fee') {
        entranceFees = round2(entranceFees + amt);
      } else if (cat === 'Loan Repayment') {
        const parts = extractLoanRepaymentParts(t);
        fyLoanPrincipalRepaid = round2(fyLoanPrincipalRepaid + parts.principal);
        interestIncome = round2(interestIncome + parts.interest);
        finesIncome = round2(finesIncome + parts.penalty);
      } else if (cat === 'Interest' || cat.toLowerCase().includes('interest')) {
        interestIncome = round2(interestIncome + amt);
      } else if (cat === 'Fines') {
        finesIncome = round2(finesIncome + amt);
      } else {
        otherIn = round2(otherIn + amt);
      }
    } else if (t.direction === 'OUT') {
      if (cat === 'Loan Issue') {
        fyLoansIssued = round2(fyLoansIssued + amt);
      } else if (cat === 'Welfare Fund') {
        welfarePayments = round2(welfarePayments + amt);
      } else if (cat === 'Other') {
        otherPayments = round2(otherPayments + amt);
      } else {
        // Office Expenses / Office Salaries -> allocate into branch expense account breakdown
        const txB = String(resolveBranchId(t.branchId));
        const info = extractExpenseAccountInfo({ ...t, branchId: txB }, branchExpenseMap);
        const hasCollision = effectiveBranchId === 'ALL' && (codeNamesMap.get(info.code)?.size || 0) > 1;
        const candidateKey = hasCollision ? `${txB}::${info.code}` : info.code;
        let bucket = officeBuckets.get(candidateKey);
        if (!bucket) {
          const fallbackLabel =
            info.code === 'OTHER_OFFICE'
              ? info.name
              : info.name
                ? `${info.code} - ${info.name}`
                : info.code;
          bucket = ensureBucket(candidateKey, info.code, info.name, fallbackLabel);
        }
        bucket.amount = round2(bucket.amount + amt);
        officeExpensesTotal = round2(officeExpensesTotal + amt);
      }
    }
  }

  if (officeBuckets.size === 0) {
    ensureBucket('OTHER_OFFICE', 'GENERAL', 'සාමාන්‍ය කාර්යාල වියදම්', 'සාමාන්‍ය කාර්යාල වියදම්');
  }

  const officeExpenseBreakdown = Array.from(officeBuckets.values()).sort((a, b) => {
    if (a.code === 'OTHER_OFFICE' && b.code !== 'OTHER_OFFICE') return 1;
    if (b.code === 'OTHER_OFFICE' && a.code !== 'OTHER_OFFICE') return -1;
    return a.label.localeCompare(b.label, undefined, { numeric: true });
  });

  const prevYearAsset = round2(priorRevenueIn - priorRevenueOut);
  const totalReceipts = round2(memberFees + interestIncome + finesIncome + otherIn + entranceFees);
  const totalPayments = round2(officeExpensesTotal + otherPayments + welfarePayments);

  const prevLoansReceivable = round2(priorLoansIssued - priorLoansRepaid);
  const loansSubtotal = round2(prevLoansReceivable + fyLoansIssued);
  const closingLoansReceivable = round2(loansSubtotal - fyLoanPrincipalRepaid);

  const closingNetAsset = round2(prevYearAsset + totalReceipts - totalPayments);
  const closingCashAsset = round2(closingNetAsset - closingLoansReceivable);
  const grandAssetTotal = round2(prevYearAsset + totalReceipts);

  return {
    titleYearLabel,
    branchLabel,
    periodStart,
    periodEnd,
    prevYearAsset,
    memberFees,
    interestIncome,
    finesIncome,
    otherIn,
    entranceFees,
    totalReceipts,
    officeExpenseBreakdown,
    officeExpensesTotal,
    otherPayments,
    welfarePayments,
    officeExpenses: officeExpensesTotal,
    salaryPayments,
    totalPayments,
    prevLoansReceivable,
    fyLoansIssued,
    loansSubtotal,
    fyLoanPrincipalRepaid,
    closingLoansReceivable,
    closingCashAsset,
    closingNetAsset,
    grandAssetTotal,
  };
}

/**
 * Builds complete Member Loan & Repayment History Report (Pre-Loan Credit History)
 * summarizing each member's loans issued, principal repaid, interest collected, and penalties/fines paid.
 */
export function buildMemberLoanHistoryReport(params: {
  transactions: ReportTransactionLike[];
  members: ReportMemberLike[];
  sessionBranchId: string;
  selectedBranchId: string;
  selectedGroupId: string;
  memberFilterMode: 'ALL' | 'PAID_ONLY' | 'NOT_PAID' | 'SPECIFIC';
  specificMemberNo?: string;
  periodStart?: string;
  periodEnd?: string;
  resolveBranchId: (val: unknown) => string;
  resolveGroupId: (val: unknown) => string;
  resolveBranchName: (val: unknown) => string;
  resolveGroupName: (val: unknown) => string;
}): MemberLoanHistoryReportResult {
  const {
    transactions,
    members,
    sessionBranchId,
    selectedBranchId,
    selectedGroupId,
    memberFilterMode,
    specificMemberNo,
    periodStart = '',
    periodEnd = '',
    resolveBranchId,
    resolveGroupId,
    resolveBranchName,
    resolveGroupName,
  } = params;

  const sessB =
    sessionBranchId && sessionBranchId !== 'ALL' ? String(resolveBranchId(sessionBranchId)) : 'ALL';
  const selB =
    selectedBranchId && selectedBranchId !== 'ALL' ? String(resolveBranchId(selectedBranchId)) : 'ALL';
  const selG =
    selectedGroupId && selectedGroupId !== 'ALL' ? String(resolveGroupId(selectedGroupId)) : 'ALL';

  const memberMap = new Map<string, ReportMemberLike>();
  for (const m of members) {
    if (m.mNo !== undefined && m.mNo !== null && String(m.mNo).trim() !== '') {
      memberMap.set(String(m.mNo), m);
    }
  }

  const entryMap = new Map<string, MemberLoanHistoryEntry>();
  const ensureMemberEntry = (
    mNo: string,
    fallbackName = '-',
    fallbackBranch: unknown = '',
    fallbackGroup: unknown = ''
  ): MemberLoanHistoryEntry => {
    let entry = entryMap.get(mNo);
    if (!entry) {
      const mObj = memberMap.get(mNo);
      const bId = String(resolveBranchId(mObj?.branchId ?? fallbackBranch));
      const gId = String(resolveGroupId(mObj?.groupId ?? fallbackGroup));
      entry = {
        mNo,
        name: String(mObj?.name || fallbackName || '-'),
        branchId: bId,
        branchName: resolveBranchName(bId) || '-',
        groupId: gId,
        groupName: resolveGroupName(gId) || '-',
        loanCount: 0,
        activeLoanCount: 0,
        totalLoansIssued: 0,
        totalPrincipalRepaid: 0,
        totalInterestCollected: 0,
        totalLoanPenalty: 0,
        totalFinesPaid: 0,
        totalPenaltyAndFines: 0,
        outstandingBalance: 0,
        loans: [],
        timelineRows: [],
      };
      entryMap.set(mNo, entry);
    }
    return entry;
  };

  if (memberFilterMode === 'SPECIFIC' && specificMemberNo) {
    const specNo = String(specificMemberNo);
    const mObj = memberMap.get(specNo);
    if (mObj) {
      ensureMemberEntry(specNo, String(mObj.name || '-'), mObj.branchId, mObj.groupId);
    }
  } else if (memberFilterMode === 'ALL' || memberFilterMode === 'NOT_PAID') {
    for (const m of members) {
      if (!m || m.mNo === undefined || m.mNo === null || String(m.mNo).trim() === '') continue;
      const st = String(m.status || 'Active').trim().toLowerCase();
      if (st && st !== 'active') continue;
      const mb = String(resolveBranchId(m.branchId));
      const mg = String(resolveGroupId(m.groupId));
      if (sessB !== 'ALL' && mb !== sessB) continue;
      if (selB !== 'ALL' && mb !== selB) continue;
      if (selG !== 'ALL' && mg !== selG) continue;
      ensureMemberEntry(String(m.mNo), String(m.name || '-'), m.branchId, m.groupId);
    }
  }

  const relevantTxs = (transactions || [])
    .filter((t) => {
      if (String(t.status || '').trim().toLowerCase() === 'cancelled') return false;
      const cat = String(t.category || '').trim();
      const isLoanIssue = t.direction === 'OUT' && cat === 'Loan Issue';
      const isLoanRepayment = t.direction === 'IN' && cat === 'Loan Repayment';
      const isFine = t.direction === 'IN' && cat === 'Fines';
      if (!isLoanIssue && !isLoanRepayment && !isFine) return false;

      const mNo = String(t.mNo || '').trim();
      if (!mNo || mNo === '-') return false;

      if (memberFilterMode === 'SPECIFIC' && specificMemberNo && mNo !== String(specificMemberNo)) {
        return false;
      }

      const d = String(t.date || '').trim();
      if (periodStart && d && d < periodStart) return false;
      if (periodEnd && d && d > periodEnd) return false;

      const mObj = memberMap.get(mNo);
      const mb = String(resolveBranchId(mObj?.branchId ?? t.mBranch ?? t.branchId));
      const mg = String(resolveGroupId(mObj?.groupId ?? t.mGroup ?? '-'));
      if (sessB !== 'ALL' && mb !== sessB) return false;
      if (selB !== 'ALL' && mb !== selB) return false;
      if (selG !== 'ALL' && mg !== selG) return false;

      return true;
    })
    .sort((a, b) => {
      const da = String(a.date || '');
      const db = String(b.date || '');
      if (da !== db) return da.localeCompare(db);
      const order = (tx: ReportTransactionLike) => (tx.category === 'Loan Issue' ? 0 : tx.category === 'Loan Repayment' ? 1 : 2);
      const oa = order(a);
      const ob = order(b);
      if (oa !== ob) return oa - ob;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

  // Group transactions per member
  const txsByMember = new Map<string, ReportTransactionLike[]>();
  for (const t of relevantTxs) {
    const mNo = String(t.mNo || '').trim();
    ensureMemberEntry(mNo, String(t.mName || '-'), t.mBranch ?? t.branchId, t.mGroup ?? '-');
    if (!txsByMember.has(mNo)) txsByMember.set(mNo, []);
    txsByMember.get(mNo)!.push(t);
  }

  for (const [mNo, mTxs] of txsByMember.entries()) {
    const entry = entryMap.get(mNo)!;
    const loanMap = new Map<string, MemberLoanHistoryRecord>();
    let runningBalance = 0;

    for (const t of mTxs) {
      const cat = String(t.category || '').trim();
      const txId = String(t.id || '');
      const txDate = String(t.date || '');
      const receiptNo = String(t.receiptNo || '-');
      const details = String(t.details || '').trim();

      if (cat === 'Loan Issue') {
        const amt = round2(Number(t.amount) || 0);
        runningBalance = round2(runningBalance + amt);
        entry.totalLoansIssued = round2(entry.totalLoansIssued + amt);
        const rec: MemberLoanHistoryRecord = {
          loanId: txId,
          receiptNo,
          issueDate: txDate,
          issuedAmount: amt,
          principalRepaid: 0,
          interestCollected: 0,
          penaltyPaid: 0,
          outstandingPrincipal: amt,
          status: amt > 0 ? 'Active' : 'Settled',
        };
        loanMap.set(txId, rec);
        entry.loans.push(rec);
        entry.timelineRows.push({
          id: txId,
          date: txDate,
          receiptNo,
          kind: 'LOAN_ISSUE',
          typeLabel: 'ණය ගැනීම (Loan Issue)',
          loanIssued: amt,
          principalPaid: 0,
          interestPaid: 0,
          penaltyPaid: 0,
          totalPaid: 0,
          runningLoanBalance: runningBalance,
          details: details || `Loan ID: ${txId}`,
        });
      } else if (cat === 'Loan Repayment') {
        const parts = extractLoanRepaymentParts(t);
        const totalPaid = round2(Number(t.amount) || parts.principal + parts.interest + parts.penalty);
        runningBalance = Math.max(0, round2(runningBalance - parts.principal));

        entry.totalPrincipalRepaid = round2(entry.totalPrincipalRepaid + parts.principal);
        entry.totalInterestCollected = round2(entry.totalInterestCollected + parts.interest);
        entry.totalLoanPenalty = round2(entry.totalLoanPenalty + parts.penalty);

        const linkedLoan = t.loanId ? loanMap.get(String(t.loanId)) : undefined;
        if (linkedLoan) {
          linkedLoan.principalRepaid = round2(linkedLoan.principalRepaid + parts.principal);
          linkedLoan.interestCollected = round2(linkedLoan.interestCollected + parts.interest);
          linkedLoan.penaltyPaid = round2(linkedLoan.penaltyPaid + parts.penalty);
          linkedLoan.outstandingPrincipal = Math.max(0, round2(linkedLoan.issuedAmount - linkedLoan.principalRepaid));
          linkedLoan.status = linkedLoan.outstandingPrincipal > 0.009 ? 'Active' : 'Settled';
        }

        entry.timelineRows.push({
          id: txId,
          date: txDate,
          receiptNo,
          kind: 'LOAN_REPAYMENT',
          typeLabel: 'ණය ගෙවීම (Repayment)',
          loanIssued: 0,
          principalPaid: parts.principal,
          interestPaid: parts.interest,
          penaltyPaid: parts.penalty,
          totalPaid,
          runningLoanBalance: runningBalance,
          details: details || (t.loanId ? `Loan ID: ${t.loanId}` : '-'),
        });
      } else if (cat === 'Fines') {
        const amt = round2(Number(t.amount) || 0);
        entry.totalFinesPaid = round2(entry.totalFinesPaid + amt);
        entry.timelineRows.push({
          id: txId,
          date: txDate,
          receiptNo,
          kind: 'FINE',
          typeLabel: 'දඩ ගෙවීම (Fine)',
          loanIssued: 0,
          principalPaid: 0,
          interestPaid: 0,
          penaltyPaid: amt,
          totalPaid: amt,
          runningLoanBalance: runningBalance,
          details: details || 'Fine',
        });
      }
    }

    entry.loanCount = entry.loans.length;
    entry.activeLoanCount = entry.loans.filter((l) => l.status === 'Active').length;
    entry.totalPenaltyAndFines = round2(entry.totalLoanPenalty + entry.totalFinesPaid);
    entry.outstandingBalance = Math.max(0, round2(entry.totalLoansIssued - entry.totalPrincipalRepaid));
  }

  const resultMembers = Array.from(entryMap.values())
    .filter((e) => {
      if (memberFilterMode === 'PAID_ONLY') {
        return e.timelineRows.length > 0;
      }
      if (memberFilterMode === 'NOT_PAID') {
        return e.timelineRows.filter((r) => r.kind === 'LOAN_REPAYMENT').length === 0;
      }
      return true;
    })
    .sort((a, b) => a.mNo.localeCompare(b.mNo, undefined, { numeric: true }));

  let grandLoansIssued = 0;
  let grandPrincipalRepaid = 0;
  let grandInterestCollected = 0;
  let grandLoanPenalty = 0;
  let grandFinesPaid = 0;
  let grandPenaltyAndFines = 0;
  let grandOutstandingBalance = 0;
  let totalLoanCount = 0;
  let activeLoanCount = 0;

  for (const m of resultMembers) {
    grandLoansIssued = round2(grandLoansIssued + m.totalLoansIssued);
    grandPrincipalRepaid = round2(grandPrincipalRepaid + m.totalPrincipalRepaid);
    grandInterestCollected = round2(grandInterestCollected + m.totalInterestCollected);
    grandLoanPenalty = round2(grandLoanPenalty + m.totalLoanPenalty);
    grandFinesPaid = round2(grandFinesPaid + m.totalFinesPaid);
    grandPenaltyAndFines = round2(grandPenaltyAndFines + m.totalPenaltyAndFines);
    grandOutstandingBalance = round2(grandOutstandingBalance + m.outstandingBalance);
    totalLoanCount += m.loanCount;
    activeLoanCount += m.activeLoanCount;
  }

  return {
    members: resultMembers,
    grandLoansIssued,
    grandPrincipalRepaid,
    grandInterestCollected,
    grandLoanPenalty,
    grandFinesPaid,
    grandPenaltyAndFines,
    grandOutstandingBalance,
    totalLoanCount,
    activeLoanCount,
  };
}

export type ReportModeType =
  | 'DETAILED'
  | 'SUMMARY_BRANCH'
  | 'SUMMARY_GROUP'
  | 'INCOME_EXPENDITURE'
  | 'MEMBER_LOAN_HISTORY';

export type ReportDateFilterType = 'YEAR' | 'MONTH' | 'CUSTOM' | 'ALL';

/**
 * Formats outer boundary year range for all report headings without repeating intermediate FY pairs
 * (e.g., 2024 to 2026 with fyStartMonth=3 -> "2024 සිට 2027", 2026 with fyStartMonth=1 -> "2026").
 */
export function formatReportYearRangeTitle(
  yFrom: number,
  yTo: number,
  fyStartMonth: number
): string {
  const safeFrom = Number(yFrom) || new Date().getFullYear();
  const safeTo = Number(yTo) || safeFrom;
  const safeFy = fyStartMonth >= 1 && fyStartMonth <= 12 ? fyStartMonth : 1;
  if (safeFrom === safeTo && safeFy === 1) {
    return `${safeFrom}`;
  }
  const endYear = safeFy === 1 ? safeTo : safeTo + 1;
  return `${safeFrom} සිට ${endYear}`;
}

export function buildReportTitleText(params: {
  mode: ReportModeType;
  cat: 'IN' | 'OUT' | 'ALL';
  sub: string;
  dateType: ReportDateFilterType;
  fyStartMonth: number;
  yFrom?: number;
  yTo?: number;
  rY?: string;
  rM?: string[];
  rF?: string;
  rT?: string;
  branchLabel?: string;
}): string {
  const baseNameMap: Record<string, string> = {
    'Entrance Fee': 'ඇතුලත්වීමේ ගාස්තු',
    'Membership Fee': 'සාමාජික මුදල්',
    'Loan Repayment': 'ණය ආපසු ගෙවීම්',
    'Loan Interest': 'පොලිය ලැබීම්',
    Fines: 'දඩ මුදල්',
    'Welfare Fund': 'සුබසාධක අරමුදල් ගෙවීම්',
    'Loan Issue': 'ණය නිකුත් කිරීම්',
    'Office Expenses': 'කාර්යාලීය වියදම්',
    Other: 'වෙනත් ගනුදෙනු',
  };

  let baseName = '';
  if (params.sub && params.sub !== 'ALL') {
    baseName = baseNameMap[params.sub] || params.sub;
  } else if (params.cat === 'IN') {
    baseName = 'මුදල් ලැබීම්';
  } else if (params.cat === 'OUT') {
    baseName = 'මුදල් ගෙවීම්';
  } else {
    baseName = 'පූර්ණ ගනුදෙනු';
  }

  let freqPrefix = '';
  let periodStr = 'සියලුම කාලයන්';

  if (params.dateType === 'MONTH') {
    freqPrefix = 'මාසික';
    const sortedM = [...(params.rM || [])].sort((a, b) => Number(a) - Number(b));
    const yr = parseInt(String(params.rY || new Date().getFullYear()), 10);
    const firstM = String(sortedM[0] || '01').padStart(2, '0');
    const lastM = String(sortedM[sortedM.length - 1] || '12').padStart(2, '0');
    const lastDay = new Date(yr, parseInt(lastM, 10), 0).getDate();
    periodStr = `${yr}-${firstM}-01 සිට ${yr}-${lastM}-${String(lastDay).padStart(2, '0')}`;
  } else if (params.dateType === 'YEAR') {
    freqPrefix = 'වාර්ෂික';
    const yFrom = Number(params.yFrom || new Date().getFullYear());
    const yTo = Number(params.yTo || yFrom);
    periodStr = formatReportYearRangeTitle(yFrom, yTo, params.fyStartMonth);
  } else if (params.dateType === 'CUSTOM') {
    const rF = String(params.rF || '').trim();
    const rT = String(params.rT || '').trim();
    if (rF && rT) {
      freqPrefix = 'මාසික';
      periodStr = `${rF} සිට ${rT}`;
    } else if (rT) {
      periodStr = `සිට ${rT}`;
    } else if (rF) {
      periodStr = `${rF} සිට`;
    } else {
      periodStr = 'සියලුම කාලයන්';
    }
  }

  if (params.mode === 'INCOME_EXPENDITURE') {
    const branchSuffix = params.branchLabel ? ` (${params.branchLabel})` : '';
    return `අයවැය ලේඛනය ${periodStr}${branchSuffix}`.trim();
  }

  if (params.mode === 'MEMBER_LOAN_HISTORY') {
    const freqPart = freqPrefix ? `${freqPrefix} ` : '';
    const branchPart = params.branchLabel ? ` - ${params.branchLabel}` : '';
    return `${freqPart}සාමාජික ණය ඉතිහාස වාර්තාව${branchPart} - ${periodStr}`.trim();
  }

  const typeWithFreq = freqPrefix ? `${freqPrefix} ${baseName}` : baseName;
  if (params.mode === 'SUMMARY_BRANCH') {
    return `ශාඛා සාරාංශ වාර්තාව - ${typeWithFreq} - ${periodStr}`;
  }
  if (params.mode === 'SUMMARY_GROUP') {
    return `කණ්ඩායම් සාරාංශ වාර්තාව - ${typeWithFreq} - ${periodStr}`;
  }
  return `${typeWithFreq} වාර්තාව - ${periodStr}`;
}

export interface AllTypesSummaryRow {
  key: string;
  label: string;
  totals: Record<string, number>;
  rowTotal: number;
}

export interface AllTypesSummaryTable {
  direction: 'IN' | 'OUT';
  col1Header: string;
  rows: AllTypesSummaryRow[];
  colTotals: Record<string, number>;
  grandTotal: number;
}

export function buildAllTypesSummaryBreakdown(params: {
  transactions: ReportTransactionLike[];
  direction: 'IN' | 'OUT';
  dateType: ReportDateFilterType;
  cols: Array<{ id: string; label?: string; year?: string }>;
  fyStartMonth: number;
}): AllTypesSummaryTable {
  const { transactions, direction, dateType, cols, fyStartMonth } = params;
  const safeFy = fyStartMonth >= 1 && fyStartMonth <= 12 ? fyStartMonth : 1;

  const rowDefs: Array<{ key: string; label: string }> =
    direction === 'IN'
      ? [
          { key: 'Membership Fee', label: 'සාමාජික මුදල් ලැබීම්' },
          { key: 'Loan Interest', label: 'පොලිය ලැබීම්' },
          { key: 'Fines', label: 'දඩ මුදල් ලැබීම්' },
          { key: 'Other', label: 'වෙනත් ලැබීම්' },
          { key: 'Entrance Fee', label: 'ඇතුලත් වීමේ මුදල් ලැබීම්' },
          { key: 'Loan Principal', label: 'ණය ආපසු ගෙවීම් (ප්‍රාග්ධනය)' },
        ]
      : [
          { key: 'Welfare Fund', label: 'සුබසාධක ගෙවීම්' },
          { key: 'Loan Issue', label: 'ණය ලබාදීම්' },
          { key: 'Office Expenses', label: 'කාර්යාලීය වියදම්' },
          { key: 'Other', label: 'වෙනත් ගෙවීම්' },
        ];

  const rowMap = new Map<string, AllTypesSummaryRow>();
  for (const def of rowDefs) {
    const totals: Record<string, number> = {};
    for (const c of cols) totals[c.id] = 0;
    rowMap.set(def.key, { key: def.key, label: def.label, totals, rowTotal: 0 });
  }

  const colTotals: Record<string, number> = {};
  for (const c of cols) colTotals[c.id] = 0;
  const colIdSet = new Set(cols.map((c) => c.id));

  const resolvePeriodColKey = (dateStr: string): string => {
    const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})/);
    if (!m) return '';
    const yr = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    if (dateType === 'YEAR') {
      const fyStartYr = mo < safeFy ? yr - 1 : yr;
      return safeFy === 1 ? `${fyStartYr}` : `${fyStartYr}-${fyStartYr + 1}`;
    }
    if (dateType === 'MONTH') {
      return `${m[1]}-${m[2]}`;
    }
    return m[2];
  };

  const addVal = (rowKey: string, colKey: string, amount: number) => {
    if (!amount) return;
    const row = rowMap.get(rowKey);
    if (!row) return;
    if (colIdSet.has(colKey)) {
      row.totals[colKey] = round2((row.totals[colKey] || 0) + amount);
      colTotals[colKey] = round2((colTotals[colKey] || 0) + amount);
    }
    row.rowTotal = round2(row.rowTotal + amount);
  };

  for (const tx of transactions || []) {
    if (String(tx.status || '').trim().toLowerCase() === 'cancelled') continue;
    if (tx.direction !== direction) continue;
    const colKey = resolvePeriodColKey(String(tx.date || ''));
    const cat = String(tx.category || '').trim();
    const amt = round2(Number(tx.amount) || 0);

    if (direction === 'IN') {
      if (cat === 'Membership Fee') {
        addVal('Membership Fee', colKey, amt);
      } else if (cat === 'Entrance Fee') {
        addVal('Entrance Fee', colKey, amt);
      } else if (cat === 'Loan Repayment') {
        const parts = extractLoanRepaymentParts(tx);
        if (parts.interest > 0) addVal('Loan Interest', colKey, parts.interest);
        if (parts.penalty > 0) addVal('Fines', colKey, parts.penalty);
        if (parts.principal > 0) addVal('Loan Principal', colKey, parts.principal);
      } else if (cat === 'Interest' || cat === 'Loan Interest' || cat.toLowerCase().includes('interest')) {
        addVal('Loan Interest', colKey, amt);
      } else if (cat === 'Fines') {
        addVal('Fines', colKey, amt);
      } else {
        addVal('Other', colKey, amt);
      }
    } else {
      if (cat === 'Welfare Fund') {
        addVal('Welfare Fund', colKey, amt);
      } else if (cat === 'Loan Issue') {
        addVal('Loan Issue', colKey, amt);
      } else if (cat === 'Office Expenses' || cat === 'Office Salaries') {
        addVal('Office Expenses', colKey, amt);
      } else {
        addVal('Other', colKey, amt);
      }
    }
  }

  let rows = rowDefs.map((d) => rowMap.get(d.key)!);
  if (direction === 'IN') {
    const loanPrinRow = rowMap.get('Loan Principal');
    if (loanPrinRow && loanPrinRow.rowTotal <= 0) {
      rows = rows.filter((r) => r.key !== 'Loan Principal');
    }
  }

  const grandTotal = round2(rows.reduce((sum, r) => sum + r.rowTotal, 0));

  return {
    direction,
    col1Header: direction === 'IN' ? 'Incomes (මුදල් ලැබීම්)' : 'Payments (මුදල් ගෙවීම්)',
    rows,
    colTotals,
    grandTotal,
  };
}

export interface NotPaidSummaryRow {
  key: string;
  branchId: string;
  branchName: string;
  groupId: string;
  groupName: string;
  activeCount: number;
  paidCount: number;
  unpaidCount: number;
  unpaidMembers: Array<{ mNo: string; name: string }>;
}

export interface NotPaidSummaryResult {
  rows: NotPaidSummaryRow[];
  totalActive: number;
  totalPaid: number;
  totalUnpaid: number;
}

export function buildNotPaidSummaryReport(params: {
  members: ReportMemberLike[];
  paidTransactions: ReportTransactionLike[];
  mode: 'SUMMARY_BRANCH' | 'SUMMARY_GROUP';
  sessionBranchId: string;
  selectedBranchId: string;
  selectedGroupId: string;
  withoutGroupSplit?: boolean;
  resolveBranchId: (val: unknown) => string;
  resolveGroupId: (val: unknown) => string;
  resolveBranchName: (val: unknown) => string;
  resolveGroupName: (val: unknown) => string;
}): NotPaidSummaryResult {
  const {
    members,
    paidTransactions,
    mode,
    sessionBranchId,
    selectedBranchId,
    selectedGroupId,
    withoutGroupSplit = false,
    resolveBranchId,
    resolveGroupId,
    resolveBranchName,
    resolveGroupName,
  } = params;

  const sessB =
    sessionBranchId && sessionBranchId !== 'ALL' ? String(resolveBranchId(sessionBranchId)) : 'ALL';
  const selB =
    selectedBranchId && selectedBranchId !== 'ALL' ? String(resolveBranchId(selectedBranchId)) : 'ALL';
  const selG =
    !withoutGroupSplit && selectedGroupId && selectedGroupId !== 'ALL'
      ? String(resolveGroupId(selectedGroupId))
      : 'ALL';

  const paidMemberNos = new Set<string>();
  for (const tx of paidTransactions || []) {
    if (String(tx.status || '').trim().toLowerCase() === 'cancelled') continue;
    const mNo = String(tx.mNo || '').trim();
    if (mNo && mNo !== '-') {
      paidMemberNos.add(mNo);
    }
  }

  const bucketMap = new Map<string, NotPaidSummaryRow>();

  for (const m of members || []) {
    if (!m || m.mNo === undefined || m.mNo === null || String(m.mNo).trim() === '') continue;
    const st = String(m.status || 'Active').trim().toLowerCase();
    if (st && st !== 'active') continue;

    const bId = String(resolveBranchId(m.branchId));
    const gId = String(resolveGroupId(m.groupId));
    if (sessB !== 'ALL' && bId !== sessB) continue;
    if (selB !== 'ALL' && bId !== selB) continue;
    if (mode === 'SUMMARY_GROUP' && selG !== 'ALL' && gId !== selG) continue;

    const bName = resolveBranchName(bId) || '-';
    const gName =
      mode === 'SUMMARY_BRANCH'
        ? '-'
        : withoutGroupSplit
          ? 'සියලුම සාමාජිකයින් (All Members)'
          : resolveGroupName(gId) || '-';

    const bucketKey =
      mode === 'SUMMARY_BRANCH'
        ? bId
        : withoutGroupSplit
          ? `${bId}|||__ALL_MEMBERS__`
          : `${bId}|||${gId}`;

    let row = bucketMap.get(bucketKey);
    if (!row) {
      row = {
        key: bucketKey,
        branchId: bId,
        branchName: bName,
        groupId: mode === 'SUMMARY_BRANCH' || withoutGroupSplit ? 'ALL' : gId,
        groupName: gName,
        activeCount: 0,
        paidCount: 0,
        unpaidCount: 0,
        unpaidMembers: [],
      };
      bucketMap.set(bucketKey, row);
    }

    const mNo = String(m.mNo).trim();
    row.activeCount += 1;
    if (paidMemberNos.has(mNo)) {
      row.paidCount += 1;
    } else {
      row.unpaidCount += 1;
      row.unpaidMembers.push({ mNo, name: String(m.name || '-') });
    }
  }

  let totalActive = 0;
  let totalPaid = 0;
  let totalUnpaid = 0;

  const rows: NotPaidSummaryRow[] = [];
  for (const row of bucketMap.values()) {
    totalActive += row.activeCount;
    totalPaid += row.paidCount;
    totalUnpaid += row.unpaidCount;
    if (row.unpaidCount > 0) {
      row.unpaidMembers.sort((a, b) => a.mNo.localeCompare(b.mNo, undefined, { numeric: true }));
      rows.push(row);
    }
  }

  rows.sort((a, b) => {
    const bCmp = a.branchName.localeCompare(b.branchName, undefined, { numeric: true });
    if (bCmp !== 0) return bCmp;
    return a.groupName.localeCompare(b.groupName, undefined, { numeric: true });
  });

  return {
    rows,
    totalActive,
    totalPaid,
    totalUnpaid,
  };
}

