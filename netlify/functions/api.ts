import { handleApiRequest } from '../../src/server/dbHandler';

interface NetlifyEvent {
  httpMethod: string;
  path: string;
  headers: Record<string, string | undefined>;
  body: string | null;
}

export const handler = async (event: NetlifyEvent) => {
  let parsedBody: unknown = undefined;
  if (event.body) {
    try {
      parsedBody = JSON.parse(event.body);
    } catch {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Invalid JSON request body' }),
      };
    }
  }

  const res = await handleApiRequest({
    method: event.httpMethod,
    path: event.path,
    headers: event.headers || {},
    body: parsedBody,
  });

  return {
    statusCode: res.status,
    headers: res.headers,
    body: JSON.stringify(res.body),
  };
};
