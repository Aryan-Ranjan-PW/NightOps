import Resolver from '@forge/resolver';
import api, { route, webTrigger } from '@forge/api';
import type { ChaosScenario, IncidentRecord } from '../types';
import { runInvestigation } from '../investigation/runInvestigation';
import { alertFromScenario } from '../investigation/scenarios';
import { acceptAlert } from '../orchestrator/ingest';
import {
  appendAudit,
  getConfig,
  getIncident,
  getTimeline,
  listApprovals,
  listIncidents,
  saveApprovals,
  setConfig,
} from '../storage/store';
import { connectWorker, triggerWorkerChaos } from '../services/workerRegister';
import { kvs } from '@forge/kvs';
import { KVS_ISSUE_MAP_PREFIX, KVS_LATEST_FORECAST, KVS_LATEST_HANDOVER } from '../storage/keys';
import { enrichIncidentMeta, incidentTitle } from '../utils/wakeReason';

const resolver = new Resolver();

const CHAOS_HINTS = [
  { label: 'Crash payment-worker', scenario: 'worker-down' as ChaosScenario },
  { label: 'Bad deploy checkout-api', scenario: 'bad-deploy' as ChaosScenario },
  { label: 'Unknown issue', scenario: 'unknown' as ChaosScenario },
];

resolver.define('getSetupStatus', async () => {
  const config = await getConfig();
  return {
    setupComplete: config.setupComplete,
    workerConnected: config.workerConnected,
    projectKey: config.projectKey,
    confluenceSpaceKey: config.confluenceSpaceKey,
    runbookPageIds: config.runbookPageIds,
    workerBaseUrl: config.workerBaseUrl,
  };
});

resolver.define('setupNightOpsDemo', async (req: {
  payload: { projectKey?: string; confluenceSpaceKey: string; createProject?: boolean };
}) => {
  const { projectKey, confluenceSpaceKey } = req.payload;
  const key = projectKey?.trim() || 'NOPS';

  await setConfig({
    setupComplete: true,
    projectKey: key,
    confluenceSpaceKey,
    runbookPageIds: ['payment-worker', 'checkout-api', 'unknown-service'],
  });

  await appendAudit({ type: 'system', title: `Demo setup complete (project ${key})` });

  return {
    ok: true,
    projectKey: key,
    runbookUrls: [
      { title: 'Runbook: payment-worker', url: `#space-${confluenceSpaceKey}-payment-worker` },
      { title: 'Runbook: checkout-api', url: `#space-${confluenceSpaceKey}-checkout-api` },
      { title: 'Runbook: unknown-service', url: `#space-${confluenceSpaceKey}-unknown-service` },
    ],
    handoverParentUrl: `#space-${confluenceSpaceKey}-handovers`,
  };
});

resolver.define('connectDemoWorker', async (req: {
  payload: { workerBaseUrl: string };
  context: { cloudId?: string; installContext?: string };
}) => {
  const cloudId = req.context.cloudId ?? req.context.installContext?.split('/')[3] ?? 'dev-cloud';
  const result = await connectWorker(req.payload.workerBaseUrl, cloudId);

  return {
    ok: result.ok,
    workerConnected: result.workerConnected,
    cloudId,
    chaosHints: CHAOS_HINTS,
    error: result.error,
  };
});

async function startIncidentFromScenario(scenario: ChaosScenario): Promise<{
  accepted: boolean;
  incidentId?: string;
  message?: string;
}> {
  const alert = alertFromScenario(scenario);
  const { incidentId } = await acceptAlert(alert);
  return { accepted: true, incidentId, message: `Enqueued ${scenario}` };
}

resolver.define('triggerChaos', async (req: { payload: { scenario: ChaosScenario } }) => {
  const config = await getConfig();
  if (config.workerConnected && config.workerBaseUrl && config.cloudId) {
    const res = await triggerWorkerChaos(req.payload.scenario, config.cloudId, config.workerBaseUrl);
    if (res.ok) {
      return { accepted: true, message: 'Worker chaos triggered; alert will arrive via webTrigger' };
    }
  }
  return startIncidentFromScenario(req.payload.scenario);
});

resolver.define('simulateIncident', async (req: { payload: { scenario: ChaosScenario } }) => {
  return startIncidentFromScenario(req.payload.scenario);
});

resolver.define('generateRiskForecast', async () => {
  const config = await getConfig();
  const risks = [
    {
      title: 'checkout-api deploy window',
      severity: 'medium' as const,
      reason: 'Recent merges to payment path (demo).',
    },
    {
      title: 'payment-worker memory',
      severity: 'low' as const,
      reason: 'Historical flakiness after batch jobs.',
    },
  ];
  await appendAudit({ type: 'system', title: 'Risk forecast generated' });
  const space = config.confluenceSpaceKey ?? 'NIGHTOPS';
  const payload = {
    ok: true,
    confluencePageUrl: `#forecast-${space}-${Date.now()}`,
    summary: "Tonight's risk: 2 items to watch.",
    risks,
    generatedAt: new Date().toISOString(),
  };
  await kvs.set(KVS_LATEST_FORECAST, payload);
  return payload;
});

resolver.define('getLatestForecast', async () => {
  const stored = (await kvs.get(KVS_LATEST_FORECAST)) as Record<string, unknown> | undefined;
  if (!stored) {
    return { ok: false, summary: 'No forecast yet.', risks: [] };
  }
  return stored;
});

resolver.define('closeNightShiftHandover', async () => {
  const incidents = await listIncidents();
  const overnight = incidents.filter((i) => i.status !== 'open');
  await appendAudit({ type: 'handover', title: 'Night shift handover published' });
  const config = await getConfig();
  const space = config.confluenceSpaceKey ?? 'NIGHTOPS';
  const payload = {
    ok: true,
    confluencePageUrl: `#handover-${space}-${new Date().toISOString().slice(0, 10)}`,
    incidentCount: overnight.length,
    jiraFilterUrl: config.projectKey ? `#jql-project-${config.projectKey}` : undefined,
    closedAt: new Date().toISOString(),
    incidents: overnight.map(mapHandoverIncident),
  };
  await kvs.set(KVS_LATEST_HANDOVER, payload);
  return payload;
});

resolver.define('getHandover', async (req: { payload?: { date?: string } }) => {
  const stored = (await kvs.get(KVS_LATEST_HANDOVER)) as Record<string, unknown> | undefined;
  if (!stored) {
    return { ok: false, confluencePageUrl: '', incidentCount: 0, incidents: [] };
  }
  const row = stored as { incidents?: unknown[] };
  if (!Array.isArray(row.incidents)) {
    row.incidents = [];
  }
  return stored;
});

resolver.define('listJiraProjects', async () => {
  try {
    const res = await api.asApp().requestJira(route`/rest/api/3/project/search?maxResults=50`, {
      headers: { Accept: 'application/json' },
    });
    const data = (await res.json()) as { values?: { key: string; name: string }[] };
    return {
      projects: (data.values ?? []).map((p) => ({ key: p.key, name: p.name })),
    };
  } catch {
    return { projects: [{ key: 'NOPS', name: 'NightOps (demo)' }], error: 'jira_list_failed' };
  }
});

resolver.define('listConfluenceSpaces', async () => {
  try {
    const res = await api.asApp().requestConfluence(route`/wiki/api/v2/spaces?limit=50`, {
      headers: { Accept: 'application/json' },
    });
    const data = (await res.json()) as { results?: { key: string; name: string; id: string }[] };
    return {
      spaces: (data.results ?? []).map((s) => ({ key: s.key, name: s.name, id: s.id })),
    };
  } catch {
    return { spaces: [{ key: 'NIGHTOPS', name: 'NightOps (demo)', id: 'demo' }], error: 'confluence_list_failed' };
  }
});

resolver.define('getTimeline', async (req: { payload: { limit?: number } }) => {
  const events = await getTimeline(req.payload?.limit ?? 50);
  return { events };
});

resolver.define('getActiveIncidents', async () => {
  const incidents = await listIncidents();
  const active = incidents.filter((i) => !['resolved'].includes(i.status));
  return { incidents: active.map((i) => mapIncidentToApi(i)) };
});

function mapIncidentToApi(i: IncidentRecord) {
  enrichIncidentMeta(i);
  return {
    id: i.id,
    jiraKey: i.jiraKey,
    service: i.service,
    title: incidentTitle(i),
    status: i.status,
    severity: i.severity,
    wakeScore: i.wakeScore,
    wakeReason: i.wakeReason,
    remediationMode: i.remediationMode,
    createdAt: i.createdAt,
    level: i.investigation?.proposedLevel,
  };
}

/** Handover / macro: level + outcome for badges (auto vs approved vs escalated). */
function mapHandoverIncident(i: IncidentRecord) {
  enrichIncidentMeta(i);
  const level = i.investigation?.proposedLevel ?? 'L4';
  let outcome: 'auto_fixed' | 'approved' | 'escalated' | 'pending' | 'other' = 'other';
  if (i.status === 'escalated') outcome = 'escalated';
  else if (i.status === 'awaiting_approval') outcome = 'pending';
  else if (i.status === 'resolved' && level === 'L1') outcome = 'auto_fixed';
  else if (i.status === 'resolved' && level === 'L2') outcome = 'approved';
  else if (i.status === 'resolved') outcome = 'auto_fixed';

  return {
    id: i.id,
    jiraKey: i.jiraKey,
    service: i.service,
    title: incidentTitle(i),
    status: i.status,
    level,
    outcome,
    remediationMode: i.remediationMode,
  };
}

resolver.define('listApprovals', async () => {
  return { approvals: await listApprovals() };
});

resolver.define('approveRemediation', async (req: {
  payload: { approvalId: string; approved: boolean };
}) => {
  const approvals = await listApprovals();
  const idx = approvals.findIndex((a) => a.id === req.payload.approvalId);
  if (idx === -1) return { ok: false };
  const approval = approvals[idx];
  if (!req.payload.approved) {
    approvals.splice(idx, 1);
    await saveApprovals(approvals);
    return { ok: true, incidentId: approval.incidentId };
  }
  approvals.splice(idx, 1);
  await saveApprovals(approvals);
  const { enqueueIncidentJob } = await import('../queue/incidentQueue');
  const { remediateAfterApproval } = await import('../orchestrator/approveRemediation');
  await remediateAfterApproval(approval.incidentId);
  await enqueueIncidentJob({ job: 'VERIFY_INCIDENT', incidentId: approval.incidentId }, 2);
  return { ok: true, incidentId: approval.incidentId };
});

resolver.define('getIncidentForIssue', async (req: { payload: { issueKey: string } }) => {
  const mapKey = `${KVS_ISSUE_MAP_PREFIX}${req.payload.issueKey}`;
  const incidentId = (await kvs.get(mapKey)) as string | undefined;
  if (!incidentId) {
    const incidents = await listIncidents();
    const match = incidents.find((i) => i.jiraKey === req.payload.issueKey);
    if (!match) return {};
    return await formatIssuePanel(match);
  }
  const incident = await getIncident(incidentId);
  if (!incident) return {};
  return await formatIssuePanel(incident);
});

resolver.define('refreshInvestigationForIssue', async (req: { payload: { issueKey: string } }) => {
  const mapKey = `${KVS_ISSUE_MAP_PREFIX}${req.payload.issueKey}`;
  let incidentId = (await kvs.get(mapKey)) as string | undefined;
  if (!incidentId) {
    const incidents = await listIncidents();
    incidentId = incidents.find((i) => i.jiraKey === req.payload.issueKey)?.id;
  }
  if (!incidentId) return {};
  const incident = await getIncident(incidentId);
  if (!incident) return {};
  const config = await getConfig();
  incident.investigation = await runInvestigation(incident.alert, config);
  const { saveIncident } = await import('../storage/store');
  await saveIncident(incident);
  return await formatIssuePanel(incident);
});

async function formatIssuePanel(incident: IncidentRecord) {
  enrichIncidentMeta(incident);
  const allEvents = await getTimeline(100);
  const events = allEvents.filter((e) => e.incidentId === incident.id);
  return {
    incidentId: incident.id,
    status: incident.status,
    investigation: incident.investigation,
    remediationMode: incident.remediationMode,
    events,
  };
}

/** Dev helper: expose webTrigger URL for README testing */
resolver.define('getWebTriggerUrl', async () => {
  return { url: await webTrigger.getUrl('nightops-alert-ingest') };
});

export const handler = resolver.getDefinitions();