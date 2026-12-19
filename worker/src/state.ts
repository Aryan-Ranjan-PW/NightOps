import type { ChaosScenario, TenantRegistration, TenantState } from './types';

const DEFAULT_STATE: TenantState = {
  status: 'ok',
  services: {
    'payment-worker': { state: 'running', version: '1.2.4' },
    'checkout-api': { state: 'running', version: '2.0.1' },
  },
};

function regKey(cloudId: string) {
  return `reg:${cloudId}`;
}

function stateKey(cloudId: string) {
  return `state:${cloudId}`;
}

export async function getRegistration(
  kv: KVNamespace,
  cloudId: string,
): Promise<TenantRegistration | null> {
  const raw = await kv.get(regKey(cloudId));
  return raw ? (JSON.parse(raw) as TenantRegistration) : null;
}

export async function putRegistration(
  kv: KVNamespace,
  reg: TenantRegistration,
  previousSecret?: string,
): Promise<{ ok: boolean; error?: string }> {
  const existing = await getRegistration(kv, reg.cloudId);
  if (existing) {
    if (!previousSecret || previousSecret !== existing.secret) {
      return { ok: false, error: 'cloudId already registered; provide previousSecret' };
    }
  }

  if (!isAllowedWebTriggerUrl(reg.webTriggerUrl)) {
    return { ok: false, error: 'webTriggerUrl not allowed' };
  }

  await kv.put(regKey(reg.cloudId), JSON.stringify(reg));
  const hasState = await kv.get(stateKey(reg.cloudId));
  if (!hasState) {
    await kv.put(stateKey(reg.cloudId), JSON.stringify(DEFAULT_STATE));
  }
  return { ok: true };
}

export function isAllowedWebTriggerUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.endsWith('.webtrigger.atlassian.app');
  } catch {
    return false;
  }
}

export async function getTenantState(kv: KVNamespace, cloudId: string): Promise<TenantState> {
  const raw = await kv.get(stateKey(cloudId));
  return raw ? (JSON.parse(raw) as TenantState) : { ...DEFAULT_STATE };
}

export async function setTenantState(kv: KVNamespace, cloudId: string, state: TenantState): Promise<void> {
  await kv.put(stateKey(cloudId), JSON.stringify(state));
}

export async function applyChaos(kv: KVNamespace, cloudId: string, scenario: ChaosScenario): Promise<TenantState> {
  const state = await getTenantState(kv, cloudId);
  if (scenario === 'worker-down') {
    state.services['payment-worker'] = { state: 'crashed', version: '1.2.4' };
    state.status = 'degraded';
  } else if (scenario === 'bad-deploy') {
    state.services['checkout-api'] = { state: 'running', version: '9.9.9-bad' };
    state.status = 'degraded';
  } else {
    state.status = 'degraded';
  }
  await setTenantState(kv, cloudId, state);
  return state;
}

export async function remediateRestart(kv: KVNamespace, cloudId: string, service: string): Promise<TenantState> {
  const state = await getTenantState(kv, cloudId);
  if (state.services[service]) {
    state.services[service].state = 'running';
  }
  state.status = Object.values(state.services).every((s) => s.state === 'running') ? 'ok' : 'degraded';
  await setTenantState(kv, cloudId, state);
  return state;
}

export async function remediateRollback(kv: KVNamespace, cloudId: string, service: string): Promise<TenantState> {
  const state = await getTenantState(kv, cloudId);
  if (state.services[service]) {
    state.services[service].version = '2.0.0';
    state.services[service].state = 'running';
  }
  state.status = 'ok';
  await setTenantState(kv, cloudId, state);
  return state;
}