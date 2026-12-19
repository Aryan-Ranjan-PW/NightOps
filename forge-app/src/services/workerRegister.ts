import api from '@forge/api';
import { webTrigger } from '@forge/api';
import { kvs } from '@forge/kvs';
import { randomSecret } from '../utils/crypto';
import { KVS_SECRET_ALERT_HMAC } from '../storage/keys';
import { getConfig, setConfig } from '../storage/store';

const WEBTRIGGER_MODULE_KEY = 'nightops-alert-ingest';
const ALLOWED_HOST_SUFFIX = '.webtrigger.atlassian.app';

export function isAllowedWebTriggerUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname.endsWith(ALLOWED_HOST_SUFFIX) && u.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function connectWorker(workerBaseUrl: string, cloudId: string): Promise<{
  ok: boolean;
  workerConnected: boolean;
  error?: string;
}> {
  const base = workerBaseUrl.replace(/\/$/, '');
  let secret = (await kvs.getSecret(KVS_SECRET_ALERT_HMAC).catch(() => undefined)) as
    | string
    | undefined;
  if (!secret) {
    secret = randomSecret();
    await kvs.setSecret(KVS_SECRET_ALERT_HMAC, secret);
  }

  const webTriggerUrl = await webTrigger.getUrl(WEBTRIGGER_MODULE_KEY);
  if (!isAllowedWebTriggerUrl(webTriggerUrl)) {
    return { ok: false, workerConnected: false, error: 'webTrigger URL failed allowlist check' };
  }

  const registerBody = JSON.stringify({ cloudId, webTriggerUrl, secret });
  const res = await api.fetch(`${base}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: registerBody,
  });

  if (!res.ok) {
    const text = await res.text();
    return { ok: false, workerConnected: false, error: `Worker register failed: ${text}` };
  }

  await setConfig({
    workerBaseUrl: base,
    workerConnected: true,
    cloudId,
  });

  return { ok: true, workerConnected: true };
}

export async function triggerWorkerChaos(
  scenario: string,
  cloudId: string,
  workerBaseUrl: string,
) {
  return api.fetch(
    `${workerBaseUrl.replace(/\/$/, '')}/chaos/${encodeURIComponent(scenario)}?cloudId=${encodeURIComponent(cloudId)}`,
    { method: 'POST' },
  );
}