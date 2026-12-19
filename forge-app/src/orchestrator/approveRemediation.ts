import { getConfig, getIncident, saveIncident, appendAudit } from '../storage/store';
import { signHmacSha256 } from '../utils/crypto';
import { kvs } from '@forge/kvs';
import { KVS_SECRET_ALERT_HMAC } from '../storage/keys';
import api from '@forge/api';
export async function remediateAfterApproval(incidentId: string): Promise<void> {
  const incident = await getIncident(incidentId);
  if (!incident) return;

  const config = await getConfig();
  const secret = (await kvs.getSecret(KVS_SECRET_ALERT_HMAC).catch(() => undefined)) as
    | string
    | undefined;

  if (config.workerConnected && config.workerBaseUrl && config.cloudId && secret) {
    const body = JSON.stringify({ cloudId: config.cloudId, service: incident.service });
    const sig = signHmacSha256(secret, body);
    try {
      const res = await api.fetch(`${config.workerBaseUrl.replace(/\/$/, '')}/remediate/rollback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-NightOps-Signature': sig,
        },
        body,
      });
      if (res.ok) {
        incident.remediationMode = 'live';
        incident.status = 'verifying';
        await saveIncident(incident);
        await appendAudit({ type: 'remediate', title: 'Rollback approved and executed', incidentId });
        return;
      }
    } catch {
      // fall through to simulated
    }
  }

  incident.remediationMode = 'simulated';
  incident.simulatedServiceHealthy = true;
  incident.status = 'verifying';
  await saveIncident(incident);
  await appendAudit({ type: 'remediate', title: 'Rollback approved (simulated)', incidentId });
}