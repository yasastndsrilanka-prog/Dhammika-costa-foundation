import crypto from 'node:crypto';
import { createClient, type Client, type InValue } from '@libsql/client/web';

export interface SessionPayload {
  id: string;
  username: string;
  branchId: string;
  currentSessionBranchId: string;
  branchName: string;
  role: string;
  access: string[];
  exp: number;
}

export interface ApiRequest {
  method: string;
  path: string;
  headers: Record<string, string | undefined>;
  body: unknown;
}

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export interface DbExecutor {
  execute: (
    stmt: string | { sql: string; args?: InValue[] }
  ) => Promise<{ rows: Record<string, unknown>[] }>;
}

export interface HandlerDeps {
  getDbClient?: () => DbExecutor;
  getEnv?: () => Record<string, string | undefined>;
}

const COOKIE_NAME = 'dcf_auth';
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
let ephemeralFallbackSecret: Buffer | null = null;

function getHeader(
  headers: Record<string, string | undefined>,
  name: string
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

export function getSigningSecret(env: Record<string, string | undefined> = process.env): Buffer {
  if (env.SESSION_SECRET && env.SESSION_SECRET.trim().length > 0) {
    return crypto.createHash('sha256').update(env.SESSION_SECRET.trim()).digest();
  }
  // Derive a deterministic signing key from TURSO_AUTH_TOKEN so stateless Netlify
  // serverless invocations share the same signing key without extra env vars.
  if (env.TURSO_AUTH_TOKEN && env.TURSO_AUTH_TOKEN.trim().length > 0) {
    return crypto
      .createHmac('sha256', env.TURSO_AUTH_TOKEN.trim())
      .update('dcf-session-signing-key-v1')
      .digest();
  }
  if (!ephemeralFallbackSecret) {
    ephemeralFallbackSecret = crypto.randomBytes(32);
  }
  return ephemeralFallbackSecret;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  if (typeof plain !== 'string' || typeof stored !== 'string' || stored.length === 0) {
    return false;
  }
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hashHex] = parts;
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  // Legacy plaintext password compatibility for existing Turso user rows
  const a = Buffer.from(plain, 'utf8');
  const b = Buffer.from(stored, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signSessionToken(payload: SessionPayload, secret: Buffer): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string, secret: Buffer): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.id || !parsed.username || !Array.isArray(parsed.access)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function buildSessionCookie(token: string, maxAgeSeconds = SESSION_TTL_SECONDS): string {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSeconds}`;
}

export function buildClearCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
}

export function validateCsrf(headers: Record<string, string | undefined>): boolean {
  const xRequestedWith = getHeader(headers, 'x-requested-with');
  if (xRequestedWith === 'DCF-App') {
    return true;
  }
  const origin = getHeader(headers, 'origin');
  const host = getHeader(headers, 'x-forwarded-host') || getHeader(headers, 'host');
  if (!origin || !host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export function normalizeSql(sql: string): string {
  return sql
    .trim()
    .replace(/;+$/, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s*=\s*/g, ' = ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')');
}

interface SqlRule {
  canonicalSql: string;
  requiredAnyAccess?: string[];
  kind?: 'users-select' | 'users-insert' | 'users-update' | 'users-delete';
}

const RAW_SQL_RULES: SqlRule[] = [
  // Schema column migrations (idempotent ALTER TABLE)
  { canonicalSql: "ALTER TABLE branches ADD COLUMN fyStartMonth INTEGER DEFAULT 1" },
  { canonicalSql: "ALTER TABLE branches ADD COLUMN interestRates TEXT DEFAULT '{}'" },
  { canonicalSql: "ALTER TABLE branches ADD COLUMN feeSettings TEXT DEFAULT '{}'" },
  { canonicalSql: "ALTER TABLE branches ADD COLUMN expenseSettings TEXT DEFAULT '{}'" },
  { canonicalSql: "ALTER TABLE members ADD COLUMN beneficiaries TEXT DEFAULT '[]'" },
  { canonicalSql: "ALTER TABLE members ADD COLUMN docsCollected TEXT DEFAULT '[]'" },
  { canonicalSql: "ALTER TABLE members ADD COLUMN personalSettings TEXT DEFAULT '{}'" },

  // Branches
  { canonicalSql: 'SELECT * FROM branches' },
  { canonicalSql: 'SELECT id, name, status FROM branches' },
  { canonicalSql: 'SELECT id, name, status, fyStartMonth, expenseSettings FROM branches' },
  { canonicalSql: 'UPDATE branches SET status = ? WHERE id = ?', requiredAnyAccess: ['database'] },
  {
    canonicalSql:
      'INSERT INTO branches (id, name, status, fyStartMonth, interestRates, feeSettings, expenseSettings) VALUES (?,?,?,?,?,?,?)',
    requiredAnyAccess: ['database'],
  },
  {
    canonicalSql: 'UPDATE branches SET name = ?, fyStartMonth = ? WHERE id = ?',
    requiredAnyAccess: ['database'],
  },
  {
    canonicalSql: 'UPDATE branches SET interestRates = ? WHERE id = ?',
    requiredAnyAccess: ['database'],
  },
  {
    canonicalSql: 'UPDATE branches SET feeSettings = ? WHERE id = ?',
    requiredAnyAccess: ['database'],
  },
  {
    canonicalSql: 'UPDATE branches SET expenseSettings = ? WHERE id = ?',
    requiredAnyAccess: ['database'],
  },

  // Groups
  { canonicalSql: 'SELECT * FROM groups' },
  { canonicalSql: 'SELECT id, name, branchId, status FROM groups' },
  { canonicalSql: 'UPDATE groups SET status = ? WHERE id = ?', requiredAnyAccess: ['database'] },
  { canonicalSql: 'DELETE FROM groups WHERE id = ?', requiredAnyAccess: ['database'] },
  {
    canonicalSql: 'INSERT INTO groups (id, branchId, name, status) VALUES (?,?,?,?)',
    requiredAnyAccess: ['database'],
  },
  {
    canonicalSql: 'UPDATE groups SET name = ?, branchId = ? WHERE id = ?',
    requiredAnyAccess: ['database'],
  },

  // Members
  { canonicalSql: 'SELECT * FROM members' },
  { canonicalSql: 'SELECT * FROM members ORDER BY regDate DESC' },
  { canonicalSql: 'SELECT mNo FROM members' },
  { canonicalSql: 'SELECT mNo, name, branchId, groupId FROM members' },
  { canonicalSql: 'SELECT mNo, name, branchId, groupId, status FROM members' },
  { canonicalSql: 'SELECT mNo, name, branchId FROM members' },
  {
    canonicalSql:
      'INSERT INTO members (mNo, branchId, groupId, name, chiefName, chiefRel, chiefPhone, phone, dob, nic, address, nomiName, nomiNic, nomiPhone, nomiRel, status, regDate, memberType, beneficiaries, docsCollected) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    requiredAnyAccess: ['registration', 'database'],
  },
  { canonicalSql: 'UPDATE members SET status = ? WHERE mNo = ?', requiredAnyAccess: ['database'] },
  {
    canonicalSql: 'UPDATE members SET beneficiaries = ? WHERE mNo = ?',
    requiredAnyAccess: ['payments', 'database'],
  },
  {
    canonicalSql:
      'UPDATE members SET mNo = ?, branchId = ?, groupId = ?, name = ?, nic = ?, phone = ?, dob = ?, address = ?, chiefName = ?, chiefRel = ?, chiefPhone = ?, nomiName = ?, nomiNic = ?, nomiPhone = ?, nomiRel = ?, memberType = ?, beneficiaries = ?, docsCollected = ?, personalSettings = ?, regDate = ? WHERE mNo = ?',
    requiredAnyAccess: ['database'],
  },

  // Transactions
  { canonicalSql: 'SELECT * FROM transactions' },
  { canonicalSql: 'SELECT * FROM transactions ORDER BY date DESC' },
  {
    canonicalSql:
      'INSERT INTO transactions (id, direction, receiptNo, mNo, date, category, amount, details, branchId, months, year, loanId, principal, interest, createdBy, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    requiredAnyAccess: ['incomes', 'payments'],
  },
  {
    canonicalSql: "UPDATE transactions SET status = 'Cancelled' WHERE id = ?",
    requiredAnyAccess: ['history'],
  },
  {
    canonicalSql:
      'UPDATE transactions SET receiptNo = ?, date = ?, amount = ?, details = ? WHERE id = ?',
    requiredAnyAccess: ['history'],
  },
  {
    canonicalSql:
      'UPDATE transactions SET receiptNo = ?, date = ?, amount = ?, principal = ?, interest = ?, details = ? WHERE id = ?',
    requiredAnyAccess: ['history'],
  },

  // Users (Admin only)
  { canonicalSql: 'SELECT * FROM users', requiredAnyAccess: ['admin'], kind: 'users-select' },
  {
    canonicalSql: 'INSERT INTO users (id, username, password, branchId, role, access) VALUES (?,?,?,?,?,?)',
    requiredAnyAccess: ['admin'],
    kind: 'users-insert',
  },
  {
    canonicalSql: 'DELETE FROM users WHERE id = ?',
    requiredAnyAccess: ['admin'],
    kind: 'users-delete',
  },
  {
    canonicalSql:
      'UPDATE users SET username = ?, branchId = ?, password = ?, role = ?, access = ? WHERE id = ?',
    requiredAnyAccess: ['admin'],
    kind: 'users-update',
  },
];

const NORMALIZED_RULE_MAP = new Map<string, SqlRule>(
  RAW_SQL_RULES.map((rule) => [normalizeSql(rule.canonicalSql), rule])
);

export function authorizeSql(
  sql: string,
  session: SessionPayload
): { allowed: boolean; rule?: SqlRule; reason?: string } {
  if (typeof sql !== 'string' || sql.trim().length === 0) {
    return { allowed: false, reason: 'Invalid SQL statement' };
  }
  const normalized = normalizeSql(sql);
  const rule = NORMALIZED_RULE_MAP.get(normalized);
  if (!rule) {
    return { allowed: false, reason: 'Statement is not permitted' };
  }
  if (rule.requiredAnyAccess && rule.requiredAnyAccess.length > 0) {
    const hasAccess = rule.requiredAnyAccess.some((perm) => session.access.includes(perm));
    if (!hasAccess) {
      return { allowed: false, reason: 'Insufficient module permissions' };
    }
  }
  return { allowed: true, rule };
}

let cachedTursoClient: Client | null = null;
let cachedTursoKey = '';

function cleanEnvVal(raw: string | undefined): string {
  return (raw || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function getDefaultDbClient(env: Record<string, string | undefined>): DbExecutor {
  const url = cleanEnvVal(env.TURSO_DATABASE_URL);
  const authToken = cleanEnvVal(env.TURSO_AUTH_TOKEN);
  if (!url || !authToken) {
    throw new Error(
      'Database environment variables missing. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in your Netlify Environment Variables.'
    );
  }
  const key = `${url}::${authToken.slice(0, 8)}`;
  if (!cachedTursoClient || cachedTursoKey !== key) {
    cachedTursoClient = createClient({ url, authToken });
    cachedTursoKey = key;
  }
  return cachedTursoClient as unknown as DbExecutor;
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {}
): ApiResponse {
  return {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body,
  };
}

function normalizeRoutePath(rawPath: string): string {
  const cleaned = rawPath.split('?')[0].replace(/^\/\.netlify\/functions\/api/, '').replace(/^\/api/, '');
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

function sanitizeUserRow(row: Record<string, unknown>): Record<string, unknown> {
  const { password: _omitted, ...safe } = row;
  return { ...safe, password: '' };
}

export async function handleApiRequest(
  req: ApiRequest,
  deps: HandlerDeps = {}
): Promise<ApiResponse> {
  const env = deps.getEnv ? deps.getEnv() : process.env;
  const route = normalizeRoutePath(req.path);
  const method = req.method.toUpperCase();
  const secret = getSigningSecret(env);

  const resolveDb = (): DbExecutor => {
    if (deps.getDbClient) return deps.getDbClient();
    return getDefaultDbClient(env);
  };

  try {
    // 1. Public branches list for the login dropdown (never exposes users/members/txs)
    if (route === '/public/branches' && method === 'GET') {
      const db = resolveDb();
      await db.execute('ALTER TABLE branches ADD COLUMN fyStartMonth INTEGER DEFAULT 1').catch(() => {});
      await db.execute("ALTER TABLE members ADD COLUMN beneficiaries TEXT DEFAULT '[]'").catch(() => {});
      await db.execute("ALTER TABLE members ADD COLUMN docsCollected TEXT DEFAULT '[]'").catch(() => {});

      const res = await db.execute('SELECT id, name, status FROM branches');
      const branches = res.rows.map((b) => ({
        id: b.id,
        name: b.name,
        status: b.status,
      }));
      return jsonResponse(200, { branches });
    }

    // 2. Server-side login verification
    if (route === '/auth/login' && method === 'POST') {
      if (!validateCsrf(req.headers)) {
        return jsonResponse(403, { error: 'Invalid request origin' });
      }
      const payload = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const username = typeof payload.username === 'string' ? payload.username.trim() : '';
      const password = typeof payload.password === 'string' ? payload.password : '';
      const branchId = typeof payload.branchId === 'string' ? payload.branchId.trim() : '';

      if (!username || !password || !branchId) {
        return jsonResponse(400, { error: 'Username, password, and branch are required.' });
      }

      const db = resolveDb();
      const userRes = await db.execute({
        sql: 'SELECT id, username, password, branchId, role, access FROM users WHERE username = ?',
        args: [username],
      });

      const matchedUser = userRes.rows.find(
        (row) =>
          (String(row.branchId) === branchId || String(row.branchId) === 'ALL') &&
          verifyPassword(password, String(row.password ?? ''))
      );

      if (!matchedUser) {
        return jsonResponse(401, { error: 'Invalid credentials or branch access.' });
      }

      let branchName = 'Main Branch';
      if (branchId !== 'ALL') {
        const bRes = await db.execute({
          sql: 'SELECT id, name, status FROM branches WHERE id = ?',
          args: [branchId],
        });
        const branchRow = bRes.rows[0];
        if (!branchRow) {
          return jsonResponse(400, { error: 'Selected branch was not found.' });
        }
        branchName = String(branchRow.name);
      }

      let access: string[] = [];
      try {
        const parsed = JSON.parse(String(matchedUser.access || '[]'));
        if (Array.isArray(parsed)) access = parsed.map(String);
      } catch {
        access = [];
      }
      if (String(matchedUser.role) === 'Admin' && !access.includes('dashboard')) {
        access.push('dashboard');
      }

      const sessionPayload: SessionPayload = {
        id: String(matchedUser.id),
        username: String(matchedUser.username),
        branchId: String(matchedUser.branchId),
        currentSessionBranchId: branchId,
        branchName,
        role: String(matchedUser.role || 'User'),
        access,
        exp: Date.now() + SESSION_TTL_SECONDS * 1000,
      };

      const token = signSessionToken(sessionPayload, secret);
      const { exp: _exp, ...clientSession } = sessionPayload;

      return jsonResponse(
        200,
        { user: clientSession },
        { 'Set-Cookie': buildSessionCookie(token) }
      );
    }

    // 3. Verify existing HttpOnly session cookie
    if (route === '/auth/session' && method === 'GET') {
      const cookies = parseCookies(getHeader(req.headers, 'cookie'));
      const session = verifySessionToken(cookies[COOKIE_NAME], secret);
      if (!session) {
        return jsonResponse(401, { authenticated: false });
      }

      const db = resolveDb();
      const userRes = await db.execute({
        sql: 'SELECT id, username, branchId, role, access FROM users WHERE id = ?',
        args: [session.id],
      });
      if (userRes.rows.length === 0) {
        return jsonResponse(401, { authenticated: false }, { 'Set-Cookie': buildClearCookie() });
      }

      const { exp: _exp, ...clientSession } = session;
      return jsonResponse(200, { authenticated: true, user: clientSession });
    }

    // 4. Logout (clears HttpOnly session cookie)
    if (route === '/auth/logout' && method === 'POST') {
      return jsonResponse(200, { ok: true }, { 'Set-Cookie': buildClearCookie() });
    }

    // 5. Authenticated parameterized database proxy
    if (route === '/db' && method === 'POST') {
      if (!validateCsrf(req.headers)) {
        return jsonResponse(403, { error: 'Invalid request origin' });
      }

      const cookies = parseCookies(getHeader(req.headers, 'cookie'));
      const session = verifySessionToken(cookies[COOKIE_NAME], secret);
      if (!session) {
        return jsonResponse(401, { error: 'Authentication required' });
      }

      const payload = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const sql = typeof payload.sql === 'string' ? payload.sql : '';
      const rawArgs = Array.isArray(payload.args) ? (payload.args as InValue[]) : [];

      const authCheck = authorizeSql(sql, session);
      if (!authCheck.allowed || !authCheck.rule) {
        return jsonResponse(403, { error: authCheck.reason || 'Forbidden query' });
      }

      const db = resolveDb();

      // Special secure handling for user management operations
      if (authCheck.rule.kind === 'users-select') {
        const result = await db.execute('SELECT id, username, branchId, role, access FROM users');
        return jsonResponse(200, { rows: result.rows.map(sanitizeUserRow) });
      }

      if (authCheck.rule.kind === 'users-insert') {
        if (rawArgs.length !== 6) {
          return jsonResponse(400, { error: 'Invalid arguments for user creation' });
        }
        const hashedArgs = [...rawArgs];
        hashedArgs[2] = hashPassword(String(rawArgs[2] ?? ''));
        const result = await db.execute({
          sql: authCheck.rule.canonicalSql,
          args: hashedArgs,
        });
        return jsonResponse(200, { rows: result.rows || [] });
      }

      if (authCheck.rule.kind === 'users-update') {
        if (rawArgs.length !== 6) {
          return jsonResponse(400, { error: 'Invalid arguments for user update' });
        }
        const newPass = typeof rawArgs[2] === 'string' ? rawArgs[2] : '';
        if (newPass.trim().length === 0) {
          const result = await db.execute({
            sql: 'UPDATE users SET username = ?, branchId = ?, role = ?, access = ? WHERE id = ?',
            args: [rawArgs[0], rawArgs[1], rawArgs[3], rawArgs[4], rawArgs[5]],
          });
          return jsonResponse(200, { rows: result.rows || [] });
        }
        const hashedArgs = [...rawArgs];
        hashedArgs[2] = hashPassword(newPass);
        const result = await db.execute({
          sql: authCheck.rule.canonicalSql,
          args: hashedArgs,
        });
        return jsonResponse(200, { rows: result.rows || [] });
      }

      if (authCheck.rule.kind === 'users-delete') {
        if (rawArgs.length !== 1 || String(rawArgs[0]) === session.id) {
          return jsonResponse(400, { error: 'Cannot delete the active user account' });
        }
        const result = await db.execute({
          sql: authCheck.rule.canonicalSql,
          args: rawArgs,
        });
        return jsonResponse(200, { rows: result.rows || [] });
      }

      // Enforce unique case-insensitive Membership Number (mNo) on INSERT and UPDATE
      if (authCheck.rule.canonicalSql.startsWith('INSERT INTO members ')) {
        const newMNo = String(rawArgs[0] ?? '').trim();
        if (!newMNo) {
          return jsonResponse(400, { error: 'Membership Number is required.' });
        }
        const existingRes = await db.execute('SELECT mNo FROM members');
        const duplicate = existingRes.rows.some(
          (row) => String(row.mNo ?? '').trim().toUpperCase() === newMNo.toUpperCase()
        );
        if (duplicate) {
          return jsonResponse(409, {
            error: `Membership Number "${newMNo}" already exists!`,
          });
        }
        rawArgs[0] = newMNo;
      } else if (authCheck.rule.canonicalSql.startsWith('UPDATE members SET mNo = ?')) {
        const newMNo = String(rawArgs[0] ?? '').trim();
        const origMNo = String(rawArgs[20] ?? '').trim();
        if (!newMNo) {
          return jsonResponse(400, { error: 'Membership Number is required.' });
        }
        const existingRes = await db.execute('SELECT mNo FROM members');
        let skippedSelf = false;
        const duplicate = existingRes.rows.some((row) => {
          const rowRaw = String(row.mNo ?? '').trim();
          const rowUpper = rowRaw.toUpperCase();
          if (rowUpper !== newMNo.toUpperCase()) return false;
          if (!skippedSelf && (rowRaw === origMNo || rowUpper === origMNo.toUpperCase())) {
            skippedSelf = true;
            return false;
          }
          return true;
        });
        if (duplicate) {
          return jsonResponse(409, {
            error: `Membership Number "${newMNo}" already exists!`,
          });
        }
        rawArgs[0] = newMNo;
      }

      const result =
        rawArgs.length > 0
          ? await db.execute({ sql: authCheck.rule.canonicalSql, args: rawArgs })
          : await db.execute(authCheck.rule.canonicalSql);

      return jsonResponse(200, { rows: result.rows || [] });
    }

    return jsonResponse(404, { error: 'Not found' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database request failed';
    const isConfigMissing = message.includes('TURSO_DATABASE_URL');
    return jsonResponse(isConfigMissing ? 503 : 500, { error: message });
  }
}
