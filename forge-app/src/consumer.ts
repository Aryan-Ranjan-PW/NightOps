import type { AsyncEvent } from '@forge/events';
import type { QueueJobBody } from './types';
import { processIncident, verifyIncident } from './orchestrator/pipeline';

export async function handleJob(event: AsyncEvent): Promise<void> {
  const body = event.body as unknown as QueueJobBody | undefined;
  if (!body?.incidentId || !body?.job) {
    console.warn('NightOps consumer: missing job body', event);
    return;
  }

  if (body.job === 'PROCESS_INCIDENT') {
    await processIncident(body.incidentId);
    return;
  }

  if (body.job === 'VERIFY_INCIDENT') {
    await verifyIncident(body.incidentId);
  }
}