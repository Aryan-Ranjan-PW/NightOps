/**
 * Request/response map for every v1.2 resolver. Entity types come from
 * `contract/types.ts` (Krish's mirror of the API contract) — that file stays the source.
 */
import type {
  ActiveIncidentRow,
  AuditEvent,
  ChaosScenario,
  HandoverIncidentItem,
  IncidentStatus,
  InvestigationView,
  PendingApproval,
  RemediationMode,
  ResolverName,
  RiskItem,
} from '../../contract/types';

export type * from '../../contract/types';

export type Empty = Record<string, never>;

export interface SetupStatus {
  setupComplete: boolean;
  workerConnected: boolean;
  projectKey?: string;
  confluenceSpaceKey?: string;
  runbookPageIds?: string[];
  workerBaseUrl?: string;
}

export interface SetupResult {
  ok: boolean;
  projectKey: string;
  runbookUrls: { title: string; url: string }[];
  handoverParentUrl: string;
}

export interface ChaosHint {
  label: string;
  scenario: ChaosScenario;
}

export interface ConnectWorkerResult {
  ok: boolean;
  workerConnected: boolean;
  cloudId: string;
  chaosHints: ChaosHint[];
  error?: string;
}

export interface ChaosResult {
  accepted: boolean;
  incidentId?: string;
  message?: string;
}

export interface RiskForecast {
  ok: boolean;
  summary: string;
  risks: RiskItem[];
  confluencePageUrl?: string;
  generatedAt?: string;
}

export interface CloseHandoverResult {
  ok?: boolean;
  confluencePageUrl?: string;
  incidentCount?: number;
  jiraFilterUrl?: string;
}

export interface HandoverView {
  ok: boolean;
  confluencePageUrl: string;
  incidentCount: number;
  jiraFilterUrl?: string;
  closedAt?: string;
  incidents: HandoverIncidentItem[];
}

export interface IssueIncidentView {
  incidentId?: string;
  status?: IncidentStatus;
  investigation?: InvestigationView;
  remediationMode?: RemediationMode;
  events?: AuditEvent[];
}

/** List resolvers: arrays always present; `error` is a warning only. */
export interface WithWarning {
  error?: string;
}

export interface ResolverMap {
  getSetupStatus: { req: Empty; res: SetupStatus };
  setupNightOpsDemo: {
    req: { projectKey?: string; confluenceSpaceKey: string; createProject?: boolean };
    res: SetupResult;
  };
  connectDemoWorker: { req: { workerBaseUrl: string }; res: ConnectWorkerResult };
  listJiraProjects: { req: Empty; res: { projects: { key: string; name: string }[] } & WithWarning };
  listConfluenceSpaces: {
    req: Empty;
    res: { spaces: { key: string; name: string; id: string }[] } & WithWarning;
  };
  triggerChaos: { req: { scenario: ChaosScenario }; res: ChaosResult };
  simulateIncident: { req: { scenario: ChaosScenario }; res: ChaosResult };
  generateRiskForecast: { req: Empty; res: RiskForecast };
  getLatestForecast: { req: Empty; res: RiskForecast };
  closeNightShiftHandover: { req: Empty; res: CloseHandoverResult };
  getHandover: { req: { date?: string }; res: HandoverView };
  getTimeline: { req: { limit?: number }; res: { events: AuditEvent[] } };
  getActiveIncidents: { req: Empty; res: { incidents: ActiveIncidentRow[] } };
  listApprovals: { req: Empty; res: { approvals: PendingApproval[] } };
  approveRemediation: {
    req: { approvalId: string; approved: boolean };
    res: { ok: boolean; incidentId?: string };
  };
  getIncidentForIssue: { req: { issueKey: string }; res: IssueIncidentView };
  refreshInvestigationForIssue: { req: { issueKey: string }; res: IssueIncidentView };
}

// Compile-time check that ResolverMap covers exactly the contract's ResolverName union.
type MapCoversContract = [ResolverName] extends [keyof ResolverMap]
  ? [keyof ResolverMap] extends [ResolverName]
    ? true
    : never
  : never;
export const resolverMapCheck: MapCoversContract = true;

export type Req<K extends ResolverName> = ResolverMap[K]['req'];
export type Res<K extends ResolverName> = ResolverMap[K]['res'];
