import type { ChaosScenario } from './types';
import { hmacSha256Hex } from './crypto';
import type { TenantRegistration } from './types';

export function scenarioToAlert(scenario: ChaosScenario) {
  if (scenario === 'worker-down') {
    return {
      alertname: 'WorkerCrashed',
      service: 'payment-worker',
      severity: 'critical',
      status: 'firing',
      summary: 'Payment worker crashed',
      scenario,
      fingerprint: `demo:worker-down`,
    };
  }
  if (scenario === 'bad-deploy') {
    return {
      alertname: 'BadDeployDetected',
      service: 'checkout-api',
      severity: 'critical',
      status: 'firing',
      summary: 'Bad deploy on checkout-api',
      scenario,
      fingerprint: `demo:bad-deploy`,
    };
  }
  return {
    alertname: 'UnclassifiedFailure',
    service: 'unknown-service',
    severity: 'warning',
    status: 'firing',
    summary: 'Unknown failure',
    scenario: 'unknown',
    fingerprint: `demo:unknown`,
  };
}

export async function forwardAlert(reg: TenantRegistration, scenario: ChaosScenario): Promise<Response> {
  const payload = scenarioToAlert(scenario);
  const body = JSON.stringify(payload);
  const sig = await hmacSha256Hex(reg.secret, body);
  return fetch(reg.webTriggerUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-NightOps-Signature': sig,
    },
    body,
  });
}