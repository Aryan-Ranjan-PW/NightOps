import type { IncidentRecord, InvestigationResult } from '../types';

export function buildWakeReason(incident: IncidentRecord): string {
  const inv = incident.investigation;
  if (!inv) return 'Investigation in progress.';
  if (incident.status === 'resolved') {
    return 'No human paged: incident resolved automatically.';
  }
  if (inv.proposedLevel === 'L1' && inv.confidence >= 0.8) {
    return 'No human paged: high-confidence L1 runbook match.';
  }
  if (incident.status === 'awaiting_approval') {
    return 'Human approval required for rollback (L2).';
  }
  if (inv.proposedLevel === 'L4' || incident.status === 'escalated') {
    return 'Human paged: low confidence or unknown failure.';
  }
  return `Wake score ${incident.wakeScore ?? '—'}: monitoring overnight.`;
}

export function incidentTitle(incident: IncidentRecord): string {
  return incident.title ?? incident.alert.summary;
}

export function enrichIncidentMeta(incident: IncidentRecord): void {
  incident.title = incidentTitle(incident);
  incident.wakeReason = buildWakeReason(incident);
}