/**
 * NightOps resolver payloads — mirror of backend `src/types.ts` + API contract v1.2.
 * Copy into your app or import if your bundler allows; keep in sync when API_CONTRACT bumps.
 */

export type ChaosScenario = 'worker-down' | 'bad-deploy' | 'unknown';

export type IncidentStatus =
  | 'open'
  | 'investigating'
  | 'awaiting_approval'
  | 'remediating'
  | 'verifying'
  | 'resolved'
  | 'escalated';

export type Severity = 'critical' | 'warning' | 'info';
export type RemediationLevel = 'L1' | 'L2' | 'L3' | 'L4';
export type RemediationMode = 'live' | 'simulated';

export type HandoverOutcome =
  | 'auto_fixed'
  | 'approved'
  | 'escalated'
  | 'pending'
  | 'other';

export interface AuditEvent {
  id: string;
  at: string;
  type: 'alert' | 'investigate' | 'remediate' | 'verify' | 'escalate' | 'handover' | 'system';
  title: string;
  detail?: string;
  incidentId?: string;
}

export interface InvestigationView {
  confidence: number;
  rootCause: string;
  reasoning: string[];
  runbookUrl?: string;
  runbookTitle?: string;
  pastIncidents?: { key: string; summary: string; url?: string }[];
  owner?: { displayName: string; accountId?: string };
  proposedLevel: RemediationLevel;
}

export interface ActiveIncidentRow {
  id: string;
  jiraKey?: string;
  service: string;
  title: string;
  createdAt: string;
  status: IncidentStatus;
  severity: Severity | string;
  wakeScore?: number;
  wakeReason?: string;
  remediationMode?: RemediationMode;
  level?: RemediationLevel;
}

export interface HandoverIncidentItem {
  id: string;
  jiraKey?: string;
  service: string;
  title: string;
  status: IncidentStatus;
  level: RemediationLevel;
  outcome: HandoverOutcome;
  remediationMode?: RemediationMode;
}

export interface PendingApproval {
  id: string;
  incidentId: string;
  jiraKey?: string;
  action: 'rollback' | 'other';
  summary: string;
  requestedAt: string;
}

export interface RiskItem {
  title: string;
  severity: 'low' | 'medium' | 'high';
  reason: string;
}

/** All resolver names — use with @forge/bridge invoke */
export type ResolverName =
  | 'getSetupStatus'
  | 'setupNightOpsDemo'
  | 'connectDemoWorker'
  | 'listJiraProjects'
  | 'listConfluenceSpaces'
  | 'triggerChaos'
  | 'simulateIncident'
  | 'generateRiskForecast'
  | 'getLatestForecast'
  | 'closeNightShiftHandover'
  | 'getHandover'
  | 'getTimeline'
  | 'getActiveIncidents'
  | 'listApprovals'
  | 'approveRemediation'
  | 'getIncidentForIssue'
  | 'refreshInvestigationForIssue';