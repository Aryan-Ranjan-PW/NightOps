import type { AlertPayload, InvestigationResult, NightOpsConfig, PastIncidentRef } from '../types';
import { scenarioForService } from './scenarios';

const RUNBOOK_TITLES: Record<string, string> = {
  'payment-worker': 'Runbook: payment-worker (L1 restart)',
  'checkout-api': 'Runbook: checkout-api (L2 rollback)',
  'unknown-service': 'Runbook: unknown-service (escalate)',
};

export async function runInvestigation(
  alert: AlertPayload,
  config: NightOpsConfig,
): Promise<InvestigationResult> {
  const scenario = alert.scenario ?? scenarioForService(alert.service);
  const runbookTitle = RUNBOOK_TITLES[alert.service] ?? 'No matching runbook';

  const reasoning: string[] = [
    `Alert "${alert.alertname}" for service ${alert.service} (${alert.severity}).`,
  ];

  if (config.setupComplete) {
    reasoning.push(`Jira project ${config.projectKey} configured for incident tickets.`);
  } else {
    reasoning.push('Demo setup incomplete — using deterministic investigation rules.');
  }

  if (config.confluenceSpaceKey) {
    reasoning.push(`Matched Confluence runbook label nightops-runbook: "${runbookTitle}".`);
  }

  const pastHint =
    scenario === 'worker-down'
      ? 'Past incident pattern: worker crash → restart resolved in 4 min (similar fingerprint).'
      : scenario === 'bad-deploy'
        ? 'Past incident pattern: checkout-api rollback after bad deploy v2.0.x.'
        : 'No strong historical match — confidence reduced.';

  reasoning.push(pastHint);

  let proposedLevel: InvestigationResult['proposedLevel'] = 'L4';
  let confidence = 0.55;

  if (scenario === 'worker-down') {
    proposedLevel = 'L1';
    confidence = 0.88;
  } else if (scenario === 'bad-deploy') {
    proposedLevel = 'L2';
    confidence = 0.82;
  } else if (scenario === 'unknown') {
    proposedLevel = 'L4';
    confidence = 0.42;
  }

  const pastIncidents: PastIncidentRef[] =
    scenario === 'worker-down'
      ? [
          { key: 'NOPS-12', summary: 'Worker OOM — restart', url: undefined },
          { key: 'NOPS-27', summary: 'Worker crash — restart', url: undefined },
        ]
      : scenario === 'bad-deploy'
        ? [{ key: 'NOPS-31', summary: 'Rollback after bad deploy', url: undefined }]
        : [];

  return {
    confidence,
    rootCause:
      scenario === 'worker-down'
        ? 'Payment worker process crashed; health check failing.'
        : scenario === 'bad-deploy'
          ? 'Checkout API regression after recent deploy.'
          : 'Failure signature unknown — needs human context.',
    reasoning,
    runbookTitle,
    runbookUrl: config.confluenceSpaceKey
      ? `https://example.atlassian.net/wiki/spaces/${config.confluenceSpaceKey}/pages/runbook-${alert.service}`
      : undefined,
    pastIncidents,
    owner: {
      displayName: config.projectKey ? `${alert.service} component lead` : 'Unassigned',
    },
    proposedLevel,
  };
}