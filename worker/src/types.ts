export type ChaosScenario = 'worker-down' | 'bad-deploy' | 'unknown';

export interface TenantRegistration {
  cloudId: string;
  webTriggerUrl: string;
  secret: string;
}

export interface ServiceState {
  state: 'running' | 'crashed';
  version: string;
}

export interface TenantState {
  services: Record<string, ServiceState>;
  status: 'ok' | 'degraded';
}