import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApiRequest } from './dbHandler';
import { createMockDb } from './mockDb';

test('mockDb supports public branches, login, session, and CRUD queries via handleApiRequest', async () => {
  const mockDb = createMockDb();
  const deps = { getDbClient: () => mockDb, getEnv: () => ({ SESSION_SECRET: 'test-secret' }) };

  // 1. Public branches
  const pubRes = await handleApiRequest(
    { method: 'GET', path: '/api/public/branches', headers: {}, body: undefined },
    deps
  );
  assert.equal(pubRes.status, 200);
  const branches = pubRes.body.branches as Array<{ id: string; name: string; status: string }>;
  assert.ok(branches.length >= 2);

  // 2. Login with seeded admin
  const loginRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'x-requested-with': 'DCF-App' },
      body: { username: 'admin', password: 'admin123', branchId: 'ALL' },
    },
    deps
  );
  assert.equal(loginRes.status, 200);
  const cookiePair = loginRes.headers['Set-Cookie'].split(';')[0];

  // 3. Session check
  const sessRes = await handleApiRequest(
    { method: 'GET', path: '/api/auth/session', headers: { cookie: cookiePair }, body: undefined },
    deps
  );
  assert.equal(sessRes.status, 200);
  assert.equal(sessRes.body.authenticated, true);

  // 4. Query members & transactions
  const memRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/db',
      headers: { 'x-requested-with': 'DCF-App', cookie: cookiePair },
      body: { sql: 'SELECT * FROM members ORDER BY regDate DESC', args: [] },
    },
    deps
  );
  assert.equal(memRes.status, 200);
  assert.ok((memRes.body.rows as unknown[]).length >= 3);

  // 5. Insert a new branch and verify it appears
  const insertBranchRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/db',
      headers: { 'x-requested-with': 'DCF-App', cookie: cookiePair },
      body: {
        sql: 'INSERT INTO branches (id, name, status, fyStartMonth, interestRates, feeSettings, expenseSettings) VALUES (?,?,?,?,?,?,?)',
        args: ['B99', 'Galle', 'Active', 1, '{}', '{}', '{}'],
      },
    },
    deps
  );
  assert.equal(insertBranchRes.status, 200);

  const checkBranchesRes = await handleApiRequest(
    { method: 'GET', path: '/api/public/branches', headers: {}, body: undefined },
    deps
  );
  const updatedBranches = checkBranchesRes.body.branches as Array<{ id: string }>;
  assert.ok(updatedBranches.some((b) => b.id === 'B99'));
});
