import { useState } from 'react';
import Button from '@atlaskit/button/new';
import { useFlags } from '@atlaskit/flag';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition } from '@atlaskit/modal-dialog';
import SectionMessage from '@atlaskit/section-message';
import { call, errorMessage } from '../../api/client';
import type {
  ActiveIncidentRow,
  AuditEvent,
  ChaosHint,
  ChaosScenario,
  HandoverView,
  PendingApproval,
  RiskForecast,
} from '../../api/types';
import {
  LevelBadge,
  RiskSeverity,
  SeverityLozenge,
  SimulatedTag,
  StatusLozenge,
  WakeScore,
} from '../../components/badges';
import { Card, EmptyBlock, ErrorState, formatDateTime, formatTime, Loading } from '../../components/common';
import { HandoverSummary } from '../../components/HandoverSummary';
import { SafeLink } from '../../components/SafeLink';
import { TimelineList } from '../../components/TimelineList';

const DEFAULT_CHAOS: { scenario: ChaosScenario; icon: string; label: string }[] = [
  { scenario: 'worker-down', icon: '💥', label: 'Crash payment-worker' },
  { scenario: 'bad-deploy', icon: '🚀', label: 'Bad deploy on checkout-api' },
  { scenario: 'unknown', icon: '❓', label: 'Unknown issue' },
];

export function DemoControls({
  workerConnected,
  hints,
  onFired,
}: {
  workerConnected: boolean;
  hints?: ChaosHint[];
  onFired: () => void;
}) {
  const { showFlag } = useFlags();
  const [pending, setPending] = useState<ChaosScenario>();
  const [error, setError] = useState<string>();

  const fire = async (scenario: ChaosScenario, label: string) => {
    setPending(scenario);
    setError(undefined);
    try {
      const res = await call(workerConnected ? 'triggerChaos' : 'simulateIncident', { scenario });
      if (!res.accepted) {
        setError(res.message || 'NightOps did not accept that scenario. Try again in a moment.');
        return;
      }
      showFlag({
        title: `${label}: incident started`,
        description: res.message ?? 'Watch it move through the incident list and timeline.',
        appearance: 'info',
        isAutoDismiss: true,
      });
      onFired();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(undefined);
    }
  };

  return (
    <Card title="Demo controls">
      <div className="no-stack">
        <span className="no-subtle">
          {workerConnected
            ? 'Breaks a real service on the Demo Worker. NightOps detects, investigates and acts.'
            : 'Simulated mode: no Worker connected, so incidents and fixes are simulated.'}
        </span>
        <div className="no-stack tight">
          {DEFAULT_CHAOS.map((c) => {
            const base = hints?.find((h) => h.scenario === c.scenario)?.label ?? c.label;
            const label = workerConnected ? base : `${base} (simulated)`;
            return (
              <div key={c.scenario}>
                <Button
                  isLoading={pending === c.scenario}
                  isDisabled={!!pending && pending !== c.scenario}
                  onClick={() => void fire(c.scenario, base)}
                  shouldFitContainer
                >
                  {`${c.icon} ${label}`}
                </Button>
              </div>
            );
          })}
        </div>
        {error && (
          <SectionMessage appearance="error" title="Couldn't start the incident">
            {error}
          </SectionMessage>
        )}
      </div>
    </Card>
  );
}

export function ForecastCard({
  forecast,
  loading,
  error,
  onRetry,
}: {
  forecast?: RiskForecast;
  loading: boolean;
  error?: unknown;
  onRetry: () => void;
}) {
  let body;
  if (loading && !forecast) body = <Loading label="Loading forecast…" />;
  else if (error && !forecast) body = <ErrorState error={error} title="Couldn't load the forecast" onRetry={onRetry} />;
  else if (!forecast || forecast.ok === false)
    body = <EmptyBlock>No forecast yet. Use “Generate tonight's forecast” to see what might break.</EmptyBlock>;
  else
    body = (
      <div className="no-stack tight">
        <strong>{forecast.summary}</strong>
        {forecast.risks.length === 0 ? (
          <EmptyBlock>No notable risks tonight.</EmptyBlock>
        ) : (
          <ul className="no-list">
            {forecast.risks.map((r) => (
              <li key={r.title}>
                <div className="no-row">
                  <RiskSeverity severity={r.severity} />
                  <span>{r.title}</span>
                </div>
                <div className="no-subtlest">{r.reason}</div>
              </li>
            ))}
          </ul>
        )}
        <div className="no-row between">
          <span className="no-subtlest">{forecast.generatedAt && `Generated ${formatDateTime(forecast.generatedAt)}`}</span>
          {forecast.confluencePageUrl !== undefined && <SafeLink href={forecast.confluencePageUrl}>Forecast in Confluence</SafeLink>}
        </div>
      </div>
    );
  return <Card title="Tonight's risk">{body}</Card>;
}

export function ApprovalsPanel({ approvals, onChanged }: { approvals: PendingApproval[]; onChanged: () => void }) {
  const { showFlag } = useFlags();
  const [confirm, setConfirm] = useState<{ approval: PendingApproval; approved: boolean }>();
  const [pendingId, setPendingId] = useState<string>();
  const [error, setError] = useState<string>();

  if (approvals.length === 0) return null;

  const decide = async () => {
    if (!confirm) return;
    const { approval, approved } = confirm;
    setConfirm(undefined);
    setPendingId(approval.id);
    setError(undefined);
    try {
      const res = await call('approveRemediation', { approvalId: approval.id, approved });
      if (!res.ok) {
        setError('That approval is no longer pending. The list has been refreshed.');
      } else {
        showFlag({
          title: approved ? 'Rollback approved' : 'Rollback rejected',
          description: approved ? 'NightOps is rolling back and will verify.' : 'NightOps escalated to the owner.',
          appearance: approved ? 'success' : 'warning',
          isAutoDismiss: true,
        });
      }
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPendingId(undefined);
    }
  };

  return (
    <Card title={`⚠ Needs your approval (${approvals.length})`} attention>
      <ul className="no-list">
        {approvals.map((a) => (
          <li key={a.id}>
            <div className="no-row between">
              <div className="no-stack tight" style={{ gap: 2 }}>
                <div className="no-row">
                  {a.jiraKey && <span className="no-mono">{a.jiraKey}</span>}
                  <strong>{a.summary}</strong>
                </div>
                <span className="no-subtlest">
                  {a.action === 'rollback' ? 'Rollback' : 'Remediation'} requested {formatTime(a.requestedAt)}
                </span>
              </div>
              <div className="no-row">
                <Button
                  appearance="primary"
                  isLoading={pendingId === a.id}
                  isDisabled={!!pendingId}
                  onClick={() => setConfirm({ approval: a, approved: true })}
                >
                  Approve
                </Button>
                <Button
                  appearance="subtle"
                  isDisabled={!!pendingId}
                  onClick={() => setConfirm({ approval: a, approved: false })}
                >
                  Reject
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <SectionMessage appearance="error" title="Approval failed">
          {error}
        </SectionMessage>
      )}
      <ModalTransition>
        {confirm && (
          <Modal onClose={() => setConfirm(undefined)} width="small">
            <ModalHeader>
              <ModalTitle appearance={confirm.approved ? undefined : 'warning'}>
                {confirm.approved ? 'Approve rollback?' : 'Reject rollback?'}
              </ModalTitle>
            </ModalHeader>
            <ModalBody>
              {confirm.approved ? (
                <p>
                  NightOps will run: <strong>{confirm.approval.summary}</strong>, then verify the service is healthy.
                </p>
              ) : (
                <p>NightOps won't roll back. The incident will be escalated to the service owner.</p>
              )}
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setConfirm(undefined)}>
                Cancel
              </Button>
              <Button appearance={confirm.approved ? 'primary' : 'warning'} onClick={() => void decide()} autoFocus>
                {confirm.approved ? 'Approve' : 'Reject and escalate'}
              </Button>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>
    </Card>
  );
}

export function IncidentsPanel({ incidents, error }: { incidents?: ActiveIncidentRow[]; error?: unknown }) {
  let body;
  if (!incidents && error) body = <ErrorState error={error} title="Couldn't load incidents" />;
  else if (!incidents) body = <Loading label="Loading incidents…" />;
  else if (incidents.length === 0)
    body = <EmptyBlock>No incidents tonight. Use the demo controls to trigger one.</EmptyBlock>;
  else
    body = (
      <ul className="no-list">
        {incidents.map((i) => (
          <li key={i.id}>
            <div className="no-stack tight" style={{ gap: 4 }}>
              <div className="no-row between">
                <div className="no-row">
                  {i.jiraKey && <span className="no-mono">{i.jiraKey}</span>}
                  <strong>{i.service}</strong>
                  <SeverityLozenge severity={i.severity} />
                </div>
                <span className="no-time">{formatTime(i.createdAt)}</span>
              </div>
              <span>{i.title}</span>
              <div className="no-row">
                <StatusLozenge status={i.status} />
                <LevelBadge level={i.level} />
                <WakeScore score={i.wakeScore} />
                <SimulatedTag mode={i.remediationMode} />
              </div>
              {i.wakeReason && <span className="no-subtle">“{i.wakeReason}”</span>}
            </div>
          </li>
        ))}
      </ul>
    );
  return (
    <Card title="Active incidents">
      {incidents && error != null && <span className="no-subtlest">Showing last known data; refresh failed.</span>}
      {body}
    </Card>
  );
}

export function TimelinePanel({ events, error }: { events?: AuditEvent[]; error?: unknown }) {
  let body;
  if (!events && error) body = <ErrorState error={error} title="Couldn't load the timeline" />;
  else if (!events) body = <Loading label="Loading timeline…" />;
  else if (events.length === 0) body = <EmptyBlock>Nothing has happened yet tonight.</EmptyBlock>;
  else body = <TimelineList events={events} />;
  return <Card title="Live timeline">{body}</Card>;
}

export function HandoverCard({
  handover,
  loading,
  error,
  onRetry,
}: {
  handover?: HandoverView;
  loading: boolean;
  error?: unknown;
  onRetry: () => void;
}) {
  let body;
  if (loading && !handover) body = <Loading label="Loading handover…" />;
  else if (error && !handover) body = <ErrorState error={error} title="Couldn't load the handover" onRetry={onRetry} />;
  else if (handover)
    body = (
      <HandoverSummary
        handover={handover}
        emptyText="No handover yet. Use “Close night shift” when the night is over."
      />
    );
  return <Card title="Morning handover">{body}</Card>;
}
