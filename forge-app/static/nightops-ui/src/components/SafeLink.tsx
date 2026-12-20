import type { ReactNode } from 'react';
import Tooltip from '@atlaskit/tooltip';
import { openExternal } from '../api/context';

/** Backend stubs return `#…` placeholder URLs; those render as neutral, non-clickable text. */
export function isPlaceholderUrl(href?: string): boolean {
  return !href || href.trim() === '' || href.trim().startsWith('#');
}

export function SafeLink({ href, children }: { href?: string; children: ReactNode }) {
  if (isPlaceholderUrl(href)) {
    return (
      <Tooltip content="Link available once the page is published">
        <span className="no-link placeholder">{children}</span>
      </Tooltip>
    );
  }
  return (
    <a
      className="no-link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        e.preventDefault();
        void openExternal(href!);
      }}
    >
      {children} ↗
    </a>
  );
}
