/**
 * In-memory fake backend implementing every v1.2 resolver (same names as production).
 * Only loaded when VITE_MOCK_BRIDGE=true (`npm run dev`); production builds never import it.
 *
 * Query params:
 *   ?module=<moduleKey>        pick the surface (see api/context.ts)
 *   ?issueKey=NOPS-42          issue panel key; NOPS-42/43/44 auto-start worker-down/bad-deploy/unknown
 *   ?fail=<resolver>[,..]|all  force a hard `{ error }` response
 *   ?throw=<resolver>[,..]|all force the resolver to throw (sanitised error path)
 *   ?warn=lists                list resolvers return data + `error` warning
 *   ?setup=done                start with setup complete (simulated mode)
 *   ?seed=demo|none            preload a finished night (default for the macro) / force empty
 *   ?latency=<ms>              response delay (default 350)
 */
import type {
  ActiveIncidentRow,
  AuditEvent,
  ChaosScenario,
  HandoverIncidentItem,
  HandoverOutcome,
  IncidentStatus,
  InvestigationView,
  PendingApproval,
  RemediationLevel,
  Req,
  ResolverMap,
  ResolverName,
  Res,
  RiskForecast,
  HandoverView,
  SetupStatus,
} from '../api/types';

const q = new URLSearchParams(window.location.search);
const LATENCY_MS = Number(q.get('latency') ?? 350);
const listParam = (name: string) => new Set((q.get(name) ?? '').split(',').filter(Boolean));
const FAIL = listParam('fail');
const THROW = listParam('throw');
const WARN_LISTS = q.get('warn') === 'lists';
const MODULE = q.get('module') ?? 'nightops-console';
const SEED = q.get('seed') ?? (MODULE === 'nightops-handover-macro' ? 'demo' : 'none');

const SITE = 'https://nightops-demo.atlassian.net';
const DEFAULT_HINTS = [
  { label: 'Crash payment-worker', scenario: 'worker-down' as const },
  { label: 'Bad deploy on checkout-api', scenario: 'bad-deploy' as const },
  { label: 'Unknown error in ledger-sync', scenario: 'unknown' as const },
];
const ISSUE_SCENARIOS: Record<string, ChaosScenario> = {
  'NOPS-42': 'worker-down',
  'NOPS-43': 'bad-deploy',
  'NOPS-44': 'unknown',
};

let seq = 0;
const nextId = (p: string) => `${p}-${++seq}`;
const now = () => new Date().toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const later = (ms: number, fn: () => void) => setTimeout(fn, ms);

interface MockIncident extends ActiveIncidentRow {
  investigation?: InvestigationView;
  outcome?: HandoverOutcome;
}

const db = {
  setup: { setupComplete: false, workerConnected: false } as SetupStatus,
  incidents: [] as MockIncident[],
  events: [] as AuditEvent[],
  approvals: [] as PendingApproval[],
  forecast: undefined as RiskForecast | undefined,
  handover: undefined as HandoverView | undefined,
  issueCounter: 41,
};

function log(type: AuditEvent['type'], title: string, detail?: string, incidentId?: string) {
  db.events.unshift({ id: nextId('evt'), at: now(), type, title, detail, incidentId });
}

const findIncident = (id: string) => db.incidents.find((i) => i.id === id);

function setStatus(incidentId: string, status: IncidentStatus, outcome?: HandoverOutcome) {
  const inc = findIncident(incidentId);
  if (!inc) return;
  inc.status = status;
  if (outcome) inc.outcome = outcome;
}

interface ScenarioDef {
  service: string;
  title: string;
  severity: ActiveIncidentRow['severity'];
  level: RemediationLevel;
  wakeScore: number;
  wakeReason: string;
  investigation: InvestigationView;
}

const SCENARIOS: Record<ChaosScenario, ScenarioDef> = {
  'worker-down': {
    service: 'payment-worker',
    title: 'payment-worker crashed (OOMKilled)',
    severity: 'critical',
    level: 'L1',
    wakeScore: 12,
    wakeReason: 'No human paged: runbook lists restart as a safe L1 fix and confidence is high.',
    investigation: {
      confidence: 0.92,
      rootCause: 'payment-worker ran out of memory during the nightly batch; matches 2 past incidents.',
      reasoning: [
        'Health check reports payment-worker state=crashed',
        'Runbook "payment-worker" lists restart as a safe action',
        'NOPS-12 and NOPS-27 had identical symptoms, both fixed by restart',
      ],
      runbookTitle: 'Runbook: payment-worker',
      runbookUrl: '#confluence/runbook-payment-worker',
      owner: { displayName: 'Priya Sharma' },
      proposedLevel: 'L1',
      pastIncidents: [
        { key: 'NOPS-12', summary: 'payment-worker OOM after batch job', url: `${SITE}/browse/NOPS-12` },
        { key: 'NOPS-27', summary: 'payment-worker crash loop' },
      ],
    },
  },
  'bad-deploy': {
    service: 'checkout-api',
    title: 'checkout-api 5xx spike after deploy 2.0.2',
    severity: 'critical',
    level: 'L2',
    wakeScore: 38,
    wakeReason: 'Rollback is L2: asking for one-click approval instead of paging the on-call.',
    investigation: {
      confidence: 0.84,
      rootCause: 'Error rate rose 4 minutes after checkout-api 2.0.2 shipped a connection-pool change.',
      reasoning: [
        'checkout-api version changed 2.0.1 → 2.0.2 at alert time',
        'Runbook "checkout-api" recommends rollback for post-deploy regressions',
        'NOPS-33: same pattern, resolved by rollback',
      ],
      runbookTitle: 'Runbook: checkout-api',
      runbookUrl: '#confluence/runbook-checkout-api',
      owner: { displayName: 'Rahul Verma' },
      proposedLevel: 'L2',
      pastIncidents: [{ key: 'NOPS-33', summary: 'checkout-api regression after deploy' }],
    },
  },
  unknown: {
    service: 'ledger-sync',
    title: 'ledger-sync: unrecognised error signature',
    severity: 'warning',
    level: 'L4',
    wakeScore: 81,
    wakeReason: 'Paged the owner: no runbook, no similar past incident and low confidence.',
    investigation: {
      confidence: 0.31,
      rootCause: 'Unknown. No matching runbook or past incident found.',
      reasoning: [
        'No runbook mentions ledger-sync',
        'No past Jira incidents for ledger-sync',
        'Owner resolved via component lead: Ananya Iyer',
      ],
      owner: { displayName: 'Ananya Iyer' },
      proposedLevel: 'L4',
      pastIncidents: [],
    },
  },
};

const mode = (): 'live' | 'simulated' => (db.setup.workerConnected ? 'live' : 'simulated');

function startIncident(scenario: ChaosScenario, forcedKey?: string) {
  const s = SCENARIOS[scenario];
  const incidentId = nextId('inc');
  const jiraKey = forcedKey ?? `NOPS-${++db.issueCounter}`;
  db.incidents.unshift({
    id: incidentId,
    jiraKey,
    service: s.service,
    title: s.title,
    createdAt: now(),
    status: 'open',
    severity: s.severity,
    remediationMode: mode(),
    level: s.level,
    outcome: 'pending',
  });
  log('alert', `Alert: ${s.title}`, `Jira ${jiraKey} created`, incidentId);

  later(1200, () => {
    const inc = findIncident(incidentId);
    if (!inc) return;
    inc.status = 'investigating';
    inc.wakeScore = s.wakeScore;
    inc.wakeReason = s.wakeReason;
    inc.investigation = s.investigation;
    log(
      'investigate',
      `Investigated ${s.service}: ${Math.round(s.investigation.confidence * 100)}% confidence`,
      s.investigation.rootCause,
      incidentId,
    );
  });

  later(3000, () => {
    if (s.level === 'L1') {
      setStatus(incidentId, 'remediating');
      log('remediate', `Restarted ${s.service} (L1 auto-fix)`, mode() === 'simulated' ? 'Simulated remediation' : undefined, incidentId);
      later(1500, () => verify(incidentId, s.service, 'auto_fixed'));
    } else if (s.level === 'L2') {
      setStatus(incidentId, 'awaiting_approval');
      db.approvals.push({
        id: nextId('apr'),
        incidentId,
        jiraKey,
        action: 'rollback',
        summary: `Roll back ${s.service} 2.0.2 → 2.0.1`,
        requestedAt: now(),
      });
      log('system', `Approval requested: roll back ${s.service}`, undefined, incidentId);
    } else {
      setStatus(incidentId, 'escalated', 'escalated');
      log('escalate', `Paged ${s.investigation.owner?.displayName} with a briefing (L4)`, s.wakeReason, incidentId);
    }
  });

  return { accepted: true, incidentId, message: `${jiraKey} opened for ${s.service}` };
}

function verify(incidentId: string, service: string, outcome: HandoverOutcome) {
  setStatus(incidentId, 'verifying');
  log('verify', `Verifying ${service} health…`, undefined, incidentId);
  later(1500, () => {
    setStatus(incidentId, 'resolved', outcome);
    log('verify', `${service} healthy: incident resolved`, undefined, incidentId);
  });
}

function emptyHandover(): HandoverView {
  return { ok: false, confluencePageUrl: '', incidentCount: 0, incidents: [] };
}

function buildForecast(): RiskForecast {
  return {
    ok: true,
    generatedAt: now(),
    summary: '3 things might break tonight.',
    confluencePageUrl: '#confluence/forecast',
    risks: [
      { title: 'checkout-api 2.0.2 deployed at 18:40', severity: 'high', reason: 'Touches the connection pool; a similar change caused NOPS-33.' },
      { title: 'payment-worker nightly batch', severity: 'medium', reason: 'OOM twice in the last 30 days (NOPS-12, NOPS-27).' },
      { title: 'ledger-sync has no runbook', severity: 'low', reason: 'Any failure will need a human.' },
    ],
  };
}

function closeHandover(): HandoverView {
  const incidents: HandoverIncidentItem[] = db.incidents.map((i) => ({
    id: i.id,
    jiraKey: i.jiraKey,
    service: i.service,
    title: i.title,
    status: i.status,
    level: i.level ?? 'L4',
    outcome: i.outcome ?? 'other',
    remediationMode: i.remediationMode,
  }));
  db.handover = {
    ok: true,
    confluencePageUrl: '#confluence/handover',
    incidentCount: incidents.length,
    jiraFilterUrl: `${SITE}/issues/?jql=labels%3Dnightops`,
    closedAt: now(),
    incidents,
  };
  log('handover', 'Night shift closed: handover published', `${incidents.length} incident(s)`);
  return db.handover;
}

function seedDemo() {
  db.setup = { setupComplete: true, workerConnected: false, projectKey: 'NOPS', confluenceSpaceKey: 'OPS', runbookPageIds: ['101', '102', '103'] };
  const finals: [ChaosScenario, IncidentStatus, HandoverOutcome][] = [
    ['worker-down', 'resolved', 'auto_fixed'],
    ['bad-deploy', 'resolved', 'approved'],
    ['unknown', 'escalated', 'escalated'],
  ];
  for (const [scenario, status, outcome] of finals) {
    const s = SCENARIOS[scenario];
    const id = nextId('inc');
    const jiraKey = `NOPS-${++db.issueCounter}`;
    db.incidents.unshift({
      id, jiraKey, service: s.service, title: s.title, createdAt: now(), status, severity: s.severity,
      remediationMode: 'simulated', level: s.level, wakeScore: s.wakeScore, wakeReason: s.wakeReason,
      investigation: s.investigation, outcome,
    });
    log('alert', `Alert: ${s.title}`, `Jira ${jiraKey} created`, id);
    log(status === 'resolved' ? 'verify' : 'escalate', `${s.service}: ${status}`, undefined, id);
  }
  db.forecast = buildForecast();
  closeHandover();
}

if (SEED === 'demo') seedDemo();
if (q.get('setup') === 'done' && !db.setup.setupComplete) {
  db.setup = { ...db.setup, setupComplete: true, projectKey: 'NOPS', confluenceSpaceKey: 'OPS', runbookPageIds: ['101', '102', '103'] };
}

function issueView(issueKey: string): Res<'getIncidentForIssue'> {
  let inc = db.incidents.find((i) => i.jiraKey === issueKey);
  if (!inc && MODULE === 'nightops-issue-panel' && ISSUE_SCENARIOS[issueKey]) {
    startIncident(ISSUE_SCENARIOS[issueKey], issueKey);
    inc = db.incidents.find((i) => i.jiraKey === issueKey);
  }
  if (!inc) return {};
  return {
    incidentId: inc.id,
    status: inc.status,
    investigation: inc.investigation,
    remediationMode: inc.remediationMode,
    events: db.events.filter((e) => e.incidentId === inc.id),
  };
}

type Handlers = { [K in ResolverName]: (p: Req<K>) => Res<K> };

const handlers: Handlers = {
  getSetupStatus: () => ({ ...db.setup }),
  listJiraProjects: () =>
    WARN_LISTS
      ? { projects: [], error: "Couldn't load Jira projects." }
      : { projects: [{ key: 'NOPS', name: 'NightOps Incidents' }, { key: 'ENG', name: 'Engineering' }] },
  listConfluenceSpaces: () =>
    WARN_LISTS
      ? { spaces: [{ key: 'OPS', name: 'Operations', id: '1001' }], error: "Couldn't load all Confluence spaces." }
      : { spaces: [{ key: 'OPS', name: 'Operations', id: '1001' }, { key: 'ENG', name: 'Engineering', id: '1002' }] },
  setupNightOpsDemo: (p) => {
    const projectKey = p.projectKey || 'NOPS';
    db.setup = { ...db.setup, setupComplete: true, projectKey, confluenceSpaceKey: p.confluenceSpaceKey, runbookPageIds: ['101', '102', '103'] };
    log('system', 'NightOps demo set up', `Project ${projectKey}, space ${p.confluenceSpaceKey}`);
    return {
      ok: true,
      projectKey,
      runbookUrls: ['payment-worker', 'checkout-api', 'ledger-sync'].map((t) => ({ title: `Runbook: ${t}`, url: `#confluence/runbook-${t}` })),
      handoverParentUrl: '#confluence/handover-parent',
    };
  },
  connectDemoWorker: (p) => {
    if (!/^https:\/\//.test(p.workerBaseUrl)) {
      return { ok: false, workerConnected: false, cloudId: '', chaosHints: [], error: 'Worker URL must start with https://' };
    }
    db.setup = { ...db.setup, workerConnected: true, workerBaseUrl: p.workerBaseUrl };
    log('system', 'Demo Worker connected', p.workerBaseUrl);
    return { ok: true, workerConnected: true, cloudId: 'mock-cloud-id', chaosHints: DEFAULT_HINTS };
  },
  triggerChaos: (p) => startIncident(p.scenario),
  simulateIncident: (p) => startIncident(p.scenario),
  generateRiskForecast: () => {
    db.forecast = buildForecast();
    log('system', "Tonight's risk forecast generated", db.forecast.summary);
    return db.forecast;
  },
  getLatestForecast: () => db.forecast ?? { ok: false, summary: 'No forecast yet.', risks: [] },
  closeNightShiftHandover: () => {
    const h = closeHandover();
    return { ok: true, confluencePageUrl: h.confluencePageUrl, incidentCount: h.incidentCount, jiraFilterUrl: h.jiraFilterUrl };
  },
  getHandover: () => db.handover ?? emptyHandover(),
  getTimeline: (p) => ({ events: db.events.slice(0, p.limit ?? 50) }),
  getActiveIncidents: () => ({
    incidents: db.incidents.map(({ investigation: _i, outcome: _o, ...row }) => ({ ...row })),
  }),
  listApprovals: () => ({ approvals: [...db.approvals] }),
  approveRemediation: (p) => {
    const apr = db.approvals.find((a) => a.id === p.approvalId);
    if (!apr) return { ok: false };
    db.approvals = db.approvals.filter((a) => a.id !== p.approvalId);
    const inc = findIncident(apr.incidentId);
    if (p.approved) {
      setStatus(apr.incidentId, 'remediating');
      log('remediate', `Rollback approved: ${apr.summary}`, undefined, apr.incidentId);
      later(1500, () => verify(apr.incidentId, inc?.service ?? 'service', 'approved'));
    } else {
      setStatus(apr.incidentId, 'escalated', 'escalated');
      log('escalate', 'Rollback rejected: escalated to owner', undefined, apr.incidentId);
    }
    return { ok: true, incidentId: apr.incidentId };
  },
  getIncidentForIssue: (p) => issueView(p.issueKey),
  refreshInvestigationForIssue: (p) => {
    const inc = db.incidents.find((i) => i.jiraKey === p.issueKey);
    if (inc) log('investigate', `Re-ran investigation for ${p.issueKey}`, 'Fresh context from Jira + Confluence', inc.id);
    return issueView(p.issueKey);
  },
};

export async function mockInvoke(name: ResolverName, payload: unknown): Promise<unknown> {
  await sleep(LATENCY_MS);
  if (THROW.has(name) || THROW.has('all')) throw new Error(`Mock: ${name} threw`);
  if (FAIL.has(name) || FAIL.has('all')) return { error: `Mock failure for ${name}.`, code: 'MOCK_FAIL' };
  const handler = handlers[name] as (p: ResolverMap[typeof name]['req']) => unknown;
  if (!handler) throw new Error(`Mock resolver not implemented: ${name}`);
  // Return copies so UI state can't mutate the fake DB.
  return structuredClone(handler((payload ?? {}) as never));
}
