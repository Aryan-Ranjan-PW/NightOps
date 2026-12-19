import type { ChaosScenario } from './types';
import { verifySignature } from './crypto';
import {
  applyChaos,
  getRegistration,
  getTenantState,
  putRegistration,
  remediateRestart,
  remediateRollback,
} from './state';
import { forwardAlert } from './alerts';

export interface Env {
  TENANTS: KVNamespace;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function cloudIdFromUrl(url: URL): string | null {
  return url.searchParams.get('cloudId');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';

    if (path === '/health' && request.method === 'GET') {
      const cloudId = cloudIdFromUrl(url);
      if (!cloudId) return json({ error: 'cloudId required' }, 400);
      const state = await getTenantState(env.TENANTS, cloudId);
      return json({ status: state.status === 'ok' ? 'ok' : 'degraded', services: state.services });
    }

    if (path === '/register' && request.method === 'POST') {
      const body = await request.text();
      let payload: {
        cloudId?: string;
        webTriggerUrl?: string;
        secret?: string;
        previousSecret?: string;
      };
      try {
        payload = JSON.parse(body);
      } catch {
        return json({ error: 'invalid json' }, 400);
      }
      if (!payload.cloudId || !payload.webTriggerUrl || !payload.secret) {
        return json({ error: 'cloudId, webTriggerUrl, secret required' }, 400);
      }
      const result = await putRegistration(
        env.TENANTS,
        {
          cloudId: payload.cloudId,
          webTriggerUrl: payload.webTriggerUrl,
          secret: payload.secret,
        },
        payload.previousSecret,
      );
      if (!result.ok) return json({ error: result.error }, 403);
      return json({ ok: true });
    }

    if (path.startsWith('/chaos/') && request.method === 'POST') {
      const scenario = path.slice('/chaos/'.length) as ChaosScenario;
      const cloudId = cloudIdFromUrl(url);
      if (!cloudId) return json({ error: 'cloudId required' }, 400);
      if (!['worker-down', 'bad-deploy', 'unknown'].includes(scenario)) {
        return json({ error: 'unknown scenario' }, 400);
      }
      await applyChaos(env.TENANTS, cloudId, scenario);
      const reg = await getRegistration(env.TENANTS, cloudId);
      if (!reg) return json({ error: 'not registered' }, 400);
      const fwd = await forwardAlert(reg, scenario);
      const text = await fwd.text();
      return json(
        { ok: fwd.ok, forgeStatus: fwd.status, forgeBody: text },
        fwd.ok ? 200 : 502,
      );
    }

    if (path === '/remediate/restart' && request.method === 'POST') {
      return handleRemediate(request, env, 'restart');
    }

    if (path === '/remediate/rollback' && request.method === 'POST') {
      return handleRemediate(request, env, 'rollback');
    }

    return json({ error: 'not found' }, 404);
  },
};

async function handleRemediate(
  request: Request,
  env: Env,
  kind: 'restart' | 'rollback',
): Promise<Response> {
  const body = await request.text();
  const sig = request.headers.get('X-NightOps-Signature');
  let payload: { cloudId?: string; service?: string };
  try {
    payload = JSON.parse(body);
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  if (!payload.cloudId || !payload.service) {
    return json({ error: 'cloudId and service required' }, 400);
  }
  const reg = await getRegistration(env.TENANTS, payload.cloudId);
  if (!reg) return json({ error: 'not registered' }, 400);
  if (!(await verifySignature(reg.secret, body, sig))) {
    return json({ error: 'invalid signature' }, 401);
  }
  const state =
    kind === 'restart'
      ? await remediateRestart(env.TENANTS, payload.cloudId, payload.service)
      : await remediateRollback(env.TENANTS, payload.cloudId, payload.service);
  return json({ ok: true, status: state.status, services: state.services });
}