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
  principalRowTotal: number;
  interestRowTotal: number;
  txCount: number;
}

export interface LoanMatrixGroupEntry {
  key: string;
  branch: string;
  name: string;
  members: Record<string, LoanMatrixMemberEntry>;
  principalColTotals: Record<string, number>;
  interestColTotals: Record<string, number>;
  principalGroupTotal: number;
  interestGroupTotal: number;
}

export interface LoanRepaymentMatrixResult {
  yearGroups: Array<{ yearLabel: string; cols: LoanMatrixMonthColumn[] }>;
  cols: LoanMatrixMonthColumn[];
  groups: LoanMatrixGroupEntry[];
  grandPrincipalTotal: number;
  grandInterestTotal: number;
  grandCombinedTotal: number;
  totalMembers: number;
  unpaidMembers: number;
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
  totalReceipts: number;
  welfarePayments: number;
  officeExpenses: number;
  salaryPayments: number;
  totalPayments: number;
  prevLoansReceivable: number;
  fyLoansIssued: number;
  loansSubtotal: number;
  fyLoanPrincipalRepaid: number;
  closingLoansReceivable: number;
  closingNetAsset: number;
  grandAssetTotal: number;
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
  sessionBranchId: string;
  selectedBranchId: string;
  selectedGroupId: string;
  resolveBranchId: (val: unknown) => string;
  resolveGroupId: (val: unknown) => string;
  resolveBranchName: (val: unknown) => string;
  resolveGroupName: (val: unknown) => string;
}): LoanRepaymentMatrixResult {
  const { cols, fyStartMonth } = params;
  const colIdSet = new Set(cols.map((c) => c.id));
  const useFyBuckets = cols.some((c) => c.id.startsWith('FY:'));
  const useMonthOnlyBuckets = cols.some((c) => c.id.startsWith('M:'));

  const groupMap = new Map<string, LoanMatrixGroupEntry>();

  const ensureMember = (bRaw: unknown, gRaw: unknown, mNo: string, mName: string): LoanMatrixMemberEntry => {
    const bName = params.resolveBranchName(bRaw) || '-';
    const gName = params.resolveGroupName(gRaw) || '-';
    const gKey = `${bName}|||${gName}`;
    let group = groupMap.get(gKey);
    if (!group) {
      group = {
        key: gKey,
        branch: bName,
        name: gName,
        members: {},
        principalColTotals: {},
        interestColTotals: {},
        principalGroupTotal: 0,
        interestGroupTotal: 0,
      };
      cols.forEach((c) => {
        group!.principalColTotals[c.id] = 0;
        group!.interestColTotals[c.id] = 0;
      });
      groupMap.set(gKey, group);
    }
    if (!group.members[mNo]) {
      group.members[mNo] = {
        mNo,
        name: mName || '-',
        principalTotals: {},
        interestTotals: {},
        principalRowTotal: 0,
        interestRowTotal: 0,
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
      params.selectedGroupId && params.selectedGroupId !== 'ALL'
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

  for (const r of params.transactions) {
    if (String(r.status || '').trim().toLowerCase() === 'cancelled' || r.direction !== 'IN' || r.category !== 'Loan Repayment') continue;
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
    const gName = params.resolveGroupName(r.mGroup ?? '-') || '-';
    const bName = params.resolveBranchName(r.mBranch ?? r.branchId) || '-';
    const group = groupMap.get(`${bName}|||${gName}`)!;

    const { principal, interest } = extractLoanRepaymentParts(r);
    memEntry.txCount += 1;

    if (colIdSet.has(colKey)) {
      memEntry.principalTotals[colKey] = round2((memEntry.principalTotals[colKey] || 0) + principal);
      memEntry.interestTotals[colKey] = round2((memEntry.interestTotals[colKey] || 0) + interest);
      group.principalColTotals[colKey] = round2((group.principalColTotals[colKey] || 0) + principal);
      group.interestColTotals[colKey] = round2((group.interestColTotals[colKey] || 0) + interest);
    }

    memEntry.principalRowTotal = round2(memEntry.principalRowTotal + principal);
    memEntry.interestRowTotal = round2(memEntry.interestRowTotal + interest);
    group.principalGroupTotal = round2(group.principalGroupTotal + principal);
    group.interestGroupTotal = round2(group.interestGroupTotal + interest);
    grandPrincipalTotal = round2(grandPrincipalTotal + principal);
    grandInterestTotal = round2(grandInterestTotal + interest);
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
      if (mem.txCount === 0 && mem.principalRowTotal <= 0 && mem.interestRowTotal <= 0) {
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
    grandCombinedTotal: round2(grandPrincipalTotal + grandInterestTotal),
    totalMembers,
    unpaidMembers,
  };
}

function isSalaryExpense(tx: ReportTransactionLike): boolean {
  const cat = String(tx.category || '').trim();
  if (cat === 'Office Salaries') return true;
  if (cat === 'Loan Issue' || cat === 'Welfare Fund') return false;
  const details = String(tx.details || '');
  return /\b(salary|salaries|staff\s*pay)\b|වැටුප්/i.test(details);
}

/**
 * Builds Complete Income & Expenditure Statement (`අයවැය ලේඛනය`) matching Photo 4.
 */
export function buildIncomeExpenditureReport(params: {
  transactions: ReportTransactionLike[];
  members: ReportMemberLike[];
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

  let welfarePayments = 0;
  let officeExpenses = 0;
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
      if (cat === 'Membership Fee' || cat === 'Entrance Fee') {
        memberFees = round2(memberFees + amt);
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
      } else if (isSalaryExpense(t)) {
        salaryPayments = round2(salaryPayments + amt);
      } else {
        officeExpenses = round2(officeExpenses + amt);
      }
    }
  }

  const prevYearAsset = round2(priorRevenueIn - priorRevenueOut);
  const totalReceipts = round2(memberFees + interestIncome + finesIncome + otherIn);
  const totalPayments = round2(welfarePayments + officeExpenses + salaryPayments);

  const prevLoansReceivable = round2(priorLoansIssued - priorLoansRepaid);
  const loansSubtotal = round2(prevLoansReceivable + fyLoansIssued);
  const closingLoansReceivable = round2(loansSubtotal - fyLoanPrincipalRepaid);

  const closingNetAsset = round2(prevYearAsset + totalReceipts - totalPayments);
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
    totalReceipts,
    welfarePayments,
    officeExpenses,
    salaryPayments,
    totalPayments,
    prevLoansReceivable,
    fyLoansIssued,
    loansSubtotal,
    fyLoanPrincipalRepaid,
    closingLoansReceivable,
    closingNetAsset,
    grandAssetTotal,
  };
}
