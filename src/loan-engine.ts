export interface LoanBranchLike {
  id?: string | number | null;
  interestRates?: Record<string, string | number> | null;
}

export interface LoanMemberLike {
  mNo?: string | number | null;
  branchId?: string | number | null;
  personalSettings?: {
    customRate?: string | number | null;
    rateFrom?: string | null;
    rateTo?: string | null;
  } | null;
}

export interface LoanTransactionLike {
  id?: string | number | null;
  direction?: string | null;
  mNo?: string | number | null;
  date?: string | null;
  category?: string | null;
  amount?: number | string | null;
  loanId?: string | number | null;
  principal?: number | string | null;
  interest?: number | string | null;
  details?: string | null;
  status?: string | null;
}

export interface LoanCycleItem {
  cycle: number;
  periodStart: string;
  dueDate: string;
  principalBase: number;
  monthlyRate: number;
  rateSource: 'Personal Custom Rate' | 'Branch Monthly Rate' | 'Not Configured';
  expectedInterest: number;
  paidInterest: number;
  remainingInterest: number;
  exempted: boolean;
  isOverdue: boolean;
  status: 'paid' | 'exempted' | 'overdue' | 'due';
}

export interface LoanScheduleSummary {
  loanId: string;
  issueDate: string;
  originalAmount: number;
  outstandingPrincipal: number;
  asOfDate: string;
  currentMonthlyRate: number | null;
  currentRateSource: 'Personal Custom Rate' | 'Branch Monthly Rate' | 'Not Configured';
  cycles: LoanCycleItem[];
  unpaidCycles: LoanCycleItem[];
  overdueCyclesCount: number;
  totalExpectedInterest: number;
  totalPaidInterest: number;
  totalDueInterest: number;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Pure UTC YYYY-MM-DD day addition (avoids local DST shifts).
 */
export function addDaysIso(isoDate: string, days: number): string {
  const m = String(isoDate || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Resolves the applicable Monthly Interest Rate (%) for a member/branch on a specific ISO date.
 * Note: Branch Settings `interestRates[year]` and Member Profile `personalSettings.customRate`
 * both store MONTHLY interest rates (% per 30-day month).
 */
export function resolveApplicableMonthlyRate(
  member: LoanMemberLike | null | undefined,
  branch: LoanBranchLike | null | undefined,
  dateStr: string
): { rate: number | null; source: 'Personal Custom Rate' | 'Branch Monthly Rate' | 'Not Configured' } {
  const targetDate = String(dateStr || '').trim();

  const pSet = member?.personalSettings;
  if (pSet && pSet.customRate !== undefined && pSet.customRate !== null && String(pSet.customRate).trim() !== '') {
    const rateNum = Number(pSet.customRate);
    const rateFrom = String(pSet.rateFrom || '').trim();
    const rateTo = String(pSet.rateTo || '').trim();
    if (Number.isFinite(rateNum) && rateNum >= 0 && rateFrom && rateTo && targetDate >= rateFrom && targetDate <= rateTo) {
      return { rate: rateNum, source: 'Personal Custom Rate' };
    }
  }

  const rates = branch?.interestRates;
  if (rates && typeof rates === 'object') {
    const yr = targetDate ? targetDate.slice(0, 4) : '';
    if (yr && rates[yr] !== undefined && rates[yr] !== null && String(rates[yr]).trim() !== '') {
      const rateNum = Number(rates[yr]);
      if (Number.isFinite(rateNum)) {
        return { rate: rateNum, source: 'Branch Monthly Rate' };
      }
    }
    const availableYears = Object.keys(rates).sort((a, b) => Number(b) - Number(a));
    for (const yKey of availableYears) {
      const raw = rates[yKey];
      if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
        const rateNum = Number(raw);
        if (Number.isFinite(rateNum)) {
          return { rate: rateNum, source: 'Branch Monthly Rate' };
        }
      }
    }
  }

  return { rate: null, source: 'Not Configured' };
}

/**
 * Parses settled or exempted 30-day cycle numbers stored in a transaction's details string.
 * Supports: "Settled Cycles: 1, 2 | Exempted Cycles: 3"
 */
export function parseLoanCycleTags(details: string | null | undefined): {
  settledCycles: number[];
  exemptedCycles: number[];
} {
  const str = String(details || '');
  const extractNums = (regex: RegExp): number[] => {
    const match = str.match(regex);
    if (!match || !match[1]) return [];
    return match[1]
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => Number.isInteger(n) && n > 0);
  };
  return {
    settledCycles: extractNums(/Settled\s+Cycles:\s*([0-9,\s]+)/i),
    exemptedCycles: extractNums(/Exempted\s+Cycles:\s*([0-9,\s]+)/i),
  };
}

/**
 * Formats settled & exempted cycle numbers as compact details tags.
 */
export function formatLoanCycleTags(settledCycles: number[], exemptedCycles: number[]): string {
  const parts: string[] = [];
  const uniqSorted = (arr: number[]) => Array.from(new Set(arr.filter((n) => n > 0))).sort((a, b) => a - b);
  const settled = uniqSorted(settledCycles);
  const exempted = uniqSorted(exemptedCycles);
  if (settled.length > 0) parts.push(`Settled Cycles: ${settled.join(', ')}`);
  if (exempted.length > 0) parts.push(`Exempted Cycles: ${exempted.join(', ')}`);
  return parts.join(' | ');
}

/**
 * Calculates the 30-day reducing balance interest schedule from loan issue date up to `asOfDate`.
 *
 * Rules enforced:
 * - Cycles occur every 30 days from loan issue date (`+30`, `+60`, `+90`, ...).
 * - Only cycles with `dueDate <= asOfDate` are generated.
 * - For cycle `k` (`periodStart` -> `dueDate`), the principal balance used is the original loan amount
 *   minus principal repayments made strictly BEFORE `dueDate` (so a principal payment on `dueDate` reduces
 *   cycle `k+1`, i.e., next month's interest, while interest-only repayments leave principal unchanged).
 * - Prior repayments and exempted cycle tags settle cycles oldest-first (FIFO).
 */
export function calculateLoanSchedule(input: {
  loan: LoanTransactionLike;
  repayments: LoanTransactionLike[];
  asOfDate: string;
  member?: LoanMemberLike | null;
  branch?: LoanBranchLike | null;
  sessionExemptCycles?: number[];
}): LoanScheduleSummary {
  const { loan, repayments, asOfDate, member, branch, sessionExemptCycles = [] } = input;
  const loanId = String(loan.id || '');
  const issueDate = String(loan.date || '').trim();
  const originalAmount = roundMoney(Number(loan.amount) || 0);
  const effectiveAsOf = String(asOfDate || issueDate).trim();

  const reconcileParts = (r: LoanTransactionLike): { principal: number; interest: number } => {
    const hasExplicitAmount =
      r.amount !== null && r.amount !== undefined && String(r.amount).trim() !== '';
    const hasP = r.principal !== null && r.principal !== undefined && String(r.principal).trim() !== '';
    const hasI = r.interest !== null && r.interest !== undefined && String(r.interest).trim() !== '';
    let p = hasP ? roundMoney(Number(r.principal) || 0) : 0;
    let i = hasI ? roundMoney(Number(r.interest) || 0) : 0;
    const amt = hasExplicitAmount ? roundMoney(Number(r.amount) || 0) : roundMoney(p + i);
    if (!hasP && !hasI && amt > 0) p = amt;
    if (hasExplicitAmount && amt >= 0 && roundMoney(p + i) > roundMoney(amt + 0.009)) {
      if (p <= 0 && i > 0) {
        p = 0;
        i = amt;
      } else if (i <= 0 && p > 0) {
        i = 0;
        p = amt;
      } else {
        p = Math.min(p, amt);
        i = roundMoney(Math.min(i, Math.max(0, amt - p)));
      }
    }
    return { principal: p, interest: i };
  };

  const activeRepayments = (repayments || [])
    .filter(
      (r) =>
        String(r.status || '').trim().toLowerCase() !== 'cancelled' &&
        r.direction === 'IN' &&
        r.category === 'Loan Repayment' &&
        String(r.loanId || '') === loanId
    )
    .sort((a, b) => {
      const da = String(a.date || '');
      const db = String(b.date || '');
      if (da !== db) return da.localeCompare(db);
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

  const totalPrincipalRepaidAll = roundMoney(
    activeRepayments.reduce((sum, r) => sum + reconcileParts(r).principal, 0)
  );
  const outstandingPrincipal = Math.max(0, roundMoney(originalAmount - totalPrincipalRepaidAll));

  const currentRateInfo = resolveApplicableMonthlyRate(member, branch, effectiveAsOf);

  const rawCycles: LoanCycleItem[] = [];
  if (issueDate && effectiveAsOf && originalAmount > 0) {
    let cycleNum = 1;
    // Guard at 240 cycles (20 years of 30-day cycles) to prevent infinite loops on malformed dates
    while (cycleNum <= 240) {
      const periodStart = addDaysIso(issueDate, (cycleNum - 1) * 30);
      const dueDate = addDaysIso(issueDate, cycleNum * 30);
      if (!dueDate || dueDate > effectiveAsOf) break;

      const principalPaidBeforeDue = roundMoney(
        activeRepayments
          .filter((r) => String(r.date || '').trim() < dueDate)
          .reduce((sum, r) => sum + reconcileParts(r).principal, 0)
      );
      const principalBase = Math.max(0, roundMoney(originalAmount - principalPaidBeforeDue));
      if (principalBase <= 0) break;

      const rateInfo = resolveApplicableMonthlyRate(member, branch, dueDate);
      const monthlyRate = rateInfo.rate ?? 0;
      const expectedInterest = roundMoney((principalBase * monthlyRate) / 100);

      rawCycles.push({
        cycle: cycleNum,
        periodStart,
        dueDate,
        principalBase,
        monthlyRate,
        rateSource: rateInfo.source,
        expectedInterest,
        paidInterest: 0,
        remainingInterest: expectedInterest,
        exempted: false,
        isOverdue: dueDate < effectiveAsOf,
        status: dueDate < effectiveAsOf ? 'overdue' : 'due',
      });

      cycleNum++;
    }
  }

  // Track which cycles were explicitly exempted in prior repayments
  const dbExemptSet = new Set<number>();
  for (const r of activeRepayments) {
    const tags = parseLoanCycleTags(r.details);
    for (const c of tags.exemptedCycles) dbExemptSet.add(c);
  }
  const sessionExemptSet = new Set<number>(sessionExemptCycles);

  for (const c of rawCycles) {
    if (dbExemptSet.has(c.cycle) || sessionExemptSet.has(c.cycle)) {
      c.exempted = true;
      c.remainingInterest = 0;
      c.status = 'exempted';
    }
  }

  // Allocate previously paid interest across non-exempted cycles (respecting explicit Settled Cycles first, else FIFO)
  let unallocatedInterestPool = 0;
  for (const r of activeRepayments) {
    let intAmt = reconcileParts(r).interest;
    if (intAmt <= 0) continue;

    const tags = parseLoanCycleTags(r.details);
    if (tags.settledCycles.length > 0) {
      for (const cNum of tags.settledCycles) {
        const cycleObj = rawCycles.find((x) => x.cycle === cNum);
        if (!cycleObj || cycleObj.exempted || cycleObj.remainingInterest <= 0) continue;
        const applyAmt = Math.min(intAmt, cycleObj.remainingInterest);
        cycleObj.paidInterest = roundMoney(cycleObj.paidInterest + applyAmt);
        cycleObj.remainingInterest = roundMoney(Math.max(0, cycleObj.expectedInterest - cycleObj.paidInterest));
        intAmt = roundMoney(intAmt - applyAmt);
        if (intAmt <= 0) break;
      }
    }
    if (intAmt > 0) {
      unallocatedInterestPool = roundMoney(unallocatedInterestPool + intAmt);
    }
  }

  // FIFO sweep for any unallocated or legacy interest payments
  if (unallocatedInterestPool > 0) {
    for (const c of rawCycles) {
      if (unallocatedInterestPool <= 0) break;
      if (c.exempted || c.remainingInterest <= 0) continue;
      const applyAmt = Math.min(unallocatedInterestPool, c.remainingInterest);
      c.paidInterest = roundMoney(c.paidInterest + applyAmt);
      c.remainingInterest = roundMoney(Math.max(0, c.expectedInterest - c.paidInterest));
      unallocatedInterestPool = roundMoney(unallocatedInterestPool - applyAmt);
    }
  }

  // Finalize statuses
  for (const c of rawCycles) {
    if (c.exempted) {
      c.remainingInterest = 0;
      c.status = 'exempted';
    } else if (c.remainingInterest <= 0.009) {
      c.remainingInterest = 0;
      c.status = 'paid';
    } else {
      c.status = c.isOverdue ? 'overdue' : 'due';
    }
  }

  const unpaidCycles = rawCycles.filter((c) => c.status === 'overdue' || c.status === 'due');
  const overdueCyclesCount = unpaidCycles.filter((c) => c.status === 'overdue').length;
  const totalExpectedInterest = roundMoney(rawCycles.reduce((s, c) => s + c.expectedInterest, 0));
  const totalPaidInterest = roundMoney(rawCycles.reduce((s, c) => s + c.paidInterest, 0));
  const totalDueInterest = roundMoney(unpaidCycles.reduce((s, c) => s + c.remainingInterest, 0));

  return {
    loanId,
    issueDate,
    originalAmount,
    outstandingPrincipal,
    asOfDate: effectiveAsOf,
    currentMonthlyRate: currentRateInfo.rate,
    currentRateSource: currentRateInfo.source,
    cycles: rawCycles,
    unpaidCycles,
    overdueCyclesCount,
    totalExpectedInterest,
    totalPaidInterest,
    totalDueInterest,
  };
}

/**
 * Allocates an entered interest payment amount across unpaid 30-day cycles oldest-first (FIFO).
 */
export function allocateInterestPaymentOldestFirst(
  unpaidCycles: LoanCycleItem[],
  amountToPay: number
): {
  allocations: Array<{ cycle: number; dueDate: string; applied: number; remainingAfter: number; fullySettled: boolean }>;
  settledCycles: number[];
  excessUnallocated: number;
} {
  let pool = Math.max(0, roundMoney(Number(amountToPay) || 0));
  const allocations: Array<{
    cycle: number;
    dueDate: string;
    applied: number;
    remainingAfter: number;
    fullySettled: boolean;
  }> = [];
  const settledCycles: number[] = [];

  for (const c of unpaidCycles) {
    if (c.exempted || c.remainingInterest <= 0) continue;
    if (pool <= 0) break;
    const applied = roundMoney(Math.min(pool, c.remainingInterest));
    const remainingAfter = roundMoney(Math.max(0, c.remainingInterest - applied));
    const fullySettled = remainingAfter <= 0.009;
    allocations.push({
      cycle: c.cycle,
      dueDate: c.dueDate,
      applied,
      remainingAfter,
      fullySettled,
    });
    if (applied > 0) {
      settledCycles.push(c.cycle);
    }
    pool = roundMoney(pool - applied);
  }

  return {
    allocations,
    settledCycles,
    excessUnallocated: roundMoney(pool),
  };
}
