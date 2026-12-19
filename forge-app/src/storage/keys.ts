export const KVS_CONFIG = 'nightops:config';
export const KVS_INCIDENT_INDEX = 'nightops:incident:index';
export const KVS_AUDIT = 'nightops:audit:events';
export const KVS_APPROVALS = 'nightops:approvals';
export const KVS_SECRET_ALERT_HMAC = 'nightops-alert-hmac';
export const KVS_ISSUE_MAP_PREFIX = 'nightops:issue:';
export const KVS_LATEST_FORECAST = 'nightops:latest-forecast';
export const KVS_LATEST_HANDOVER = 'nightops:latest-handover';

export const incidentKey = (id: string) => `nightops:incident:${id}`;