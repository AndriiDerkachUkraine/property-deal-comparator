import { ipAddress } from '@vercel/functions';
import { parseListing } from '@/application/use-cases/parse-listing';
import { getParseDeps } from '@/infrastructure/composition';

export const maxDuration = 20;

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { text?: unknown; simulate?: unknown } | null;
  const text = typeof body?.text === 'string' ? body.text : '';
  const simulate = body?.simulate === 'llm_down' || body?.simulate === 'timeout' ? body.simulate : null;
  const ip = ipAddress(req) ?? 'local';
  const requestId = crypto.randomUUID();
  const outcome = await parseListing({ text, ip, simulate }, getParseDeps(requestId));
  const headers = { 'x-request-id': requestId };
  return outcome.ok ? Response.json(outcome.body, { headers }) : Response.json({ error: outcome.code }, { status: outcome.status, headers });
}
