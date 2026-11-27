import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNextSequentialCode,
  getTransactionSubTypeOptions,
  filterHistoryTransactions,
  shouldIncludeMemberInAllMembersReport,
  isUnpaidMatrixMember,
} from './dcf-helpers';

test('computeNextSequentialCode increments receipt and voucher codes preserving zero-padding', () => {
  assert.equal(computeNextSequentialCode('EM00715'), 'EM00716');
  assert.equal(computeNextSequentialCode('pv00099'), 'PV00100');
  assert.equal(computeNextSequentialCode('RE99999'), 'RE100000');
  assert.equal(computeNextSequentialCode('  ab00001  '), 'AB00002');
  assert.equal(computeNextSequentialCode(''), '');
  assert.equal(computeNextSequentialCode('INVALID'), '');
});

test('getTransactionSubTypeOptions returns direction-specific categories', () => {
  const inOpts = getTransactionSubTypeOptions('IN').map((o) => o.value);
  const outOpts = getTransactionSubTypeOptions('OUT').map((o) => o.value);
  const allOpts = getTransactionSubTypeOptions('ALL').map((o) => o.value);

  assert.ok(inOpts.includes('Membership Fee'));
  assert.ok(!inOpts.includes('Welfare Fund'));
  assert.ok(outOpts.includes('Welfare Fund'));
  assert.ok(outOpts.includes('Office Expenses'));
  assert.ok(!outOpts.includes('Membership Fee'));
  assert.ok(allOpts.includes('Membership Fee') && allOpts.includes('Welfare Fund'));
});

test('filterHistoryTransactions filters by branch, group, direction, specific type, user, and date range', () => {
  const members = [
    { mNo: 'E001', name: 'Kamal Perera', branchId: 'B1', groupId: 'G1', status: 'Active' },
    { mNo: 'E002', name: 'Nimal Silva', branchId: 'B1', groupId: 'G2', status: 'Active' },
    { mNo: 'W001', name: 'Saman Kumara', branchId: 'B2', groupId: 'G3', status: 'Active' },
  ];
  const txs = [
    { id: '1', direction: 'IN', receiptNo: 'EM00101', mNo: 'E001', date: '2026-03-05', category: 'Membership Fee', amount: 500, createdBy: 'Admin001', branchId: 'B1' },
    { id: '2', direction: 'IN', receiptNo: 'EM00102', mNo: 'E002', date: '2026-03-10', category: 'Entrance Fee', amount: 1000, createdBy: 'Admin001', branchId: 'B1' },
    { id: '3', direction: 'OUT', receiptNo: 'PV00050', mNo: 'E001', date: '2026-03-15', category: 'Welfare Fund', amount: 5000, createdBy: 'Staff01', branchId: 'B1' },
    { id: '4', direction: 'IN', receiptNo: 'WM00200', mNo: 'W001', date: '2026-04-02', category: 'Membership Fee', amount: 500, createdBy: 'Admin001', branchId: 'B2' },
  ];

  const resolvers = {
    members,
    resolveBranchId: (v: unknown) => String(v || ''),
    resolveGroupId: (v: unknown) => String(v || ''),
  };

  // Branch + Group + Direction + Specific Type + Date Range
  const filtered1 = filterHistoryTransactions(
    txs,
    {
      sessionBranchId: 'ALL',
      branchId: 'B1',
      groupId: 'G1',
      direction: 'IN',
      subType: 'Membership Fee',
      user: 'ALL',
      dateFrom: '2026-03-01',
      dateTo: '2026-03-31',
      searchQuery: '',
    },
    resolvers
  );
  assert.equal(filtered1.length, 1);
  assert.equal(filtered1[0].receiptNo, 'EM00101');

  // OUT + Specific Type + Date Range
  const filtered2 = filterHistoryTransactions(
    txs,
    {
      sessionBranchId: 'ALL',
      branchId: 'ALL',
      groupId: 'ALL',
      direction: 'OUT',
      subType: 'Welfare Fund',
      user: 'ALL',
      dateFrom: '2026-03-10',
      dateTo: '2026-03-20',
      searchQuery: '',
    },
    resolvers
  );
  assert.equal(filtered2.length, 1);
  assert.equal(filtered2[0].receiptNo, 'PV00050');

  // Session branch restriction
  const filtered3 = filterHistoryTransactions(
    txs,
    {
      sessionBranchId: 'B2',
      branchId: 'ALL',
      groupId: 'ALL',
      direction: 'ALL',
      subType: 'ALL',
      user: 'ALL',
      dateFrom: '',
      dateTo: '',
      searchQuery: '',
    },
    resolvers
  );
  assert.equal(filtered3.length, 1);
  assert.equal(filtered3[0].mNo, 'W001');
});

test('shouldIncludeMemberInAllMembersReport filters active members by branch and group scope', () => {
  const scope = {
    sessionBranchId: 'ALL',
    selectedBranchId: 'B1',
    selectedGroupId: 'G1',
    resolveBranchId: (v: unknown) => String(v || ''),
    resolveGroupId: (v: unknown) => String(v || ''),
  };

  assert.equal(
    shouldIncludeMemberInAllMembersReport({ mNo: 'E001', branchId: 'B1', groupId: 'G1', status: 'Active' }, scope),
    true
  );
  assert.equal(
    shouldIncludeMemberInAllMembersReport({ mNo: 'E002', branchId: 'B1', groupId: 'G2', status: 'Active' }, scope),
    false
  );
  assert.equal(
    shouldIncludeMemberInAllMembersReport({ mNo: 'E003', branchId: 'B1', groupId: 'G1', status: 'Inactive' }, scope),
    false
  );
  assert.equal(
    shouldIncludeMemberInAllMembersReport({ mNo: 'E004', branchId: 'B1', groupId: 'G1', status: null }, scope),
    true
  );
});

test('isUnpaidMatrixMember detects zero-transaction unpaid members while respecting exempted recorded entries', () => {
  assert.equal(isUnpaidMatrixMember({ txCount: 0, rowTotal: 0 }), true);
  assert.equal(isUnpaidMatrixMember({ txCount: 1, rowTotal: 0 }), false); // e.g., Exempted fee recorded
  assert.equal(isUnpaidMatrixMember({ txCount: 2, rowTotal: 1500 }), false);
  assert.equal(isUnpaidMatrixMember({ rowTotal: 0, mRowTotal: 0 }), true);
  assert.equal(isUnpaidMatrixMember({ rowTotal: 500, mRowTotal: 0 }), false);
});
