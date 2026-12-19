import { appendAudit } from './storage/store';

/** Hourly cron — judges use Console buttons for demo. */
export async function handler(): Promise<void> {
  await appendAudit({
    type: 'system',
    title: 'Scheduled tick (use Console forecast/handover for demo)',
  });
}