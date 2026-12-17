import type { InValue } from '@libsql/client/web';
import { hashPassword, normalizeSql, type DbExecutor } from './dbHandler';

interface BranchRow {
  id: string;
  name: string;
  status: string;
  fyStartMonth: number;
  interestRates: string;
  feeSettings: string;
  expenseSettings: string;
  [key: string]: unknown;
}

interface GroupRow {
  id: string;
  branchId: string;
  name: string;
  status: string;
  [key: string]: unknown;
}

interface MemberRow {
  mNo: string;
  branchId: string;
  groupId: string;
  name: string;
  chiefName: string;
  chiefRel: string;
  chiefPhone: string;
  phone: string;
  dob: string;
  nic: string;
  address: string;
  nomiName: string;
  nomiNic: string;
  nomiPhone: string;
  nomiRel: string;
  status: string;
  regDate: string;
  memberType: string;
  beneficiaries: string;
  docsCollected: string;
  personalSettings: string;
  [key: string]: unknown;
}

interface TransactionRow {
  id: string;
  direction: string;
  receiptNo: string;
  mNo: string;
  date: string;
  category: string;
  amount: number;
  details: string;
  branchId: string;
  months: string | null;
  year: string | null;
  loanId: string | null;
  principal: number | null;
  interest: number | null;
  createdBy: string;
  status: string;
  [key: string]: unknown;
}

interface UserRow {
  id: string;
  username: string;
  password: string;
  branchId: string;
  role: string;
  access: string;
  [key: string]: unknown;
}

function createInitialState() {
  const branches: BranchRow[] = [
    {
      id: 'B1',
      name: 'Colombo Central',
      status: 'Active',
      fyStartMonth: 1,
      interestRates: JSON.stringify({ '2026': '2.50' }),
      feeSettings: JSON.stringify({ '2026': { monthlyFee: '250', welfareFund: '5000' } }),
      expenseSettings: JSON.stringify({ E01: 'Stationery & Printing', E02: 'Utility Bills', E03: 'Meeting Refreshments' }),
    },
    {
      id: 'B2',
      name: 'Kandy Regional',
      status: 'Active',
      fyStartMonth: 4,
      interestRates: JSON.stringify({ '2026': '3.00' }),
      feeSettings: JSON.stringify({ '2026': { monthlyFee: '200', welfareFund: '4000' } }),
      expenseSettings: JSON.stringify({ E01: 'Stationery & Printing', E02: 'Hall Rent' }),
    },
  ];

  const groups: GroupRow[] = [
    { id: 'G1', branchId: 'B1', name: 'Samurdhi Team A', status: 'Active' },
    { id: 'G2', branchId: 'B1', name: 'Ekabaddha Team B', status: 'Active' },
    { id: 'G3', branchId: 'B2', name: 'Senkadagala Team 1', status: 'Active' },
  ];

  const members: MemberRow[] = [
    {
      mNo: 'DCF001',
      branchId: 'B1',
      groupId: 'G1',
      name: 'K. A. Sunil Perera',
      chiefName: 'K. A. Sunil Perera',
      chiefRel: 'Self',
      chiefPhone: '0771234567',
      phone: '0771234567',
      dob: '1982-05-14',
      nic: '821351234V',
      address: 'No. 45, Baseline Road, Colombo 09',
      nomiName: 'M. D. Kumari Perera',
      nomiNic: '856120987V',
      nomiPhone: '0772345678',
      nomiRel: 'Spouse',
      status: 'Active',
      regDate: '2026-01-10',
      memberType: 'Permanent',
      beneficiaries: JSON.stringify([
        { name: 'M. D. Kumari Perera', relation: 'Spouse', nic: '856120987V', dob: '1985-04-12', status: 'Active' },
      ]),
      docsCollected: JSON.stringify(['Chief Birth Certificate', 'Chief NIC']),
      personalSettings: JSON.stringify({}),
    },
    {
      mNo: 'DCF002',
      branchId: 'B1',
      groupId: 'G2',
      name: 'N. P. Malini Fernando',
      chiefName: 'N. P. Malini Fernando',
      chiefRel: 'Self',
      chiefPhone: '0719876543',
      phone: '0719876543',
      dob: '1979-11-22',
      nic: '798270456V',
      address: 'No. 12, Temple Lane, Borella',
      nomiName: 'R. S. Fernando',
      nomiNic: '200214500123',
      nomiPhone: '0714567890',
      nomiRel: 'Child',
      status: 'Active',
      regDate: '2026-02-05',
      memberType: 'Permanent',
      beneficiaries: JSON.stringify([
        { name: 'R. S. Fernando', relation: 'Child', nic: '200214500123', dob: '2002-05-24', status: 'Active' },
      ]),
      docsCollected: JSON.stringify(['Chief NIC']),
      personalSettings: JSON.stringify({}),
    },
    {
      mNo: 'DCF003',
      branchId: 'B2',
      groupId: 'G3',
      name: 'H. M. Bandula Wijesinghe',
      chiefName: 'H. M. Bandula Wijesinghe',
      chiefRel: 'Self',
      chiefPhone: '0765551234',
      phone: '0765551234',
      dob: '1988-08-03',
      nic: '882160789V',
      address: 'No. 88, Peradeniya Road, Kandy',
      nomiName: 'S. K. Wijesinghe',
      nomiNic: '905120334V',
      nomiPhone: '0765559876',
      nomiRel: 'Spouse',
      status: 'Active',
      regDate: '2026-04-12',
      memberType: 'Temporary',
      beneficiaries: JSON.stringify([]),
      docsCollected: JSON.stringify(['Chief Birth Certificate', 'Chief NIC']),
      personalSettings: JSON.stringify({}),
    },
  ];

  const transactions: TransactionRow[] = [
    {
      id: 'INC1768000001',
      direction: 'IN',
      receiptNo: 'RE00001',
      mNo: 'DCF001',
      date: '2026-01-15',
      category: 'Entrance Fee',
      amount: 1000,
      details: 'New Member Entrance Fee',
      branchId: 'B1',
      months: null,
      year: null,
      loanId: null,
      principal: null,
      interest: null,
      createdBy: 'admin',
      status: 'Active',
    },
    {
      id: 'INC1768000002',
      direction: 'IN',
      receiptNo: 'RE00002',
      mNo: 'DCF001',
      date: '2026-02-10',
      category: 'Membership Fee',
      amount: 500,
      details: 'Paid Months: Jan, Feb (2026)',
      branchId: 'B1',
      months: null,
      year: '2026',
      loanId: null,
      principal: null,
      interest: null,
      createdBy: 'admin',
      status: 'Active',
    },
    {
      id: 'PAY1768000003',
      direction: 'OUT',
      receiptNo: 'PV00001',
      mNo: '-',
      date: '2026-02-18',
      category: 'Office Expenses',
      amount: 1200,
      details: 'E01 - Stationery & Printing',
      branchId: 'B1',
      months: null,
      year: null,
      loanId: null,
      principal: null,
      interest: null,
      createdBy: 'admin',
      status: 'Active',
    },
    {
      id: 'PAY1768000004',
      direction: 'OUT',
      receiptNo: 'PV00002',
      mNo: 'DCF002',
      date: '2026-07-01',
      category: 'Loan Issue',
      amount: 50000,
      details: 'Loan Disbursed to Member',
      branchId: 'B1',
      months: null,
      year: null,
      loanId: null,
      principal: null,
      interest: null,
      createdBy: 'admin',
      status: 'Active',
    },
    {
      id: 'INC1768000005',
      direction: 'IN',
      receiptNo: 'RE00003',
      mNo: 'DCF002',
      date: '2026-08-10',
      category: 'Loan Repayment',
      amount: 11250,
      details: 'Settled Cycles: 1',
      branchId: 'B1',
      months: null,
      year: null,
      loanId: 'PAY1768000004',
      principal: 10000,
      interest: 1250,
      createdBy: 'admin',
      status: 'Active',
    },
    {
      id: 'PAY1768000006',
      direction: 'OUT',
      receiptNo: 'PV00003',
      mNo: 'DCF001',
      date: '2026-09-10',
      category: 'Loan Issue',
      amount: 20000,
      details: 'Loan Disbursed to Member',
      branchId: 'B1',
      months: null,
      year: null,
      loanId: null,
      principal: null,
      interest: null,
      createdBy: 'admin',
      status: 'Active',
    },
    {
      id: 'INC1768000007',
      direction: 'IN',
      receiptNo: 'RE00004',
      mNo: 'DCF002',
      date: '2026-09-15',
      category: 'Fines',
      amount: 500,
      details: 'Late meeting fine',
      branchId: 'B1',
      months: null,
      year: null,
      loanId: null,
      principal: null,
      interest: null,
      createdBy: 'admin',
      status: 'Active',
    },
    {
      id: 'PAY1768000008',
      direction: 'OUT',
      receiptNo: 'PV00004',
      mNo: 'DCF003',
      date: '2026-10-05',
      category: 'Welfare Fund',
      amount: 4000,
      details: 'Member Welfare Support',
      branchId: 'B2',
      months: null,
      year: null,
      loanId: null,
      principal: null,
      interest: null,
      createdBy: 'admin',
      status: 'Active',
    },
    {
      id: 'PAY1768000009',
      direction: 'OUT',
      receiptNo: 'PV00005',
      mNo: '-',
      date: '2026-10-30',
      category: 'Office Expenses',
      amount: 15000,
      details: 'Staff Salary (October)',
      branchId: 'B1',
      months: null,
      year: null,
      loanId: null,
      principal: null,
      interest: null,
      createdBy: 'admin',
      status: 'Active',
    },
  ];

  const users: UserRow[] = [
    {
      id: 'U1',
      username: 'admin',
      password: hashPassword('admin123'),
      branchId: 'ALL',
      role: 'Admin',
      access: JSON.stringify([
        'dashboard',
        'incomes',
        'payments',
        'registration',
        'database',
        'history',
        'reports',
        'admin',
      ]),
    },
    {
      id: 'U2',
      username: 'colombo',
      password: hashPassword('colombo123'),
      branchId: 'B1',
      role: 'User',
      access: JSON.stringify(['dashboard', 'incomes', 'payments', 'registration', 'database', 'history', 'reports']),
    },
  ];

  return { branches, groups, members, transactions, users };
}

function cloneRow<T extends Record<string, unknown>>(row: T): Record<string, unknown> {
  return { ...row };
}

export function createMockDb(): DbExecutor {
  const state = createInitialState();

  return {
    async execute(stmt: string | { sql: string; args?: InValue[] }): Promise<{ rows: Record<string, unknown>[] }> {
      const rawSql = typeof stmt === 'string' ? stmt : stmt.sql;
      const args = typeof stmt === 'string' ? [] : (stmt.args ?? []);
      const sql = normalizeSql(rawSql);

      // Idempotent schema migrations
      if (sql.startsWith('ALTER TABLE ')) {
        return { rows: [] };
      }

      // --- BRANCHES ---
      if (sql === normalizeSql('SELECT * FROM branches')) {
        return { rows: state.branches.map(cloneRow) };
      }
      if (sql === normalizeSql('SELECT id, name, status FROM branches')) {
        return { rows: state.branches.map((b) => ({ id: b.id, name: b.name, status: b.status })) };
      }
      if (sql === normalizeSql('SELECT id, name, status, fyStartMonth, expenseSettings FROM branches')) {
        return {
          rows: state.branches.map((b) => ({
            id: b.id,
            name: b.name,
            status: b.status,
            fyStartMonth: b.fyStartMonth,
            expenseSettings: b.expenseSettings,
          })),
        };
      }
      if (sql === normalizeSql('SELECT id, name, status FROM branches WHERE id = ?')) {
        const b = state.branches.find((row) => String(row.id) === String(args[0]));
        return { rows: b ? [{ id: b.id, name: b.name, status: b.status }] : [] };
      }
      if (sql === normalizeSql('INSERT INTO branches (id, name, status, fyStartMonth, interestRates, feeSettings, expenseSettings) VALUES (?,?,?,?,?,?,?)')) {
        state.branches.push({
          id: String(args[0] ?? ''),
          name: String(args[1] ?? ''),
          status: String(args[2] ?? 'Active'),
          fyStartMonth: Number(args[3] ?? 1),
          interestRates: String(args[4] ?? '{}'),
          feeSettings: String(args[5] ?? '{}'),
          expenseSettings: String(args[6] ?? '{}'),
        });
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE branches SET status = ? WHERE id = ?')) {
        const b = state.branches.find((row) => String(row.id) === String(args[1]));
        if (b) b.status = String(args[0] ?? b.status);
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE branches SET name = ?, fyStartMonth = ? WHERE id = ?')) {
        const b = state.branches.find((row) => String(row.id) === String(args[2]));
        if (b) {
          b.name = String(args[0] ?? b.name);
          b.fyStartMonth = Number(args[1] ?? b.fyStartMonth);
        }
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE branches SET interestRates = ? WHERE id = ?')) {
        const b = state.branches.find((row) => String(row.id) === String(args[1]));
        if (b) b.interestRates = String(args[0] ?? '{}');
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE branches SET feeSettings = ? WHERE id = ?')) {
        const b = state.branches.find((row) => String(row.id) === String(args[1]));
        if (b) b.feeSettings = String(args[0] ?? '{}');
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE branches SET expenseSettings = ? WHERE id = ?')) {
        const b = state.branches.find((row) => String(row.id) === String(args[1]));
        if (b) b.expenseSettings = String(args[0] ?? '{}');
        return { rows: [] };
      }

      // --- GROUPS ---
      if (sql === normalizeSql('SELECT * FROM groups')) {
        return { rows: state.groups.map(cloneRow) };
      }
      if (sql === normalizeSql('SELECT id, name, branchId, status FROM groups')) {
        return {
          rows: state.groups.map((g) => ({
            id: g.id,
            name: g.name,
            branchId: g.branchId,
            status: g.status,
          })),
        };
      }
      if (sql === normalizeSql('INSERT INTO groups (id, branchId, name, status) VALUES (?,?,?,?)')) {
        state.groups.push({
          id: String(args[0] ?? ''),
          branchId: String(args[1] ?? ''),
          name: String(args[2] ?? ''),
          status: String(args[3] ?? 'Active'),
        });
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE groups SET status = ? WHERE id = ?')) {
        const g = state.groups.find((row) => String(row.id) === String(args[1]));
        if (g) g.status = String(args[0] ?? g.status);
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE groups SET name = ?, branchId = ? WHERE id = ?')) {
        const g = state.groups.find((row) => String(row.id) === String(args[2]));
        if (g) {
          g.name = String(args[0] ?? g.name);
          g.branchId = String(args[1] ?? g.branchId);
        }
        return { rows: [] };
      }
      if (sql === normalizeSql('DELETE FROM groups WHERE id = ?')) {
        state.groups = state.groups.filter((row) => String(row.id) !== String(args[0]));
        return { rows: [] };
      }

      // --- MEMBERS ---
      if (sql === normalizeSql('SELECT * FROM members')) {
        return { rows: state.members.map(cloneRow) };
      }
      if (sql === normalizeSql('SELECT * FROM members ORDER BY regDate DESC')) {
        return {
          rows: [...state.members]
            .sort((a, b) => String(b.regDate || '').localeCompare(String(a.regDate || '')))
            .map(cloneRow),
        };
      }
      if (sql === normalizeSql('SELECT mNo FROM members')) {
        return { rows: state.members.map((m) => ({ mNo: m.mNo })) };
      }
      if (sql === normalizeSql('SELECT mNo, name, branchId, groupId FROM members')) {
        return {
          rows: state.members.map((m) => ({
            mNo: m.mNo,
            name: m.name,
            branchId: m.branchId,
            groupId: m.groupId,
          })),
        };
      }
      if (sql === normalizeSql('SELECT mNo, name, branchId, groupId, status FROM members')) {
        return {
          rows: state.members.map((m) => ({
            mNo: m.mNo,
            name: m.name,
            branchId: m.branchId,
            groupId: m.groupId,
            status: m.status,
          })),
        };
      }
      if (sql === normalizeSql('SELECT mNo, name, branchId FROM members')) {
        return {
          rows: state.members.map((m) => ({
            mNo: m.mNo,
            name: m.name,
            branchId: m.branchId,
          })),
        };
      }
      if (
        sql ===
        normalizeSql(
          'INSERT INTO members (mNo, branchId, groupId, name, chiefName, chiefRel, chiefPhone, phone, dob, nic, address, nomiName, nomiNic, nomiPhone, nomiRel, status, regDate, memberType, beneficiaries, docsCollected) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
        )
      ) {
        const candidateMNo = String(args[0] ?? '').trim();
        if (!candidateMNo) {
          throw new Error('Membership Number is required.');
        }
        if (
          state.members.some(
            (row) => String(row.mNo || '').trim().toUpperCase() === candidateMNo.toUpperCase()
          )
        ) {
          throw new Error(`Membership Number "${candidateMNo}" already exists!`);
        }
        state.members.push({
          mNo: candidateMNo,
          branchId: String(args[1] ?? ''),
          groupId: String(args[2] ?? ''),
          name: String(args[3] ?? ''),
          chiefName: String(args[4] ?? ''),
          chiefRel: String(args[5] ?? ''),
          chiefPhone: String(args[6] ?? ''),
          phone: String(args[7] ?? ''),
          dob: String(args[8] ?? ''),
          nic: String(args[9] ?? ''),
          address: String(args[10] ?? ''),
          nomiName: String(args[11] ?? ''),
          nomiNic: String(args[12] ?? ''),
          nomiPhone: String(args[13] ?? ''),
          nomiRel: String(args[14] ?? ''),
          status: String(args[15] ?? 'Active'),
          regDate: String(args[16] ?? ''),
          memberType: String(args[17] ?? 'Permanent'),
          beneficiaries: String(args[18] ?? '[]'),
          docsCollected: String(args[19] ?? '[]'),
          personalSettings: '{}',
        });
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE members SET status = ? WHERE mNo = ?')) {
        const m = state.members.find((row) => String(row.mNo) === String(args[1]));
        if (m) m.status = String(args[0] ?? m.status);
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE members SET beneficiaries = ? WHERE mNo = ?')) {
        const m = state.members.find((row) => String(row.mNo) === String(args[1]));
        if (m) m.beneficiaries = String(args[0] ?? '[]');
        return { rows: [] };
      }
      if (
        sql ===
        normalizeSql(
          'UPDATE members SET mNo = ?, branchId = ?, groupId = ?, name = ?, nic = ?, phone = ?, dob = ?, address = ?, chiefName = ?, chiefRel = ?, chiefPhone = ?, nomiName = ?, nomiNic = ?, nomiPhone = ?, nomiRel = ?, memberType = ?, beneficiaries = ?, docsCollected = ?, personalSettings = ?, regDate = ? WHERE mNo = ?'
        )
      ) {
        const newMNo = String(args[0] ?? '').trim();
        const origMNo = String(args[20] ?? '').trim();
        if (!newMNo) {
          throw new Error('Membership Number is required.');
        }
        const m = state.members.find((row) => String(row.mNo) === origMNo);
        if (
          state.members.some(
            (row) =>
              row !== m && String(row.mNo || '').trim().toUpperCase() === newMNo.toUpperCase()
          )
        ) {
          throw new Error(`Membership Number "${newMNo}" already exists!`);
        }
        if (m) {
          m.mNo = newMNo;
          m.branchId = String(args[1] ?? m.branchId);
          m.groupId = String(args[2] ?? m.groupId);
          m.name = String(args[3] ?? m.name);
          m.nic = String(args[4] ?? m.nic);
          m.phone = String(args[5] ?? m.phone);
          m.dob = String(args[6] ?? m.dob);
          m.address = String(args[7] ?? m.address);
          m.chiefName = String(args[8] ?? m.chiefName);
          m.chiefRel = String(args[9] ?? m.chiefRel);
          m.chiefPhone = String(args[10] ?? m.chiefPhone);
          m.nomiName = String(args[11] ?? m.nomiName);
          m.nomiNic = String(args[12] ?? m.nomiNic);
          m.nomiPhone = String(args[13] ?? m.nomiPhone);
          m.nomiRel = String(args[14] ?? m.nomiRel);
          m.memberType = String(args[15] ?? m.memberType);
          m.beneficiaries = String(args[16] ?? '[]');
          m.docsCollected = String(args[17] ?? '[]');
          m.personalSettings = String(args[18] ?? '{}');
          m.regDate = String(args[19] ?? m.regDate);
        }
        return { rows: [] };
      }

      // --- TRANSACTIONS ---
      if (sql === normalizeSql('SELECT * FROM transactions')) {
        return { rows: state.transactions.map(cloneRow) };
      }
      if (sql === normalizeSql('SELECT * FROM transactions ORDER BY date DESC')) {
        return {
          rows: [...state.transactions]
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
            .map(cloneRow),
        };
      }
      if (
        sql ===
        normalizeSql(
          'INSERT INTO transactions (id, direction, receiptNo, mNo, date, category, amount, details, branchId, months, year, loanId, principal, interest, createdBy, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
        )
      ) {
        state.transactions.push({
          id: String(args[0] ?? ''),
          direction: String(args[1] ?? 'IN'),
          receiptNo: String(args[2] ?? ''),
          mNo: String(args[3] ?? '-'),
          date: String(args[4] ?? ''),
          category: String(args[5] ?? ''),
          amount: Number(args[6] ?? 0),
          details: String(args[7] ?? ''),
          branchId: String(args[8] ?? ''),
          months: args[9] === null || args[9] === undefined ? null : String(args[9]),
          year: args[10] === null || args[10] === undefined ? null : String(args[10]),
          loanId: args[11] === null || args[11] === undefined ? null : String(args[11]),
          principal: args[12] === null || args[12] === undefined ? null : Number(args[12]),
          interest: args[13] === null || args[13] === undefined ? null : Number(args[13]),
          createdBy: String(args[14] ?? 'admin'),
          status: String(args[15] ?? 'Active'),
        });
        return { rows: [] };
      }
      if (sql === normalizeSql("UPDATE transactions SET status = 'Cancelled' WHERE id = ?")) {
        const t = state.transactions.find((row) => String(row.id) === String(args[0]));
        if (t) t.status = 'Cancelled';
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE transactions SET receiptNo = ?, date = ?, amount = ?, details = ? WHERE id = ?')) {
        const t = state.transactions.find((row) => String(row.id) === String(args[4]));
        if (t) {
          t.receiptNo = String(args[0] ?? t.receiptNo);
          t.date = String(args[1] ?? t.date);
          t.amount = Number(args[2] ?? t.amount);
          t.details = String(args[3] ?? t.details);
        }
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE transactions SET receiptNo = ?, date = ?, amount = ?, principal = ?, interest = ?, details = ? WHERE id = ?')) {
        const t = state.transactions.find((row) => String(row.id) === String(args[6]));
        if (t) {
          t.receiptNo = String(args[0] ?? t.receiptNo);
          t.date = String(args[1] ?? t.date);
          t.amount = Number(args[2] ?? t.amount);
          t.principal = args[3] === null || args[3] === undefined ? null : Number(args[3]);
          t.interest = args[4] === null || args[4] === undefined ? null : Number(args[4]);
          t.details = String(args[5] ?? t.details);
        }
        return { rows: [] };
      }

      // --- USERS ---
      if (sql === normalizeSql('SELECT id, username, password, branchId, role, access FROM users WHERE username = ?')) {
        return {
          rows: state.users
            .filter((u) => String(u.username) === String(args[0]))
            .map(cloneRow),
        };
      }
      if (sql === normalizeSql('SELECT id, username, branchId, role, access FROM users WHERE id = ?')) {
        return {
          rows: state.users
            .filter((u) => String(u.id) === String(args[0]))
            .map((u) => ({
              id: u.id,
              username: u.username,
              branchId: u.branchId,
              role: u.role,
              access: u.access,
            })),
        };
      }
      if (sql === normalizeSql('SELECT id, username, branchId, role, access FROM users')) {
        return {
          rows: state.users.map((u) => ({
            id: u.id,
            username: u.username,
            branchId: u.branchId,
            role: u.role,
            access: u.access,
          })),
        };
      }
      if (sql === normalizeSql('INSERT INTO users (id, username, password, branchId, role, access) VALUES (?,?,?,?,?,?)')) {
        state.users.push({
          id: String(args[0] ?? ''),
          username: String(args[1] ?? ''),
          password: String(args[2] ?? ''),
          branchId: String(args[3] ?? ''),
          role: String(args[4] ?? 'User'),
          access: String(args[5] ?? '[]'),
        });
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE users SET username = ?, branchId = ?, password = ?, role = ?, access = ? WHERE id = ?')) {
        const u = state.users.find((row) => String(row.id) === String(args[5]));
        if (u) {
          u.username = String(args[0] ?? u.username);
          u.branchId = String(args[1] ?? u.branchId);
          u.password = String(args[2] ?? u.password);
          u.role = String(args[3] ?? u.role);
          u.access = String(args[4] ?? u.access);
        }
        return { rows: [] };
      }
      if (sql === normalizeSql('UPDATE users SET username = ?, branchId = ?, role = ?, access = ? WHERE id = ?')) {
        const u = state.users.find((row) => String(row.id) === String(args[4]));
        if (u) {
          u.username = String(args[0] ?? u.username);
          u.branchId = String(args[1] ?? u.branchId);
          u.role = String(args[2] ?? u.role);
          u.access = String(args[3] ?? u.access);
        }
        return { rows: [] };
      }
      if (sql === normalizeSql('DELETE FROM users WHERE id = ?')) {
        state.users = state.users.filter((row) => String(row.id) !== String(args[0]));
        return { rows: [] };
      }

      return { rows: [] };
    },
  };
}

let singletonMockDb: DbExecutor | null = null;

export function getMockDb(): DbExecutor {
  if (!singletonMockDb) {
    singletonMockDb = createMockDb();
  }
  return singletonMockDb;
}
