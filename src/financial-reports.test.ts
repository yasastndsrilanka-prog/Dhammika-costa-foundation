import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLoanRepaymentParts,
  buildLoanReportColumns,
  buildLoanRepaymentMatrixData,
  buildIncomeExpenditureReport,
} from './financial-reports';

test('buildLoanRepaymentMatrixData builds Photo 3 year-grouped columns and 2 rows per member (principal & interest)', () => {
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
  ];

  const matrix = buildLoanRepaymentMatrixData({
    transactions: txs,
    members,
    cols,
    fyStartMonth: 6,
    includeAllActiveMembers: true,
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
  assert.equal(mem1.principalRowTotal, 5000);
  assert.equal(mem1.interestRowTotal, 800);
  assert.equal(matrix.grandPrincipalTotal, 5000);
  assert.equal(matrix.grandInterestTotal, 800);
  assert.equal(matrix.grandCombinedTotal, 5800);
  assert.equal(matrix.unpaidMembers, 1);
});

test('buildIncomeExpenditureReport produces exact Photo 4 balanced columns for branch-wise financial year', () => {
  const members = [{ mNo: 'E001', name: 'Member 1', branchId: 'B1', groupId: 'G1', status: 'Active' }];
  const txs = [
    // Prior to FY 2025-2026 (before 2025-04-01)
    { id: '1', direction: 'IN', mNo: 'E001', date: '2025-01-10', category: 'Membership Fee', amount: 6000000, branchId: 'B1', status: 'Active' },
    { id: '2', direction: 'OUT', mNo: '-', date: '2025-02-01', category: 'Office Expenses', amount: 81901.5, branchId: 'B1', status: 'Active' },
    { id: '3', direction: 'OUT', mNo: 'E001', date: '2025-03-01', category: 'Loan Issue', amount: 2000000, branchId: 'B1', status: 'Active' },
    { id: '4', direction: 'IN', mNo: 'E001', date: '2025-03-20', category: 'Loan Repayment', amount: 175151.5, principal: 175151.5, interest: 0, branchId: 'B1', status: 'Active' },
    // Within FY 2025-2026 (2025-04-01 to 2026-03-31)
    { id: '5', direction: 'IN', mNo: 'E001', date: '2025-06-01', category: 'Membership Fee', amount: 2122700, branchId: 'B1', status: 'Active' },
    { id: '6', direction: 'IN', mNo: 'E001', date: '2025-07-01', category: 'Loan Repayment', amount: 490207, principal: 100000, interest: 390207, branchId: 'B1', status: 'Active' },
    { id: '7', direction: 'IN', mNo: 'E001', date: '2025-08-01', category: 'Fines', amount: 96400, branchId: 'B1', status: 'Active' },
    { id: '8', direction: 'OUT', mNo: 'E001', date: '2025-09-01', category: 'Welfare Fund', amount: 1400000, branchId: 'B1', status: 'Active' },
    { id: '9', direction: 'OUT', mNo: '-', date: '2025-10-01', category: 'Office Expenses', amount: 2760, details: 'Account: E01', branchId: 'B1', status: 'Active' },
    { id: '10', direction: 'OUT', mNo: '-', date: '2025-11-01', category: 'Office Expenses', amount: 120000, details: 'Staff Salary', branchId: 'B1', status: 'Active' },
  ];

  const report = buildIncomeExpenditureReport({
    transactions: txs,
    members,
    selectedBranchId: 'B1',
    sessionBranchId: 'ALL',
    branchLabel: 'Colombo Central',
    periodStart: '2025-04-01',
    periodEnd: '2026-03-31',
    titleYearLabel: '2025-2026',
    resolveBranchId: (v) => String(v || ''),
  });

  assert.equal(report.prevYearAsset, 5918098.5);
  assert.equal(report.memberFees, 2122700);
  assert.equal(report.interestIncome, 390207);
  assert.equal(report.finesIncome, 96400);
  assert.equal(report.totalReceipts, 2609307);

  assert.equal(report.welfarePayments, 1400000);
  assert.equal(report.officeExpenses, 2760);
  assert.equal(report.salaryPayments, 120000);
  assert.equal(report.totalPayments, 1522760);

  assert.equal(report.prevLoansReceivable, 1824848.5);
  assert.equal(report.fyLoansIssued, 0);
  assert.equal(report.fyLoanPrincipalRepaid, 100000);
  assert.equal(report.closingLoansReceivable, 1724848.5);

  assert.equal(report.closingNetAsset, 7004645.5);
  assert.equal(report.grandAssetTotal, 8527405.5);
  assert.equal(report.totalPayments + report.closingNetAsset, report.grandAssetTotal);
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

