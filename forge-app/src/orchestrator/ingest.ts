import type { AlertPayload, IncidentRecord } from '../types';
import { newIncidentId } from '../utils/ids';
import { appendAudit, saveIncident } from '../storage/store';
import { enqueueIncidentJob } from '../queue/incidentQueue';

export async function acceptAlert(alert: AlertPayload): Promise<{ incidentId: string }> {
  const now = new Date().toISOString();
  const id = newIncidentId();

  const incident: IncidentRecord = {
    id,
    status: 'open',
    scenario: alert.scenario,
    severity: alert.severity,
    service: alert.service,
    alert,
    verifyAttempts: 0,
    maxVerifyAttempts: 5,
    simulatedServiceHealthy: false,
    createdAt: now,
    updatedAt: now,
  };

  await saveIncident(incident);
  await appendAudit({
    type: 'alert',
    title: `Alert: ${alert.summary}`,
    detail: alert.description,
    incidentId: id,
  });

  await enqueueIncidentJob({ job: 'PROCESS_INCIDENT', incidentId: id });

  return { incidentId: id };
}