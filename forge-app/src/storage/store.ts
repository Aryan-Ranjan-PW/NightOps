import { kvs } from '@forge/kvs';
import {
  KVS_APPROVALS,
  KVS_AUDIT,
  KVS_CONFIG,
  KVS_INCIDENT_INDEX,
  incidentKey,
} from './keys';
import type {
  AuditEvent,
  IncidentRecord,
  NightOpsConfig,
  PendingApproval,
} from '../types';

const defaultConfig = (): NightOpsConfig => ({
  setupComplete: false,
  workerConnected: false,
});

export async function getConfig(): Promise<NightOpsConfig> {
  const c = await kvs.get(KVS_CONFIG);
  return { ...defaultConfig(), ...(c as NightOpsConfig | undefined) };
}

export async function setConfig(patch: Partial<NightOpsConfig>): Promise<NightOpsConfig> {
  const next = { ...(await getConfig()), ...patch };
  await kvs.set(KVS_CONFIG, next);
  return next;
}

export async function saveIncident(incident: IncidentRecord): Promise<void> {
  await kvs.set(incidentKey(incident.id), incident);
  const index = ((await kvs.get(KVS_INCIDENT_INDEX)) as string[] | undefined) ?? [];
  if (!index.includes(incident.id)) {
    index.unshift(incident.id);
    await kvs.set(KVS_INCIDENT_INDEX, index.slice(0, 200));
  }
}

export async function getIncident(id: string): Promise<IncidentRecord | undefined> {
  return (await kvs.get(incidentKey(id))) as IncidentRecord | undefined;
}

export async function listIncidents(): Promise<IncidentRecord[]> {
  const index = ((await kvs.get(KVS_INCIDENT_INDEX)) as string[] | undefined) ?? [];
  const rows: IncidentRecord[] = [];
  for (const id of index) {
    const row = await getIncident(id);
    if (row) rows.push(row);
  }
  return rows;
}

export async function appendAudit(event: Omit<AuditEvent, 'id' | 'at'>): Promise<AuditEvent> {
  const full: AuditEvent = {
    ...event,
    id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
  };
  const events = ((await kvs.get(KVS_AUDIT)) as AuditEvent[] | undefined) ?? [];
  events.unshift(full);
  await kvs.set(KVS_AUDIT, events.slice(0, 500));
  return full;
}

export async function getTimeline(limit = 50): Promise<AuditEvent[]> {
  const events = ((await kvs.get(KVS_AUDIT)) as AuditEvent[] | undefined) ?? [];
  return events.slice(0, limit);
}

export async function listApprovals(): Promise<PendingApproval[]> {
  return ((await kvs.get(KVS_APPROVALS)) as PendingApproval[] | undefined) ?? [];
}

export async function saveApprovals(approvals: PendingApproval[]): Promise<void> {
  await kvs.set(KVS_APPROVALS, approvals);
}