import { lazy, Suspense, useEffect, useState } from 'react';
import { FlagsProvider } from '@atlaskit/flag';
import SectionMessage from '@atlaskit/section-message';
import { getAppContext, MODULES, type AppContext } from './api/context';
import { USE_MOCK } from './api/client';
import { ErrorState, Loading } from './components/common';

const Console = lazy(() => import('./surfaces/console/Console'));
const IssuePanel = lazy(() => import('./surfaces/IssuePanel'));
const HandoverMacro = lazy(() => import('./surfaces/HandoverMacro'));

function Surface({ ctx }: { ctx: AppContext }) {
  switch (ctx.moduleKey) {
    case MODULES.console:
      return <Console />;
    case MODULES.issuePanel:
      return <IssuePanel issueKey={ctx.issueKey} />;
    case MODULES.handoverMacro:
      return <HandoverMacro />;
    default:
      return (
        <div className="no-root">
          <SectionMessage appearance="warning" title="Unknown NightOps module">
            NightOps doesn't have a view for module <code>{ctx.moduleKey}</code>.
          </SectionMessage>
        </div>
      );
  }
}

export default function App() {
  const [ctx, setCtx] = useState<AppContext>();
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    getAppContext().then(setCtx, setError);
  }, []);

  return (
    <FlagsProvider>
      {USE_MOCK && (
        <div className="no-subtlest" style={{ padding: '4px 16px' }}>
          Mock bridge: data is simulated in the browser.
        </div>
      )}
      {error ? (
        <div className="no-root">
          <ErrorState error={error} title="Couldn't load NightOps" onRetry={() => window.location.reload()} />
        </div>
      ) : !ctx ? (
        <Loading label="Loading NightOps…" />
      ) : (
        <Suspense fallback={<Loading label="Loading NightOps…" />}>
          <Surface ctx={ctx} />
        </Suspense>
      )}
    </FlagsProvider>
  );
}
