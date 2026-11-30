import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  resolveApplicableMonthlyRate,
  calculateLoanSchedule,
  allocateInterestPaymentOldestFirst,
  formatLoanCycleTags,
  parseLoanCycleTags,
} from './loan-engine';

test('addDaysIso advances dates cleanly in UTC without timezone drift', () => {
  assert.equal(addDaysIso('2026-01-01', 30), '2026-01-31');
  assert.equal(addDaysIso('2026-01-31', 30), '2026-03-02');
  assert.equal(addDaysIso('2026-01-01', 60), '2026-03-02');
  assert.equal(addDaysIso('2026-01-01', 90), '2026-04-01');
});

test('resolveApplicableMonthlyRate prioritizes member personal rate within date window over branch rate', () => {
  const branch = { id: 'B1', interestRates: { '2026': '2.50', '2025': '2.00' } };
  const member = {
    mNo: 'DCF001',
    branchId: 'B1',
    personalSettings: { customRate: 1.5, rateFrom: '2026-03-01', rateTo: '2026-05-31' },
  };

  assert.deepEqual(resolveApplicableMonthlyRate(member, branch, '2026-04-15'), {
    rate: 1.5,
    source: 'Personal Custom Rate',
  });
  assert.deepEqual(resolveApplicableMonthlyRate(member, branch, '2026-06-15'), {
    rate: 2.5,
    source: 'Branch Monthly Rate',
  });
  assert.deepEqual(resolveApplicableMonthlyRate(null, branch, '2025-11-10'), {
    rate: 2,
    source: 'Branch Monthly Rate',
  });
});

test('calculateLoanSchedule applies 30-day reducing balance and handles interest-only months + overdue arrears FIFO', () => {
  const branch = { id: 'B1', interestRates: { '2026': '2.00' } }; // 2% monthly
  const member = { mNo: 'DCF001', branchId: 'B1', personalSettings: null };
  const loan = {
    id: 'LN100',
    direction: 'OUT',
    mNo: 'DCF001',
    date: '2026-01-01',
    category: 'Loan Issue',
    amount: 10000,
    status: 'Active',
  };

  // Cycle 1 due: 2026-01-31 -> 2% of 10000 = 200. Member pays ONLY interest 200 on 2026-01-31 (principal = 0).
  // Cycle 2 due: 2026-03-02 -> balance still 10000 -> 2% of 10000 = 200. Unpaid!
  // Member pays 4000 principal (and 0 interest) on 2026-03-02 -> balance becomes 6000 for Cycle 3!
  // Cycle 3 due: 2026-04-01 -> 2% of 6000 = 120.
  const repayments = [
    {
      id: 'INC1',
      direction: 'IN',
      mNo: 'DCF001',
      date: '2026-01-31',
      category: 'Loan Repayment',
      loanId: 'LN100',
      principal: 0,
      interest: 200,
      details: 'Settled Cycles: 1',
      status: 'Active',
    },
    {
      id: 'INC2',
      direction: 'IN',
      mNo: 'DCF001',
      date: '2026-03-02',
      category: 'Loan Repayment',
      loanId: 'LN100',
      principal: 4000,
      interest: 0,
      details: '',
      status: 'Active',
    },
  ];

  const schedule = calculateLoanSchedule({
    loan,
    repayments,
    asOfDate: '2026-04-05',
    member,
    branch,
  });

  assert.equal(schedule.outstandingPrincipal, 6000);
  assert.equal(schedule.cycles.length, 3);

  assert.equal(schedule.cycles[0].status, 'paid');
  assert.equal(schedule.cycles[0].principalBase, 10000);
  assert.equal(schedule.cycles[0].expectedInterest, 200);

  // Cycle 2 remained 10000 because principal payment on 2026-03-02 reduces NEXT month (Cycle 3)
  assert.equal(schedule.cycles[1].dueDate, '2026-03-02');
  assert.equal(schedule.cycles[1].principalBase, 10000);
  assert.equal(schedule.cycles[1].expectedInterest, 200);
  assert.equal(schedule.cycles[1].status, 'overdue');

  assert.equal(schedule.cycles[2].dueDate, '2026-04-01');
  assert.equal(schedule.cycles[2].principalBase, 6000);
  assert.equal(schedule.cycles[2].expectedInterest, 120);
  assert.equal(schedule.cycles[2].status, 'overdue');

  assert.equal(schedule.totalDueInterest, 320);

  // Subsequent payment of 250 settles Cycle 2 first (200) and applies 50 to Cycle 3!
  const alloc = allocateInterestPaymentOldestFirst(schedule.unpaidCycles, 250);
  assert.deepEqual(alloc.settledCycles, [2, 3]);
  assert.equal(alloc.allocations[0].applied, 200);
  assert.equal(alloc.allocations[0].fullySettled, true);
  assert.equal(alloc.allocations[1].applied, 50);
  assert.equal(alloc.allocations[1].remainingAfter, 70);
});

test('calculateLoanSchedule respects admin exempted cycles and tag serialization', () => {
  const branch = { id: 'B1', interestRates: { '2026': '2.5' } };
  const loan = {
    id: 'LN200',
    direction: 'OUT',
    mNo: 'DCF002',
    date: '2026-01-01',
    category: 'Loan Issue',
    amount: 10000,
    status: 'Active',
  };
  const tags = formatLoanCycleTags([2], [1]);
  assert.equal(tags, 'Settled Cycles: 2 | Exempted Cycles: 1');
  assert.deepEqual(parseLoanCycleTags(tags), { settledCycles: [2], exemptedCycles: [1] });

  const schedule = calculateLoanSchedule({
    loan,
    repayments: [],
    asOfDate: '2026-03-02',
    branch,
    sessionExemptCycles: [1],
  });

  assert.equal(schedule.cycles.length, 2);
  assert.equal(schedule.cycles[0].status, 'exempted');
  assert.equal(schedule.cycles[0].remainingInterest, 0);
  assert.equal(schedule.cycles[1].remainingInterest, 250);
  assert.equal(schedule.totalDueInterest, 250);
});

test('calculateLoanSchedule reconciles edited-down transaction amount when stale interest field is larger', () => {
  const branch = { id: 'B1', interestRates: { '2026': '3.0' } }; // 3% monthly on 500,000 = 15,000 -> after 200k repaid = 300,000 * 3% = 9,000
  const loan = {
    id: 'PAY1795749932044',
    direction: 'OUT',
    mNo: 'E500',
    date: '2026-07-14',
    category: 'Loan Issue',
    amount: 500000,
    status: 'Active',
  };
  const repayments = [
    { id: '1', direction: 'IN', mNo: 'E500', date: '2026-08-14', category: 'Loan Repayment', loanId: 'PAY1795749932044', amount: 15000, principal: 0, interest: 15000, status: 'Active' },
    { id: '2', direction: 'IN', mNo: 'E500', date: '2026-09-14', category: 'Loan Repayment', loanId: 'PAY1795749932044', amount: 15000, principal: 0, interest: 15000, status: 'Active' },
    { id: '3', direction: 'IN', mNo: 'E500', date: '2026-09-14', category: 'Loan Repayment', loanId: 'PAY1795749932044', amount: 200000, principal: 200000, interest: 0, status: 'Active' },
    // Stale pre-fix edited row: amount edited to 9000 while DB interest stayed 900000
    { id: '4', direction: 'IN', mNo: 'E500', date: '2026-10-14', category: 'Loan Repayment', loanId: 'PAY1795749932044', amount: 9000, principal: 0, interest: 900000, status: 'Active' },
  ];

  const schedule = calculateLoanSchedule({
    loan,
    repayments,
    asOfDate: '2026-11-14',
    branch,
  });

  assert.equal(schedule.outstandingPrincipal, 300000);
  // Cycle 1: 15000 paid, Cycle 2: 15000 paid, Cycle 3: 9000 paid (NOT 900000!), Cycle 4: 9000 due
  assert.equal(schedule.totalPaidInterest, 39000);
  assert.equal(schedule.totalDueInterest, 9000);
});
