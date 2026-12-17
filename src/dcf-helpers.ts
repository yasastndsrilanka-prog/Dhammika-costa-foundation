export interface SequenceMemberLike {
  mNo?: string | number | null;
  name?: string | null;
  branchId?: string | number | null;
  groupId?: string | number | null;
  status?: string | null;
}

export interface HistoryTransactionLike {
  id?: string | number | null;
  direction?: string | null;
  receiptNo?: string | null;
  mNo?: string | number | null;
  date?: string | null;
  category?: string | null;
  amount?: number | string | null;
  details?: string | null;
  branchId?: string | number | null;
  createdBy?: string | null;
  status?: string | null;
}

export type HistorySortOption = 'date_desc' | 'date_asc' | 'receipt_asc' | 'receipt_desc';

export type HistoryStatusFilter = 'ALL' | 'Active' | 'Cancelled';

export interface HistoryFilterCriteria {
  sessionBranchId: string;
  branchId: string;
  groupId: string;
  direction: string;
  subType: string;
  user: string;
  dateFrom: string;
  dateTo: string;
  searchQuery: string;
  statusFilter?: HistoryStatusFilter;
  sortBy?: HistorySortOption;
}

export interface HistoryFilterResolvers {
  members: SequenceMemberLike[];
  resolveBranchId: (val: unknown) => string;
  resolveGroupId: (val: unknown) => string;
}

export interface SubTypeOption {
  value: string;
  label: string;
}

const IN_SUB_TYPES: SubTypeOption[] = [
  { value: 'Entrance Fee', label: 'Entrance Fee (ඇතුලත්වීමේ ගාස්තු)' },
  { value: 'Membership Fee', label: 'Membership Fee (සාමාජික මුදල්)' },
  { value: 'Loan Repayment', label: 'Loan Repayment (ණය ආපසු ගෙවීම්)' },
  { value: 'Fines', label: 'Fines (දඩ)' },
  { value: 'Other', label: 'Other' },
];

const OUT_SUB_TYPES: SubTypeOption[] = [
  { value: 'Welfare Fund', label: 'Welfare Fund (සුබසාධක අරමුදල් ගෙවීම්)' },
  { value: 'Loan Issue', label: 'Loan Issue (ණය ලබාදීම්)' },
  { value: 'Office Expenses', label: 'Office Expenses (කාර්යාලීය වියදම්)' },
  { value: 'Other', label: 'Other Expenses (වෙනත් වියදම්)' },
];

const ALL_SUB_TYPES: SubTypeOption[] = [
  { value: 'Entrance Fee', label: 'Entrance Fee' },
  { value: 'Membership Fee', label: 'Membership Fee' },
  { value: 'Loan Repayment', label: 'Loan Repayment' },
  { value: 'Fines', label: 'Fines' },
  { value: 'Welfare Fund', label: 'Welfare Fund' },
  { value: 'Loan Issue', label: 'Loan Issue' },
  { value: 'Office Expenses', label: 'Office Expenses' },
  { value: 'Other', label: 'Other' },
];

/**
 * Computes the next sequential receipt/voucher code while preserving prefix and zero-padding.
 * Examples:
 * - "EM00715" -> "EM00716"
 * - "PV00099" -> "PV00100"
 * - "re00001" -> "RE00002"
 */
export function computeNextSequentialCode(lastCode: string | null | undefined): string {
  const clean = String(lastCode || '').trim().toUpperCase();
  if (!clean) return '';
  const match = clean.match(/^([A-Z]+)(\d+)$/);
  if (!match) return '';
  const prefix = match[1];
  const digits = match[2];
  const nextNum = parseInt(digits, 10) + 1;
  if (!Number.isFinite(nextNum)) return '';
  return prefix + String(nextNum).padStart(digits.length, '0');
}

/**
 * Returns the Specific Type filter options corresponding to the selected Transaction Category (Direction).
 */
export function getTransactionSubTypeOptions(direction: string): SubTypeOption[] {
  if (direction === 'IN') return IN_SUB_TYPES;
  if (direction === 'OUT') return OUT_SUB_TYPES;
  return ALL_SUB_TYPES;
}

/**
 * Pure filter for Transaction History supporting Branch, Group, Direction (In/Out),
 * Specific Type, User, Date Range (From / To), and text search.
 */
export function filterHistoryTransactions<T extends HistoryTransactionLike>(
  transactions: T[],
  criteria: HistoryFilterCriteria,
  resolvers: HistoryFilterResolvers
): T[] {
  const memberByNo = new Map<string, SequenceMemberLike>();
  for (const m of resolvers.members) {
    if (m.mNo !== undefined && m.mNo !== null && String(m.mNo).trim() !== '') {
      memberByNo.set(String(m.mNo), m);
    }
  }

  const sessionBId =
    criteria.sessionBranchId && criteria.sessionBranchId !== 'ALL'
      ? String(resolvers.resolveBranchId(criteria.sessionBranchId))
      : 'ALL';
  const branchF =
    criteria.branchId && criteria.branchId !== 'ALL'
      ? String(resolvers.resolveBranchId(criteria.branchId))
      : 'ALL';
  const groupF =
    criteria.groupId && criteria.groupId !== 'ALL'
      ? String(resolvers.resolveGroupId(criteria.groupId))
      : 'ALL';
  const dirF = criteria.direction || 'ALL';
  const subTypeF = criteria.subType || 'ALL';
  const userF = criteria.user || 'ALL';
  const statusF = criteria.statusFilter || 'ALL';
  const dateFrom = (criteria.dateFrom || '').trim();
  const dateTo = (criteria.dateTo || '').trim();
  const searchQ = (criteria.searchQuery || '').toLowerCase().trim();

  return transactions
    .filter((t) => {
      const m = t.mNo !== undefined && t.mNo !== null ? memberByNo.get(String(t.mNo)) : undefined;
      const txBranchId = String(resolvers.resolveBranchId(m?.branchId || t.branchId));
      const txGroupId = String(resolvers.resolveGroupId(m?.groupId || ''));
      const isCancelled = String(t.status || 'Active').trim().toLowerCase() === 'cancelled';

      if (statusF === 'Active' && isCancelled) return false;
      if (statusF === 'Cancelled' && !isCancelled) return false;

      if (sessionBId !== 'ALL' && txBranchId !== sessionBId) return false;
      if (branchF !== 'ALL' && txBranchId !== branchF) return false;
      if (groupF !== 'ALL' && txGroupId !== groupF) return false;
      if (dirF !== 'ALL' && t.direction !== dirF) return false;
      if (subTypeF !== 'ALL' && String(t.category || '') !== subTypeF) return false;
      if (userF !== 'ALL' && String(t.createdBy || 'admin') !== userF) return false;

      const txDate = String(t.date || '').trim();
      if (dateFrom && (!txDate || txDate < dateFrom)) return false;
      if (dateTo && (!txDate || txDate > dateTo)) return false;

      if (searchQ) {
        const matchR = String(t.receiptNo || '').toLowerCase().includes(searchQ);
        const matchMno = String(t.mNo || '').toLowerCase().includes(searchQ);
        const matchName = String(m?.name || '').toLowerCase().includes(searchQ);
        const matchCat = String(t.category || '').toLowerCase().includes(searchQ);
        const matchDetails = String(t.details || '').toLowerCase().includes(searchQ);
        if (!matchR && !matchMno && !matchName && !matchCat && !matchDetails) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const sortBy = criteria.sortBy || 'date_desc';
      const dateA = String(a.date || '');
      const dateB = String(b.date || '');
      const recA = String(a.receiptNo || '').trim();
      const recB = String(b.receiptNo || '').trim();

      if (sortBy === 'date_asc') {
        const dc = dateA.localeCompare(dateB);
        if (dc !== 0) return dc;
        return recA.localeCompare(recB, undefined, { numeric: true, sensitivity: 'base' });
      }
      if (sortBy === 'receipt_asc') {
        const rc = recA.localeCompare(recB, undefined, { numeric: true, sensitivity: 'base' });
        if (rc !== 0) return rc;
        return dateA.localeCompare(dateB);
      }
      if (sortBy === 'receipt_desc') {
        const rc = recB.localeCompare(recA, undefined, { numeric: true, sensitivity: 'base' });
        if (rc !== 0) return rc;
        return dateB.localeCompare(dateA);
      }
      // Default: 'date_desc'
      const dc = dateB.localeCompare(dateA);
      if (dc !== 0) return dc;
      return recB.localeCompare(recA, undefined, { numeric: true, sensitivity: 'base' });
    });
}

/**
 * Determines whether a member should be pre-populated in a Detailed Member Report
 * when "All Members" (Paid + Unpaid) is selected.
 */
export function shouldIncludeMemberInAllMembersReport(
  member: SequenceMemberLike,
  scope: {
    sessionBranchId: string;
    selectedBranchId: string;
    selectedGroupId: string;
    resolveBranchId: (val: unknown) => string;
    resolveGroupId: (val: unknown) => string;
  }
): boolean {
  if (!member || member.mNo === undefined || member.mNo === null || String(member.mNo).trim() === '') {
    return false;
  }
  const status = String(member.status || 'Active').trim().toLowerCase();
  if (status && status !== 'active') {
    return false;
  }

  const memBranchId = String(scope.resolveBranchId(member.branchId));
  const memGroupId = String(scope.resolveGroupId(member.groupId));

  if (scope.sessionBranchId && scope.sessionBranchId !== 'ALL') {
    if (memBranchId !== String(scope.resolveBranchId(scope.sessionBranchId))) return false;
  }
  if (scope.selectedBranchId && scope.selectedBranchId !== 'ALL') {
    if (memBranchId !== String(scope.resolveBranchId(scope.selectedBranchId))) return false;
  }
  if (scope.selectedGroupId && scope.selectedGroupId !== 'ALL') {
    if (memGroupId !== String(scope.resolveGroupId(scope.selectedGroupId))) return false;
  }

  return true;
}

/**
 * Identifies whether a member entry inside a detailed report matrix has zero recorded transactions
 * (and should therefore be highlighted in light red as unpaid / unrecorded).
 */
export function isUnpaidMatrixMember(entry: {
  txCount?: number;
  rowTotal?: number;
  mRowTotal?: number;
}): boolean {
  if (typeof entry.txCount === 'number') {
    return entry.txCount === 0;
  }
  return (entry.rowTotal || 0) <= 0 && (entry.mRowTotal || 0) <= 0;
}

/**
 * Normalizes a membership number for case-insensitive trimmed uniqueness checks.
 */
export function normalizeMemberNo(mNo: unknown): string {
  return String(mNo ?? '').trim().toUpperCase();
}

/**
 * Checks whether `candidateMNo` already exists in `members` (case-insensitive & trimmed),
 * optionally excluding the specific member row being edited (`excludeOriginalMNo`).
 */
export function hasDuplicateMemberNo(
  members: Array<{ mNo?: unknown }>,
  candidateMNo: unknown,
  excludeOriginalMNo?: unknown
): boolean {
  const candidateNorm = normalizeMemberNo(candidateMNo);
  if (!candidateNorm) return false;

  const hasExclude =
    excludeOriginalMNo !== undefined &&
    excludeOriginalMNo !== null &&
    String(excludeOriginalMNo).trim() !== '';
  const excludeRawTrimmed = hasExclude ? String(excludeOriginalMNo).trim() : '';
  const excludeNorm = hasExclude ? normalizeMemberNo(excludeOriginalMNo) : '';

  let skippedEditedRow = false;
  for (const m of members || []) {
    const existingRaw = String(m?.mNo ?? '').trim();
    const existingNorm = normalizeMemberNo(existingRaw);
    if (!existingNorm || existingNorm !== candidateNorm) continue;

    // When editing a member, skip the single row matching the original mNo
    if (hasExclude && !skippedEditedRow && (existingRaw === excludeRawTrimmed || existingNorm === excludeNorm)) {
      skippedEditedRow = true;
      continue;
    }
    return true;
  }
  return false;
}

