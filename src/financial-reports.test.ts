import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLoanRepaymentParts,
  buildLoanReportColumns,
  buildLoanRepaymentMatrixData,
  buildIncomeExpenditureReport,
  buildMemberLoanHistoryReport,
  getSpecificTypeTransactionAmount,
  buildBranchExpenseMap,
  extractExpenseAccountInfo,
} from './financial-reports';

test('buildLoanRepaymentMatrixData builds 3 rows per member (principal, interest, fines/penalty) and supports withoutGroupSplit', () => {
  const cols = buildLoanReportColumns({
    dateType: 'YEAR',
    fyStartMonth: 6,
    yFrom: 2026,
    yTo: 2026,
  });

  assert.equal(cols.length, 12);
  assert.equal(cols[0].id, '2026-06');
  assert.equal(cols[6].id, '2026-12');
  assert.equal(cols[7].id, '2027-01');
  assert.equal(cols[11].id, '2027-05');

  const members = [
    { mNo: 'E001', name: 'R.M. Seelawathi', branchId: 'B1', groupId: 'G1', status: 'Active' },
    { mNo: 'E002', name: 'K.A. Perera', branchId: 'B1', groupId: 'G1', status: 'Active' },
  ];
  const txs = [
    {
      id: 'INC1',
      direction: 'IN',
      mNo: 'E001',
      date: '2026-07-15',
      category: 'Loan Repayment',
      amount: 5500,
      principal: 5000,
      interest: 500,
      branchId: 'B1',
      mBranch: 'B1',
      mGroup: 'G1',
      mName: 'R.M. Seelawathi',
      status: 'Active',
    },
    {
      id: 'INC2',
      direction: 'IN',
      mNo: 'E001',
      date: '2027-02-10',
      category: 'Loan Repayment',
      amount: 300,
      principal: 0,
      interest: 300,
      branchId: 'B1',
      mBranch: 'B1',
      mGroup: 'G1',
      mName: 'R.M. Seelawathi',
      status: 'Active',
    },
    {
      id: 'INC3',
      direction: 'IN',
      mNo: 'E001',
      date: '2027-02-15',
      category: 'Fines',
      amount: 400,
      branchId: 'B1',
      mBranch: 'B1',
      mGroup: 'G1',
      mName: 'R.M. Seelawathi',
      status: 'Active',
    },
  ];

  const matrix = buildLoanRepaymentMatrixData({
    transactions: txs,
    members,
    cols,
    fyStartMonth: 6,
    includeAllActiveMembers: true,
    includeFinesCategory: true,
    sessionBranchId: 'ALL',
    selectedBranchId: 'B1',
    selectedGroupId: 'ALL',
    resolveBranchId: (v) => String(v || ''),
    resolveGroupId: (v) => String(v || ''),
    resolveBranchName: (v) => (v === 'B1' ? 'DCF' : String(v || '')),
    resolveGroupName: (v) => (v === 'G1' ? 'DCF 01' : String(v || '')),
  });

  assert.equal(matrix.yearGroups.length, 2);
  assert.equal(matrix.yearGroups[0].yearLabel, '2026');
  assert.equal(matrix.yearGroups[0].cols.length, 7);
  assert.equal(matrix.yearGroups[1].yearLabel, '2027');
  assert.equal(matrix.yearGroups[1].cols.length, 5);

  assert.equal(matrix.groups.length, 1);
  const mem1 = matrix.groups[0].members['E001'];
  assert.equal(mem1.principalTotals['2026-07'], 5000);
  assert.equal(mem1.interestTotals['2026-07'], 500);
  assert.equal(mem1.principalTotals['2027-02'] || 0, 0);
  assert.equal(mem1.interestTotals['2027-02'], 300);
  assert.equal(mem1.penaltyTotals['2027-02'], 400);
  assert.equal(mem1.principalRowTotal, 5000);
  assert.equal(mem1.interestRowTotal, 800);
  assert.equal(mem1.penaltyRowTotal, 400);
  assert.equal(matrix.grandPrincipalTotal, 5000);
  assert.equal(matrix.grandInterestTotal, 800);
  assert.equal(matrix.grandPenaltyTotal, 400);
  assert.equal(matrix.grandCombinedTotal, 6200);
  assert.equal(matrix.unpaidMembers, 1);

  // When withoutGroupSplit is true, members from multiple groups merge into one branch-level table
  const ungroupedMatrix = buildLoanRepaymentMatrixData({
    transactions: txs,
    members: [
      ...members,
      { mNo: 'E003', name: 'M. Silva', branchId: 'B1', groupId: 'G2', status: 'Active' },
    ],
    cols,
    fyStartMonth: 6,
    includeAllActiveMembers: true,
    withoutGroupSplit: true,
    sessionBranchId: 'ALL',
    selectedBranchId: 'B1',
    selectedGroupId: 'G1',
    resolveBranchId: (v) => String(v || ''),
    resolveGroupId: (v) => String(v || ''),
    resolveBranchName: (v) => (v === 'B1' ? 'DCF' : String(v || '')),
    resolveGroupName: (v) => String(v || ''),
  });
  assert.equal(ungroupedMatrix.groups.length, 1);
  assert.equal(Object.keys(ungroupedMatrix.groups[0].members).length, 3);
});

test('buildIncomeExpenditureReport produces exact Photo 4 balanced columns with branch office expense accounts', () => {
  const branches = [
    {
      id: 'B1',
      name: 'Colombo Central',
      status: 'Active',
      expenseSettings: {
        E01: 'Stationery & Printing',
        E02: 'Utility Bills',
        E03: 'Meeting Refreshments',
      },
    },
  ];
  const members = [{ mNo: 'E001', name: 'Member 1', branchId: 'B1', groupId: 'G1', status: 'Active' }];
  const txs = [
    // Prior to FY 2025-2026 (before 2025-04-01)
    { id: '1', direction: 'IN', mNo: 'E001', date: '2025-01-10', category: 'Membership Fee', amount: 6000000, branchId: 'B1', status: 'Active' },
    { id: '2', direction: 'OUT', mNo: '-', date: '2025-02-01', category: 'Office Expenses', amount: 81901.5, branchId: 'B1', status: 'Active' },
    { id: '3', direction: 'OUT', mNo: 'E001', date: '2025-03-01', category: 'Loan Issue', amount: 2000000, branchId: 'B1', status: 'Active' },
    { id: '4', direction: 'IN', mNo: 'E001', date: '2025-03-20', category: 'Loan Repayment', amount: 175151.5, principal: 175151.5, interest: 0, branchId: 'B1', status: 'Active' },
    // Within FY 2025-2026 (2025-04-01 to 2026-03-31)
    { id: '5', direction: 'IN', mNo: 'E001', date: '2025-06-01', category: 'Membership Fee', amount: 2100000, branchId: 'B1', status: 'Active' },
    { id: '5b', direction: 'IN', mNo: 'E001', date: '2025-06-15', category: 'Entrance Fee', amount: 22700, branchId: 'B1', status: 'Active' },
    { id: '6', direction: 'IN', mNo: 'E001', date: '2025-07-01', category: 'Loan Repayment', amount: 490207, principal: 100000, interest: 390207, branchId: 'B1', status: 'Active' },
    { id: '7', direction: 'IN', mNo: 'E001', date: '2025-08-01', category: 'Fines', amount: 96400, branchId: 'B1', status: 'Active' },
    { id: '8', direction: 'OUT', mNo: 'E001', date: '2025-09-01', category: 'Welfare Fund', amount: 1400000, branchId: 'B1', status: 'Active' },
    { id: '9', direction: 'OUT', mNo: '-', date: '2025-10-01', category: 'Office Expenses', amount: 2760, details: 'Paper | Account: E01 (Stationery & Printing)', branchId: 'B1', status: 'Active' },
    { id: '10', direction: 'OUT', mNo: '-', date: '2025-11-01', category: 'Other', amount: 120000, details: 'Misc Payment', branchId: 'B1', status: 'Active' },
  ];

  const report = buildIncomeExpenditureReport({
    transactions: txs,
    members,
    branches,
    selectedBranchId: 'B1',
    sessionBranchId: 'ALL',
    branchLabel: 'Colombo Central',
    periodStart: '2025-04-01',
    periodEnd: '2026-03-31',
    titleYearLabel: '2025-2026',
    resolveBranchId: (v) => String(v || ''),
  });

  assert.equal(report.prevYearAsset, 5918098.5);
  assert.equal(report.memberFees, 2100000);
  assert.equal(report.entranceFees, 22700);
  assert.equal(report.interestIncome, 390207);
  assert.equal(report.finesIncome, 96400);
  assert.equal(report.totalReceipts, 2609307);

  // Branch expense accounts E01, E02, E03 all listed with E01 = 2760 and E02/E03 = 0
  assert.equal(report.officeExpenseBreakdown.length, 3);
  assert.deepEqual(
    report.officeExpenseBreakdown.map((x) => ({ code: x.code, amount: x.amount })),
    [
      { code: 'E01', amount: 2760 },
      { code: 'E02', amount: 0 },
      { code: 'E03', amount: 0 },
    ]
  );
  assert.equal(report.officeExpensesTotal, 2760);
  assert.equal(report.otherPayments, 120000);
  assert.equal(report.welfarePayments, 1400000);
  assert.equal(report.totalPayments, 1522760);

  assert.equal(report.prevLoansReceivable, 1824848.5);
  assert.equal(report.fyLoansIssued, 0);
  assert.equal(report.fyLoanPrincipalRepaid, 100000);
  assert.equal(report.closingLoansReceivable, 1724848.5);

  assert.equal(report.closingNetAsset, 7004645.5);
  assert.equal(report.closingCashAsset, 5279797);
  assert.equal(report.grandAssetTotal, 8527405.5);
  // Column 2 sum = Total Payments + Net Asset (grandAssetTotal - totalPayments) === Grand Asset Total (Column 3)
  assert.equal(
    report.totalPayments + report.closingNetAsset,
    report.grandAssetTotal
  );
});

test('extractLoanRepaymentParts reconciles stale edited-down amount against inflated principal/interest fields', () => {
  // Exact scenario reported on E500 / EM00728: edited amount 9000 while stale DB interest remained 900000
  assert.deepEqual(
    extractLoanRepaymentParts({
      amount: 9000,
      principal: 0,
      interest: 900000,
      details: 'Penalty: 0',
    }),
    { principal: 0, interest: 9000, penalty: 0 }
  );

  // Case where principal + interest exceeded edited amount
  assert.deepEqual(
    extractLoanRepaymentParts({
      amount: 109000,
      principal: 100000,
      interest: 15000,
      details: '',
    }),
    { principal: 100000, interest: 9000, penalty: 0 }
  );

  // Normal row with penalty preserved
  assert.deepEqual(
    extractLoanRepaymentParts({
      amount: 11750,
      principal: 10000,
      interest: 1250,
      details: 'Penalty: 500 | Settled Cycles: 1',
    }),
    { principal: 10000, interest: 1250, penalty: 500 }
  );
});

test('buildMemberLoanHistoryReport summarizes member loans, principal repaid, interest, penalties, and running balance', () => {
  const members = [
    { mNo: 'E001', name: 'N. P. Malini', branchId: 'B1', groupId: 'G1', status: 'Active' },
    { mNo: 'E002', name: 'K. A. Sunil', branchId: 'B1', groupId: 'G1', status: 'Active' },
  ];
  const txs = [
    { id: 'L1', direction: 'OUT', receiptNo: 'PV00001', mNo: 'E001', date: '2026-01-01', category: 'Loan Issue', amount: 50000, branchId: 'B1', status: 'Active' },
    { id: 'R1', direction: 'IN', receiptNo: 'RE00001', mNo: 'E001', date: '2026-02-01', category: 'Loan Repayment', amount: 11500, principal: 10000, interest: 1250, details: 'Penalty: 250 | Settled Cycles: 1', loanId: 'L1', branchId: 'B1', status: 'Active' },
    { id: 'R2', direction: 'IN', receiptNo: 'RE00002', mNo: 'E001', date: '2026-03-01', category: 'Loan Repayment', amount: 1000, principal: 0, interest: 1000, details: 'Settled Cycles: 2', loanId: 'L1', branchId: 'B1', status: 'Active' },
    { id: 'F1', direction: 'IN', receiptNo: 'RE00003', mNo: 'E001', date: '2026-03-10', category: 'Fines', amount: 500, details: 'Late fine', branchId: 'B1', status: 'Active' },
    { id: 'C1', direction: 'OUT', receiptNo: 'PV00099', mNo: 'E001', date: '2026-04-01', category: 'Loan Issue', amount: 25000, branchId: 'B1', status: 'Cancelled' },
  ];

  const report = buildMemberLoanHistoryReport({
    transactions: txs,
    members,
    sessionBranchId: 'ALL',
    selectedBranchId: 'B1',
    selectedGroupId: 'ALL',
    memberFilterMode: 'ALL',
    resolveBranchId: (v) => String(v || ''),
    resolveGroupId: (v) => String(v || ''),
    resolveBranchName: (v) => (v === 'B1' ? 'Colombo Central' : String(v || '')),
    resolveGroupName: (v) => (v === 'G1' ? 'Team A' : String(v || '')),
  });

  assert.equal(report.members.length, 2);
  const m1 = report.members[0];
  assert.equal(m1.mNo, 'E001');
  assert.equal(m1.loanCount, 1);
  assert.equal(m1.activeLoanCount, 1);
  assert.equal(m1.totalLoansIssued, 50000);
  assert.equal(m1.totalPrincipalRepaid, 10000);
  assert.equal(m1.totalInterestCollected, 2250);
  assert.equal(m1.totalLoanPenalty, 250);
  assert.equal(m1.totalFinesPaid, 500);
  assert.equal(m1.totalPenaltyAndFines, 750);
  assert.equal(m1.outstandingBalance, 40000);
  assert.equal(m1.timelineRows.length, 4);
  assert.equal(m1.timelineRows[0].runningLoanBalance, 50000);
  assert.equal(m1.timelineRows[1].runningLoanBalance, 40000);
  assert.equal(m1.timelineRows[2].runningLoanBalance, 40000);
  assert.equal(m1.timelineRows[3].runningLoanBalance, 40000);

  // Specific member lookup still works cleanly for members with 0 loans
  const specReport = buildMemberLoanHistoryReport({
    transactions: txs,
    members,
    sessionBranchId: 'ALL',
    selectedBranchId: 'B1',
    selectedGroupId: 'ALL',
    memberFilterMode: 'SPECIFIC',
    specificMemberNo: 'E002',
    resolveBranchId: (v) => String(v || ''),
    resolveGroupId: (v) => String(v || ''),
    resolveBranchName: (v) => (v === 'B1' ? 'Colombo Central' : String(v || '')),
    resolveGroupName: (v) => (v === 'G1' ? 'Team A' : String(v || '')),
  });
  assert.equal(specReport.members.length, 1);
  assert.equal(specReport.members[0].mNo, 'E002');
  assert.equal(specReport.members[0].totalLoansIssued, 0);
  assert.equal(specReport.members[0].outstandingBalance, 0);
});

test('getSpecificTypeTransactionAmount extracts Loan Interest and extractExpenseAccountInfo resolves expense accounts', () => {
  const repTx = { direction: 'IN', category: 'Loan Repayment', amount: 11250, principal: 10000, interest: 1250 };
  assert.deepEqual(getSpecificTypeTransactionAmount(repTx, 'Loan Interest'), { matched: true, amount: 1250 });
  assert.deepEqual(getSpecificTypeTransactionAmount({ direction: 'IN', category: 'Loan Repayment', amount: 10000, principal: 10000, interest: 0 }, 'Loan Interest'), { matched: false, amount: 0 });
  assert.deepEqual(getSpecificTypeTransactionAmount({ direction: 'IN', category: 'Fines', amount: 500 }, 'Loan Repayment'), { matched: true, amount: 500 });

  const bMap = buildBranchExpenseMap(
    [{ id: 'B1', name: 'DCF', expenseSettings: { EXP001: 'Stationary', EXP002: 'Office Expenses' } }],
    (v) => String(v || '')
  );
  assert.equal(extractExpenseAccountInfo({ branchId: 'B1', details: 'Ink | Account: EXP001 (Stationary)' }, bMap).label, 'EXP001 - Stationary');
  assert.equal(extractExpenseAccountInfo({ branchId: 'B1', details: 'Staff Salary' }, bMap).code, 'OTHER_OFFICE');
});


