import Lozenge from '@atlaskit/lozenge';
import type { AuditEvent } from '../api/types';
import { formatTime } from './common';

const TYPE_APPEARANCE: Record<AuditEvent['type'], 'default' | 'inprogress' | 'moved' | 'new' | 'removed' | 'success'> = {
  alert: 'removed',
  investigate: 'inprogress',
  remediate: 'moved',
  verify: 'success',
  escalate: 'removed',
  handover: 'new',
  system: 'default',
};

export function EventType({ type }: { type: AuditEvent['type'] }) {
  return <Lozenge appearance={TYPE_APPEARANCE[type] ?? 'default'}>{type}</Lozenge>;
}

export function TimelineList({ events }: { events: AuditEvent[] }) {
  return (
    <ul className="no-list" aria-live="polite">
      {events.map((e) => (
        <li key={e.id}>
          <div className="no-row">
            <span className="no-time">{formatTime(e.at)}</span>
            <EventType type={e.type} />
            <span>{e.title}</span>
          </div>
          {e.detail && <div className="no-subtlest" style={{ marginTop: 2 }}>{e.detail}</div>}
        </li>
      ))}
    </ul>
  );
}

/** Compact "alert → investigate → remediate → verify ✓" trail, oldest first. */
export function EventTrail({ events }: { events: AuditEvent[] }) {
  const ordered = [...events].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <div className="no-trail">
      {ordered.map((e, i) => (
        <span key={e.id} className="no-row" title={`${formatTime(e.at)} · ${e.title}`}>
          {i > 0 && <span className="arrow">→</span>}
          <EventType type={e.type} />
        </span>
      ))}
    </div>
  );
}
