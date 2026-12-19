export function newIncidentId(): string {
  return `inc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function alertFingerprint(alert: {
  service: string;
  alertname: string;
  fingerprint?: string;
}): string {
  return alert.fingerprint ?? `${alert.service}::${alert.alertname}`;
}