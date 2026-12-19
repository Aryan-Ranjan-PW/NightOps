import type { AlertPayload, ChaosScenario, InvestigationResult } from '../types';

const SCENARIO_META: Record<
  ChaosScenario,
  { service: string; alertname: string; severity: AlertPayload['severity']; level: InvestigationResult['proposedLevel'] }
> = {
  'worker-down': {
    service: 'payment-worker',
    alertname: 'WorkerCrashed',
    severity: 'critical',
    level: 'L1',
  },
  'bad-deploy': {
    service: 'checkout-api',
    alertname: 'BadDeployDetected',
    severity: 'critical',
    level: 'L2',
  },
  unknown: {
    service: 'unknown-service',
    alertname: 'UnclassifiedFailure',
    severity: 'warning',
    level: 'L4',
  },
};

export function alertFromScenario(scenario: ChaosScenario): AlertPayload {
  const m = SCENARIO_META[scenario];
  return {
    alertname: m.alertname,
    severity: m.severity,
    service: m.service,
    status: 'firing',
    summary: `Simulated ${scenario} for ${m.service}`,
    description: `NightOps demo scenario: ${scenario}`,
    fingerprint: `demo:${scenario}`,
    scenario,
  };
}

export function scenarioForService(service: string): ChaosScenario | undefined {
  if (service === 'payment-worker') return 'worker-down';
  if (service === 'checkout-api') return 'bad-deploy';
  if (service === 'unknown-service') return 'unknown';
  return undefined;
}