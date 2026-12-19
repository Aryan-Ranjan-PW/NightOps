import { kvs } from '@forge/kvs';
import type { AlertPayload } from './types';
import { acceptAlert } from './orchestrator/ingest';
import { verifyHmacSha256 } from './utils/crypto';
import { KVS_SECRET_ALERT_HMAC } from './storage/keys';

function parseAlert(body: unknown): AlertPayload | null {
  if (!body || typeof body !== 'object') return null;
  const o = body as Record<string, unknown>;
  const service = o.service;
  const alertname = o.alertname;
  if (typeof service !== 'string' || typeof alertname !== 'string') return null;
  return {
    alertname,
    service,
    severity: (o.severity as AlertPayload['severity']) ?? 'warning',
    status: (o.status as AlertPayload['status']) ?? 'firing',
    summary: typeof o.summary === 'string' ? o.summary : alertname,
    description: typeof o.description === 'string' ? o.description : undefined,
    fingerprint: typeof o.fingerprint === 'string' ? o.fingerprint : undefined,
    scenario: o.scenario as AlertPayload['scenario'],
  };
}

export async function handler(request: { body?: string; headers?: Record<string, string[]> }): Promise<{
  statusCode: number;
  body: string;
  headers?: Record<string, string[]>;
}> {
  const raw = request.body ?? '';
  let secret: string | undefined;
  try {
    secret = await kvs.getSecret(KVS_SECRET_ALERT_HMAC);
  } catch {
    secret = undefined;
  }

  const signature = request.headers?.['x-nightops-signature']?.[0];
  if (secret && !verifyHmacSha256(secret, raw, signature)) {
    return {
      statusCode: 401,
      body: JSON.stringify({ error: 'invalid signature' }),
      headers: { 'Content-Type': ['application/json'] },
    };
  }

  let json: unknown;
  try {
    json = JSON.parse(raw || '{}');
  } catch {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'invalid json' }),
      headers: { 'Content-Type': ['application/json'] },
    };
  }

  const alert = parseAlert(json);
  if (!alert) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'invalid alert payload' }),
      headers: { 'Content-Type': ['application/json'] },
    };
  }

  if (alert.status === 'resolved') {
    return {
      statusCode: 200,
      body: JSON.stringify({ status: 'ignored', reason: 'resolved' }),
      headers: { 'Content-Type': ['application/json'] },
    };
  }

  const { incidentId } = await acceptAlert(alert);

  return {
    statusCode: 202,
    body: JSON.stringify({ status: 'accepted', incidentId }),
    headers: { 'Content-Type': ['application/json'] },
  };
}