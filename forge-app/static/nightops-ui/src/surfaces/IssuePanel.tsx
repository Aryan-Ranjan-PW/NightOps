import { useEffect, useState } from 'react';
import Button from '@atlaskit/button/new';
import SectionMessage from '@atlaskit/section-message';
import Spinner from '@atlaskit/spinner';
import { call } from '../api/client';
import type { IssueIncidentView } from '../api/types';
import { useAction } from '../hooks/useAction';
import { usePolling } from '../hooks/usePolling';
import { ConfidenceMeter, LevelBadge, SimulatedTag, StatusLozenge } from '../components/badges';
import { EmptyBlock, ErrorState, Loading } from '../components/common';
import { SafeLink } from '../components/SafeLink';
import { EventTrail } from '../components/TimelineList';

const ISSUE_INTERVAL_MS = 4000;
const TERMINAL = new Set(['resolved', 'escalated']);

function InvestigationBody({ view }: { view: IssueIncidentView }) {
  const inv = view.investigation!;
  return (
    <div className="no-stack tight">
      <div className="no-row">
        <LevelBadge level={inv.proposedLevel} />
        <ConfidenceMeter confidence={inv.confidence} />
        <StatusLozenge status={view.status} />
        <SimulatedTag mode={view.remediationMode} />
      </div>
      <div>
        <strong>Root cause: </strong>
        {inv.rootCause}
      </div>
      {inv.reasoning.length > 0 && (
        <div>
          <strong>Why NightOps thinks this:</strong>
          <ul className="no-bullets">
            {inv.reasoning.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="no-row" style={{ columnGap: 24 }}>
        <span>
          📘{' '}
          {inv.runbookTitle || inv.runbookUrl ? (
            <SafeLink href={inv.runbookUrl}>{inv.runbookTitle ?? 'Runbook'}</SafeLink>
          ) : (
            <span className="no-subtle">No runbook matched</span>
          )}
        </span>
        <span>
          👤 Owner: {inv.owner?.displayName ?? <span className="no-subtle">unknown</span>}
        </span>
      </div>
      <div className="no-row">
        <span>🕘 Similar past incidents:</span>
        {inv.pastIncidents && inv.pastIncidents.length > 0 ? (
          inv.pastIncidents.map((p) => (
            <span key={p.key} title={p.summary}>
              <SafeLink href={p.url}>{p.key}</SafeLink>
            </span>
          ))
        ) : (
          <span className="no-subtle">none found</span>
        )}
      </div>
    </div>
  );
}

export default function IssuePanel({ issueKey }: { issueKey?: string }) {
  const [keepPolling, setKeepPolling] = useState(true);
  const poll = usePolling<IssueIncidentView>(
    () => (issueKey ? call('getIncidentForIssue', { issueKey }) : Promise.resolve({})),
    { intervalMs: ISSUE_INTERVAL_MS, enabled: !!issueKey && keepPolling },
  );
  const view = poll.data;
  const isIncident = !!view?.incidentId;
  const done = !!view?.status && TERMINAL.has(view.status);

  // Stop polling once we know this isn't a NightOps issue or the incident is resolved/escalated.
  useEffect(() => {
    if (view) setKeepPolling(isIncident && !done);
  }, [view, isIncident, done]);

  const refresh = useAction(async () => {
    if (!issueKey) return;
    const next = await call('refreshInvestigationForIssue', { issueKey });
    poll.setData(next);
  });

  if (!issueKey) return <div className="no-root compact"><EmptyBlock>Open an issue to see NightOps context.</EmptyBlock></div>;
  if (poll.loading && !view) return <Loading label="Loading NightOps context…" />;
  if (poll.error && !view)
    return (
      <div className="no-root compact">
        <ErrorState error={poll.error} title="Couldn't load NightOps context" onRetry={() => void poll.refresh()} />
      </div>
    );
  if (!isIncident)
    return (
      <div className="no-root compact">
        <EmptyBlock>This issue isn't a NightOps incident.</EmptyBlock>
      </div>
    );

  return (
    <div className="no-root compact no-stack">
      {view!.investigation ? (
        <InvestigationBody view={view!} />
      ) : (
        <div className="no-row">
          <Spinner size="small" label="Investigating" />
          <span>NightOps is investigating…</span>
          <StatusLozenge status={view!.status} />
        </div>
      )}
      {view!.events && view!.events.length > 0 && (
        <div className="no-stack tight">
          <strong>Trail</strong>
          <EventTrail events={view!.events} />
        </div>
      )}
      {view!.status === 'awaiting_approval' && (
        <SectionMessage appearance="warning">Waiting for approval in the NightOps console.</SectionMessage>
      )}
      {refresh.error && (
        <SectionMessage appearance="error" title="Couldn't refresh the investigation">
          {refresh.error}
        </SectionMessage>
      )}
      {poll.error !== undefined && <span className="no-subtlest">Showing last known data; refresh failed.</span>}
      <div>
        <Button isLoading={refresh.pending} onClick={() => void refresh.run()}>
          Refresh investigation
        </Button>
      </div>
    </div>
  );
}
