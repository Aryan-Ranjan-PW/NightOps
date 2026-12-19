import { Queue } from '@forge/events';
import type { QueueJobBody } from '../types';

const queue = new Queue<QueueJobBody>({ key: 'incident-jobs' });

export async function enqueueIncidentJob(
  body: QueueJobBody,
  delayInSeconds?: number,
): Promise<string> {
  const result = await queue.push({
    body,
    ...(delayInSeconds ? { delayInSeconds } : {}),
  });
  return result.jobId;
}