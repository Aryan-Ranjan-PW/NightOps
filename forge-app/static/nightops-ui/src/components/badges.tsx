import Lozenge from '@atlaskit/lozenge';
import Tooltip from '@atlaskit/tooltip';
import type {
  HandoverOutcome,
  IncidentStatus,
  RemediationLevel,
  RemediationMode,
  RiskItem,
} from '../api/types';

type Appearance = 'default' | 'inprogress' | 'moved' | 'new' | 'removed' | 'success';

const STATUS: Record<IncidentStatus, { label: string; appearance: Appearance }> = {
  open: { label: 'Open', appearance: 'default' },
  investigating: { label: 'Investigating', appearance: 'inprogress' },
  remediating: { label: 'Remediating', appearance: 'inprogress' },
  verifying: { label: 'Verifying', appearance: 'inprogress' },
  awaiting_approval: { label: 'Awaiting approval', appearance: 'moved' },
  resolved: { label: 'Resolved', appearance: 'success' },
  escalated: { label: 'Escalated', appearance: 'removed' },
};

export function StatusLozenge({ status }: { status?: IncidentStatus | string }) {
  const s = (status && STATUS[status as IncidentStatus]) || { label: status ?? 'Unknown', appearance: 'default' as const };
  return (
    <Lozenge appearance={s.appearance} isBold>
      {s.label}
    </Lozenge>
  );
}

const LEVEL: Record<RemediationLevel, { label: string; appearance: Appearance; tip: string }> = {
  L1: { label: 'L1 · Auto-fix', appearance: 'success', tip: 'Safe runbook action, applied automatically' },
  L2: { label: 'L2 · Approval', appearance: 'moved', tip: 'Needs one-click human approval' },
  L3: { label: 'L3 · Review', appearance: 'new', tip: 'Fix proposed for review' },
  L4: { label: 'L4 · Escalate', appearance: 'removed', tip: 'Human paged with a briefing' },
};

export function LevelBadge({ level }: { level?: RemediationLevel }) {
  if (!level || !LEVEL[level]) return null;
  const l = LEVEL[level];
  return (
    <Tooltip content={l.tip}>
      <Lozenge appearance={l.appearance}>{l.label}</Lozenge>
    </Tooltip>
  );
}

const OUTCOME: Record<HandoverOutcome, { label: string; appearance: Appearance }> = {
  auto_fixed: { label: 'Auto-fixed', appearance: 'success' },
  approved: { label: 'Approved fix', appearance: 'new' },
  escalated: { label: 'Escalated', appearance: 'removed' },
  pending: { label: 'Pending', appearance: 'moved' },
  other: { label: 'Other', appearance: 'default' },
};

export function OutcomeBadge({ outcome }: { outcome?: HandoverOutcome }) {
  const o = OUTCOME[outcome ?? 'other'] ?? OUTCOME.other;
  return <Lozenge appearance={o.appearance}>{o.label}</Lozenge>;
}

export function SeverityLozenge({ severity }: { severity?: string }) {
  const appearance: Appearance =
    severity === 'critical' || severity === 'high' ? 'removed' : severity === 'warning' || severity === 'medium' ? 'moved' : 'default';
  return <Lozenge appearance={appearance}>{severity ?? 'info'}</Lozenge>;
}

export function RiskSeverity({ severity }: { severity: RiskItem['severity'] }) {
  return <SeverityLozenge severity={severity} />;
}

export function SimulatedTag({ mode }: { mode?: RemediationMode }) {
  if (mode !== 'simulated') return null;
  return (
    <Tooltip content="Remediation was simulated: no real infrastructure was touched">
      <Lozenge appearance="new">Simulated</Lozenge>
    </Tooltip>
  );
}

export function ConfidenceMeter({ confidence }: { confidence: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, confidence)) * 100);
  const filled = Math.round(pct / 10);
  const tone = pct >= 75 ? 'high' : pct >= 50 ? 'mid' : 'low';
  return (
    <span className="no-row" aria-label={`${pct}% confidence`}>
      <span className="no-meter" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={i < filled ? `on ${tone}` : ''} />
        ))}
      </span>
      <strong>{pct}%</strong>
      <span className="no-subtle">confidence</span>
    </span>
  );
}

export function WakeScore({ score }: { score?: number }) {
  if (score === undefined || score === null) return null;
  const appearance: Appearance = score >= 70 ? 'removed' : score >= 30 ? 'moved' : 'success';
  return (
    <Tooltip content="Wake score: how strongly NightOps thinks a human must be woken (0–100)">
      <Lozenge appearance={appearance}>Wake {score}</Lozenge>
    </Tooltip>
  );
}
