import type { HandoverOutcome, HandoverView } from '../api/types';
import { LevelBadge, OutcomeBadge, SimulatedTag, StatusLozenge } from './badges';
import { EmptyBlock, formatDateTime } from './common';
import { SafeLink } from './SafeLink';

const STAT_ORDER: { outcome: HandoverOutcome; label: string }[] = [
  { outcome: 'auto_fixed', label: 'Auto-fixed' },
  { outcome: 'approved', label: 'Approved' },
  { outcome: 'escalated', label: 'Escalated' },
  { outcome: 'pending', label: 'Pending' },
];

export function handoverStats(h: HandoverView) {
  const counts: Record<HandoverOutcome, number> = { auto_fixed: 0, approved: 0, escalated: 0, pending: 0, other: 0 };
  for (const i of h.incidents) counts[i.outcome in counts ? i.outcome : 'other']++;
  return { total: h.incidentCount ?? h.incidents.length, counts };
}

/** Shared by the Console handover card and the Confluence macro. */
export function HandoverSummary({ handover, emptyText }: { handover: HandoverView; emptyText: string }) {
  if (handover.ok === false) return <EmptyBlock>{emptyText}</EmptyBlock>;
  const { total, counts } = handoverStats(handover);
  return (
    <div className="no-stack">
      <div className="no-row between">
        <span className="no-subtle">Closed {formatDateTime(handover.closedAt) || 'tonight'}</span>
        <div className="no-row">
          <SafeLink href={handover.confluencePageUrl}>Open in Confluence</SafeLink>
          {handover.jiraFilterUrl !== undefined && <SafeLink href={handover.jiraFilterUrl}>Jira filter</SafeLink>}
        </div>
      </div>
      <div className="no-row">
        <div className="no-stat">
          <strong>{total}</strong>
          <span className="no-subtlest">Total</span>
        </div>
        {STAT_ORDER.map((s) => (
          <div className="no-stat" key={s.outcome}>
            <strong>{counts[s.outcome]}</strong>
            <span className="no-subtlest">{s.label}</span>
          </div>
        ))}
      </div>
      {handover.incidents.length === 0 ? (
        <EmptyBlock>Quiet night: no incidents.</EmptyBlock>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="no-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Service</th>
                <th>Title</th>
                <th>Level</th>
                <th>Outcome</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {handover.incidents.map((i) => (
                <tr key={i.id}>
                  <td className="no-mono">{i.jiraKey ?? '—'}</td>
                  <td>{i.service}</td>
                  <td>{i.title}</td>
                  <td>
                    <LevelBadge level={i.level} />
                  </td>
                  <td>
                    <div className="no-row">
                      <OutcomeBadge outcome={i.outcome} />
                      <SimulatedTag mode={i.remediationMode} />
                    </div>
                  </td>
                  <td>
                    <StatusLozenge status={i.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
