import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authorizeSql,
  getSigningSecret,
  handleApiRequest,
  hashPassword,
  normalizeSql,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type DbExecutor,
  type SessionPayload,
} from './dbHandler';

test('hashPassword and verifyPassword support both scrypt and legacy Turso plaintext passwords', () => {
  const hashed = hashPassword('S3cur3Pass!');
  assert.ok(hashed.startsWith('scrypt$'));
  assert.equal(verifyPassword('S3cur3Pass!', hashed), true);
  assert.equal(verifyPassword('wrong', hashed), false);

  // Legacy plaintext compatibility for existing Turso DB records
  assert.equal(verifyPassword('legacy123', 'legacy123'), true);
  assert.equal(verifyPassword('legacy124', 'legacy123'), false);
});

test('signSessionToken and verifySessionToken detect tampering and expiry', () => {
  const secret = getSigningSecret({ TURSO_AUTH_TOKEN: 'test-token-123' });
  const payload: SessionPayload = {
    id: 'U1',
    username: 'admin',
    branchId: 'ALL',
    currentSessionBranchId: 'ALL',
    branchName: 'Main Branch',
    role: 'Admin',
    access: ['dashboard', 'database', 'admin'],
    exp: Date.now() + 60_000,
  };

  const token = signSessionToken(payload, secret);
  const verified = verifySessionToken(token, secret);
  assert.ok(verified);
  assert.equal(verified.username, 'admin');

  // Tampered signature must fail
  assert.equal(verifySessionToken(`${token}x`, secret), null);

  // Expired token must fail
  const expiredToken = signSessionToken({ ...payload, exp: Date.now() - 1000 }, secret);
  assert.equal(verifySessionToken(expiredToken, secret), null);
});

test('authorizeSql allows valid DCF queries and blocks arbitrary or unauthorized SQL', () => {
  const adminSession: SessionPayload = {
    id: 'U1',
    username: 'admin',
    branchId: 'ALL',
    currentSessionBranchId: 'ALL',
    branchName: 'Main Branch',
    role: 'Admin',
    access: ['dashboard', 'incomes', 'payments', 'registration', 'database', 'history', 'reports', 'admin'],
    exp: Date.now() + 60_000,
  };
  const staffSession: SessionPayload = {
    ...adminSession,
    id: 'U2',
    username: 'clerk',
    role: 'User',
    access: ['dashboard', 'incomes'],
  };

  assert.equal(authorizeSql('SELECT * FROM branches', staffSession).allowed, true);
  assert.equal(authorizeSql('SELECT * FROM users', adminSession).allowed, true);
  assert.equal(authorizeSql('SELECT * FROM users', staffSession).allowed, false);
  assert.equal(authorizeSql('DELETE FROM groups WHERE id = ?', staffSession).allowed, false);
  assert.equal(authorizeSql('DELETE FROM groups WHERE id = ?', adminSession).allowed, true);
  assert.equal(authorizeSql('DROP TABLE members', adminSession).allowed, false);
  assert.equal(authorizeSql('SELECT * FROM members; DROP TABLE users', adminSession).allowed, false);

  // Whitespace normalization matches formatting variations
  assert.equal(
    normalizeSql('UPDATE branches SET name=?, fyStartMonth=? WHERE id=?'),
    normalizeSql('UPDATE branches SET name = ?, fyStartMonth = ? WHERE id = ?')
  );
  assert.equal(
    authorizeSql('UPDATE branches SET name=?, fyStartMonth=? WHERE id=?', adminSession).allowed,
    true
  );
});

test('handleApiRequest login, session, user password hashing, and Netlify path routing work end-to-end', async () => {
  const executedCalls: Array<{ sql: string; args?: unknown[] }> = [];
  const mockDb: DbExecutor = {
    async execute(stmt) {
      const sql = typeof stmt === 'string' ? stmt : stmt.sql;
      const args = typeof stmt === 'string' ? undefined : stmt.args;
      executedCalls.push({ sql, args });

      if (sql.startsWith('SELECT id, name, status FROM branches')) {
        return { rows: [{ id: 'B1', name: 'Colombo', status: 'Active' }] };
      }
      if (sql.includes('FROM users WHERE username = ?')) {
        return {
          rows: [
            {
              id: 'U1',
              username: 'admin',
              password: hashPassword('admin123'),
              branchId: 'ALL',
              role: 'Admin',
              access: JSON.stringify(['dashboard', 'admin', 'database']),
            },
          ],
        };
      }
      if (sql.includes('FROM users WHERE id = ?')) {
        return { rows: [{ id: 'U1', username: 'admin', branchId: 'ALL', role: 'Admin', access: '["dashboard","admin"]' }] };
      }
      if (sql === 'SELECT id, username, branchId, role, access FROM users') {
        return { rows: [{ id: 'U1', username: 'admin', branchId: 'ALL', role: 'Admin', access: '["dashboard","admin"]' }] };
      }
      return { rows: [] };
    },
  };

  const env = { TURSO_DATABASE_URL: 'libsql://example.turso.io', TURSO_AUTH_TOKEN: 'secret-token' };

  // 1. Public branches via Netlify Functions path prefix
  const pubRes = await handleApiRequest(
    { method: 'GET', path: '/.netlify/functions/api/public/branches', headers: {}, body: undefined },
    { getDbClient: () => mockDb, getEnv: () => env }
  );
  assert.equal(pubRes.status, 200);
  assert.deepEqual(pubRes.body.branches, [{ id: 'B1', name: 'Colombo', status: 'Active' }]);

  // 2. Login issues signed HttpOnly cookie without returning password
  const loginRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'x-requested-with': 'DCF-App' },
      body: { username: 'admin', password: 'admin123', branchId: 'ALL' },
    },
    { getDbClient: () => mockDb, getEnv: () => env }
  );
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.headers['Set-Cookie'].includes('HttpOnly'));
  assert.ok(loginRes.headers['Set-Cookie'].includes('SameSite=None'));
  assert.equal((loginRes.body.user as Record<string, unknown>).password, undefined);

  const cookiePair = loginRes.headers['Set-Cookie'].split(';')[0];

  // 3. Unauthenticated /api/db fails with 401
  const unauthRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/db',
      headers: { 'x-requested-with': 'DCF-App' },
      body: { sql: 'SELECT * FROM branches', args: [] },
    },
    { getDbClient: () => mockDb, getEnv: () => env }
  );
  assert.equal(unauthRes.status, 401);

  // 4. Authenticated INSERT INTO users hashes the password before executing SQL
  const insertUserRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/db',
      headers: { 'x-requested-with': 'DCF-App', cookie: cookiePair },
      body: {
        sql: 'INSERT INTO users (id, username, password, branchId, role, access) VALUES (?,?,?,?,?,?)',
        args: ['U99', 'staff1', 'PlainPass99', 'B1', 'User', '["dashboard"]'],
      },
    },
    { getDbClient: () => mockDb, getEnv: () => env }
  );
  assert.equal(insertUserRes.status, 200);
  const lastInsert = executedCalls[executedCalls.length - 1];
  assert.ok(String(lastInsert.args?.[2]).startsWith('scrypt$'));
  assert.equal(verifyPassword('PlainPass99', String(lastInsert.args?.[2])), true);

  // 5. Updating user with blank password keeps existing password untouched
  const updateNoPassRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/db',
      headers: { 'x-requested-with': 'DCF-App', cookie: cookiePair },
      body: {
        sql: 'UPDATE users SET username=?, branchId=?, password=?, role=?, access=? WHERE id=?',
        args: ['staff1', 'B1', '', 'User', '["dashboard"]', 'U99'],
      },
    },
    { getDbClient: () => mockDb, getEnv: () => env }
  );
  assert.equal(updateNoPassRes.status, 200);
  const lastUpdate = executedCalls[executedCalls.length - 1];
  assert.equal(lastUpdate.sql, 'UPDATE users SET username = ?, branchId = ?, role = ?, access = ? WHERE id = ?');
  assert.equal(lastUpdate.args?.length, 5);

  // 6. Missing env vars returns 503 with clear Netlify setup error
  const missingEnvRes = await handleApiRequest(
    { method: 'GET', path: '/api/public/branches', headers: {}, body: undefined },
    { getEnv: () => ({}) }
  );
  assert.equal(missingEnvRes.status, 503);
  assert.match(String(missingEnvRes.body.error), /TURSO_DATABASE_URL/);
});

test('every static client.execute SQL statement across all DCF HTML pages is authorized by dbHandler', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = process.cwd();
  const adminSession: SessionPayload = {
    id: 'U1',
    username: 'admin',
    branchId: 'ALL',
    currentSessionBranchId: 'ALL',
    branchName: 'Main Branch',
    role: 'Admin',
    access: ['dashboard', 'incomes', 'payments', 'registration', 'database', 'history', 'reports', 'admin'],
    exp: Date.now() + 60_000,
  };

  // Explicit check for the reports.html members query
  assert.equal(
    authorizeSql('SELECT mNo, name, branchId, groupId, status FROM members', adminSession).allowed,
    true
  );

  const htmlFiles = fs.readdirSync(rootDir).filter((f) => f.endsWith('.html'));
  const directStringRegex = /client\.execute\(\s*(["'])([\s\S]*?)\1\s*\)/g;
  const objectSqlRegex = /client\.execute\(\s*\{\s*sql\s*:\s*(["'])([\s\S]*?)\1/g;

  let checkedCount = 0;
  for (const file of htmlFiles) {
    const content = fs.readFileSync(path.join(rootDir, file), 'utf8');
    for (const regex of [directStringRegex, objectSqlRegex]) {
      let match: RegExpExecArray | null;
      while ((match = regex.exec(content)) !== null) {
        const sql = match[2];
        const check = authorizeSql(sql, adminSession);
        assert.equal(
          check.allowed,
          true,
          `Query in ${file} is rejected by authorizeSql: ${sql} (${check.reason})`
        );
        checkedCount++;
      }
    }
  }
  assert.ok(checkedCount >= 25, `Expected at least 25 static HTML SQL queries checked, got ${checkedCount}`);
});

test('handleApiRequest and mockDb reject duplicate member numbers case-insensitively on INSERT and UPDATE', async () => {
  const existingMembers = [
    { mNo: 'DCF001', name: 'Existing Member' },
    { mNo: 'DCF002', name: 'Second Member' },
  ];
  const mockDb: DbExecutor = {
    async execute(stmt) {
      const sql = typeof stmt === 'string' ? stmt : stmt.sql;
      if (sql === 'SELECT mNo FROM members') {
        return { rows: existingMembers };
      }
      if (sql.includes('FROM users WHERE id = ?')) {
        return { rows: [{ id: 'U1', username: 'admin', branchId: 'ALL', role: 'Admin', access: '["registration","database"]' }] };
      }
      return { rows: [] };
    },
  };

  const env = { TURSO_DATABASE_URL: 'libsql://example.turso.io', TURSO_AUTH_TOKEN: 'secret-token' };
  const token = signSessionToken(
    {
      id: 'U1',
      username: 'admin',
      branchId: 'ALL',
      currentSessionBranchId: 'ALL',
      branchName: 'Main',
      role: 'Admin',
      access: ['registration', 'database'],
      exp: Date.now() + 60_000,
    },
    getSigningSecret(env)
  );
  const cookieHeader = `dcf_auth=${token}`;

  const insertSql =
    'INSERT INTO members (mNo, branchId, groupId, name, chiefName, chiefRel, chiefPhone, phone, dob, nic, address, nomiName, nomiNic, nomiPhone, nomiRel, status, regDate, memberType, beneficiaries, docsCollected) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
  const makeInsertArgs = (mNoVal: string, nameVal: string) => [
    mNoVal, 'B1', 'G1', nameVal, '', '', '', '', '', '', '', '', '', '', '', 'Active', '2026-01-01', 'Regular', '[]', '{}'
  ];

  const updateSql =
    'UPDATE members SET mNo = ?, branchId = ?, groupId = ?, name = ?, nic = ?, phone = ?, dob = ?, address = ?, chiefName = ?, chiefRel = ?, chiefPhone = ?, nomiName = ?, nomiNic = ?, nomiPhone = ?, nomiRel = ?, memberType = ?, beneficiaries = ?, docsCollected = ?, personalSettings = ?, regDate = ? WHERE mNo = ?';
  const makeUpdateArgs = (newMno: string, nameVal: string, origMno: string) => [
    newMno, 'B1', 'G1', nameVal, '', '', '', '', '', '', '', '', '', '', '', 'Regular', '[]', '{}', '{}', '2026-01-01', origMno
  ];

  const dupInsertRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/db',
      headers: { 'x-requested-with': 'DCF-App', cookie: cookieHeader },
      body: {
        sql: insertSql,
        args: makeInsertArgs(' dcf001 ', 'Duplicate Name'),
      },
    },
    { getDbClient: () => mockDb, getEnv: () => env }
  );
  assert.equal(dupInsertRes.status, 409);
  assert.match(String(dupInsertRes.body.error), /already exists/i);

  const dupUpdateRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/db',
      headers: { 'x-requested-with': 'DCF-App', cookie: cookieHeader },
      body: {
        sql: updateSql,
        args: makeUpdateArgs('dcf001', 'Rename Conflict', 'DCF002'),
      },
    },
    { getDbClient: () => mockDb, getEnv: () => env }
  );
  assert.equal(dupUpdateRes.status, 409);
  assert.match(String(dupUpdateRes.body.error), /already exists/i);

  // Allowed when updating self with same normalized mNo
  const selfUpdateRes = await handleApiRequest(
    {
      method: 'POST',
      path: '/api/db',
      headers: { 'x-requested-with': 'DCF-App', cookie: cookieHeader },
      body: {
        sql: updateSql,
        args: makeUpdateArgs('dcf002', 'Second Member Renamed', 'DCF002'),
      },
    },
    { getDbClient: () => mockDb, getEnv: () => env }
  );
  assert.equal(selfUpdateRes.status, 200);

  // Verify mockDb also enforces duplicate member check
  const { createMockDb } = await import('./mockDb');
  const localMockDb = createMockDb();
  await assert.rejects(
    () => localMockDb.execute({ sql: insertSql, args: makeInsertArgs('dcf001', 'Dup') }),
    /already exists/i
  );
});


