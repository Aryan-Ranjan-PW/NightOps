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

export type RemediationMode = 'live' | 'simulated';

export type JobType = 'PROCESS_INCIDENT' | 'VERIFY_INCIDENT';

export type AuditEventType =
  | 'alert'
  | 'investigate'
  | 'remediate'
  | 'verify'
  | 'escalate'
  | 'handover'
  | 'system';

export interface NightOpsConfig {
  setupComplete: boolean;
  workerConnected: boolean;
  projectKey?: string;
  confluenceSpaceKey?: string;
  runbookPageIds?: string[];
  workerBaseUrl?: string;
  cloudId?: string;
}

export interface AlertPayload {
  alertname: string;
  severity: 'critical' | 'warning' | 'info';
  service: string;
  status: 'firing' | 'resolved';
  summary: string;
  description?: string;
  fingerprint?: string;
  scenario?: ChaosScenario;
}

export interface PastIncidentRef {
  key: string;
  summary: string;
  url?: string;
}

export interface InvestigationResult {
  confidence: number;
  rootCause: string;
  reasoning: string[];
  runbookUrl?: string;
  runbookTitle?: string;
  pastIncidents?: PastIncidentRef[];
  owner?: { displayName: string; accountId?: string };
  proposedLevel: 'L1' | 'L2' | 'L3' | 'L4';
}

export interface IncidentRecord {
  id: string;
  status: IncidentStatus;
  scenario?: ChaosScenario;
  severity: Severity | string;
  title?: string;
  wakeReason?: string;
  service: string;
  alert: AlertPayload;
  investigation?: InvestigationResult;
  wakeScore?: number;
  autonomyLevel?: string;
  jiraKey?: string;
  remediationMode?: RemediationMode;
  verifyAttempts: number;
  maxVerifyAttempts: number;
  simulatedServiceHealthy: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  type: AuditEventType;
  title: string;
  detail?: string;
  incidentId?: string;
}

export interface PendingApproval {
  id: string;
  incidentId: string;
  jiraKey?: string;
  action: 'rollback' | 'other';
  summary: string;
  requestedAt: string;
}

export interface QueueJobBody extends Record<string, unknown> {
  job: JobType;
  incidentId: string;
  delayReason?: string;
}