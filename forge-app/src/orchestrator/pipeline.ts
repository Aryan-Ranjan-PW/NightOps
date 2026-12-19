import api from '@forge/api';
import type { IncidentRecord } from '../types';
import { runInvestigation } from '../investigation/runInvestigation';
import {
  appendAudit,
  getConfig,
  getIncident,
  listApprovals,
  saveApprovals,
  saveIncident,
} from '../storage/store';
import { enqueueIncidentJob } from '../queue/incidentQueue';
import { signHmacSha256 } from '../utils/crypto';
import { kvs } from '@forge/kvs';
import { KVS_ISSUE_MAP_PREFIX, KVS_SECRET_ALERT_HMAC } from '../storage/keys';

async function getAlertSecret(): Promise<string | undefined> {
  try {
    return (await kvs.getSecret(KVS_SECRET_ALERT_HMAC)) as string;
  } catch {
    return undefined;
  }
}

export async function processIncident(incidentId: string): Promise<void> {
  const incident = await getIncident(incidentId);
  if (!incident) return;

  const config = await getConfig();
  incident.status = 'investigating';
  incident.updatedAt = new Date().toISOString();
  await saveIncident(incident);

  const investigation = await runInvestigation(incident.alert, config);
  incident.investigation = investigation;
  incident.wakeScore = Math.round((1 - investigation.confidence) * 100);
  const { enrichIncidentMeta } = await import('../utils/wakeReason');
  enrichIncidentMeta(incident);
  incident.jiraKey = `${config.projectKey || 'NOPS'}-${incident.id.slice(-4).toUpperCase()}`;
  await kvs.set(`${KVS_ISSUE_MAP_PREFIX}${incident.jiraKey}`, incident.id);
  incident.status = 'remediating';
  incident.updatedAt = new Date().toISOString();
  await saveIncident(incident);

  await appendAudit({
    type: 'investigate',
    title: `Investigation: ${investigation.rootCause}`,
    detail: investigation.reasoning.join(' '),
    incidentId,
  });

  const level = investigation.proposedLevel;

  if (level === 'L2') {
    const approvals = await listApprovals();
    const approval = {
      id: `appr_${Date.now()}`,
      incidentId,
      jiraKey: incident.jiraKey,
      action: 'rollback' as const,
      summary: `Approve rollback for ${incident.service}`,
      requestedAt: new Date().toISOString(),
    };
    approvals.unshift(approval);
    await saveApprovals(approvals);
    incident.status = 'awaiting_approval';
    const { enrichIncidentMeta } = await import('../utils/wakeReason');
    enrichIncidentMeta(incident);
    await saveIncident(incident);
    await appendAudit({
      type: 'system',
      title: 'Waiting for rollback approval',
      incidentId,
    });
    return;
  }

  if (level === 'L4') {
    incident.status = 'escalated';
    await saveIncident(incident);
    await appendAudit({
      type: 'escalate',
      title: 'Escalated to service owner',
      detail: investigation.owner?.displayName,
      incidentId,
    });
    return;
  }

  await remediateIncident(incident, config.workerConnected === true);
  await saveIncident(incident);
  await enqueueIncidentJob({ job: 'VERIFY_INCIDENT', incidentId }, 2);
}

async function remediateIncident(incident: IncidentRecord, workerConnected: boolean): Promise<void> {
  if (workerConnected && incident.investigation?.proposedLevel === 'L1') {
    const config = await getConfig();
    const secret = await getAlertSecret();
    if (config.workerBaseUrl && secret) {
      incident.remediationMode = 'live';
      const path =
        incident.scenario === 'bad-deploy' || incident.service === 'checkout-api'
          ? '/remediate/rollback'
          : '/remediate/restart';
      const body = JSON.stringify({ cloudId: config.cloudId, service: incident.service });
      const sig = signHmacSha256(secret, body);
      try {
        const res = await api.fetch(config.workerBaseUrl.replace(/\/$/, '') + path, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-NightOps-Signature': sig,
          },
          body,
        });
        if (!res.ok) {
          await remediateSimulated(incident);
          return;
        }
      } catch {
        await remediateSimulated(incident);
        return;
      }
    } else {
      await remediateSimulated(incident);
    }
  } else {
    await remediateSimulated(incident);
  }

  await appendAudit({
    type: 'remediate',
    title:
      incident.remediationMode === 'live'
        ? `Remediated ${incident.service} via Worker`
        : `Simulated remediate for ${incident.service}`,
    incidentId: incident.id,
  });
}

async function remediateSimulated(incident: IncidentRecord): Promise<void> {
  incident.remediationMode = 'simulated';
  incident.simulatedServiceHealthy = true;
  incident.status = 'verifying';
}

export async function verifyIncident(incidentId: string): Promise<void> {
  const incident = await getIncident(incidentId);
  if (!incident) return;

  incident.status = 'verifying';
  incident.verifyAttempts += 1;
  incident.updatedAt = new Date().toISOString();

  const config = await getConfig();
  let healthy = false;

  if (incident.remediationMode === 'simulated') {
    healthy = incident.simulatedServiceHealthy;
  } else if (config.workerConnected && config.workerBaseUrl && config.cloudId) {
    try {
      const url = `${config.workerBaseUrl.replace(/\/$/, '')}/health?cloudId=${encodeURIComponent(config.cloudId)}`;
      const res = await api.fetch(url);
      const json = (await res.json()) as { status?: string };
      healthy = json.status === 'ok';
    } catch {
      healthy = false;
    }
  }

  if (healthy) {
    incident.status = 'resolved';
    incident.resolvedAt = new Date().toISOString();
    await saveIncident(incident);
    await appendAudit({
      type: 'verify',
      title: `Verified healthy: ${incident.service}`,
      incidentId,
    });
    return;
  }

  if (incident.verifyAttempts >= incident.maxVerifyAttempts) {
    incident.status = 'escalated';
    await saveIncident(incident);
    await appendAudit({
      type: 'escalate',
      title: 'Verify loop exhausted',
      incidentId,
    });
    return;
  }

  await saveIncident(incident);
  await enqueueIncidentJob({ job: 'VERIFY_INCIDENT', incidentId }, 3);
}