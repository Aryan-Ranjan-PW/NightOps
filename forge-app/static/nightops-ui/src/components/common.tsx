import type { ReactNode } from 'react';
import Button from '@atlaskit/button/new';
import SectionMessage from '@atlaskit/section-message';
import Spinner from '@atlaskit/spinner';
import { errorMessage } from '../api/client';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="no-centered" role="status">
      <Spinner size="medium" label={label} />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ error, title = 'Something went wrong', onRetry }: { error: unknown; title?: string; onRetry?: () => void }) {
  return (
    <SectionMessage appearance="error" title={title}>
      <div className="no-stack tight">
        <span>{errorMessage(error)}</span>
        {onRetry && (
          <div>
            <Button onClick={onRetry}>Try again</Button>
          </div>
        )}
      </div>
    </SectionMessage>
  );
}

export function WarningBanner({ children }: { children: ReactNode }) {
  return <SectionMessage appearance="warning">{children}</SectionMessage>;
}

export function EmptyBlock({ children }: { children: ReactNode }) {
  return <div className="no-empty">{children}</div>;
}

export function Card({
  title,
  actions,
  children,
  attention,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  attention?: boolean;
}) {
  return (
    <section className={attention ? 'no-card attention' : 'no-card'}>
      <div className="no-card-header">
        <h2 className="no-title">{title}</h2>
        {actions && <div className="no-row">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function formatTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}
