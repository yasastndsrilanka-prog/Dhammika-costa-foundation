import './dcf-theme.css';

export interface DbExecuteInput {
  sql: string;
  args?: unknown[];
}

export interface DbExecuteResult {
  rows: Record<string, unknown>[];
}

const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'DCF-App',
};

export async function fetchPublicBranches(): Promise<{
  branches: Array<{ id: string; name: string; status: string }>;
}> {
  const res = await fetch('/api/public/branches', {
    method: 'GET',
    credentials: 'include',
    headers: { 'X-Requested-With': 'DCF-App' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Failed to load branches (${res.status})`);
  }
  return data;
}

export async function verifySession(): Promise<{
  authenticated: boolean;
  user?: Record<string, unknown>;
}> {
  const res = await fetch('/api/auth/session', {
    method: 'GET',
    credentials: 'include',
    headers: { 'X-Requested-With': 'DCF-App' },
  });
  if (!res.ok) {
    return { authenticated: false };
  }
  return res.json();
}

export async function loginWithCredentials(
  username: string,
  password: string,
  branchId: string
): Promise<{ user: Record<string, unknown> }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ username, password, branchId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Invalid credentials or branch access.');
  }
  return data;
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: DEFAULT_HEADERS,
    });
  } catch {
    // Ignore network error during logout cleanup
  }
  localStorage.removeItem('dcf_session');
  window.location.href = 'index.html';
}

export function createDbClient() {
  return {
    async execute(input: string | DbExecuteInput): Promise<DbExecuteResult> {
      const payload =
        typeof input === 'string'
          ? { sql: input, args: [] }
          : { sql: input.sql, args: input.args ?? [] };

      const res = await fetch('/api/db', {
        method: 'POST',
        credentials: 'include',
        headers: DEFAULT_HEADERS,
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        localStorage.removeItem('dcf_session');
        window.location.href = 'index.html';
        throw new Error('Session expired');
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Database error (${res.status})`);
      }
      return { rows: Array.isArray(data.rows) ? data.rows : [] };
    },
  };
}
