import { call } from '../api/client';
import { ErrorState, Loading } from '../components/common';
import { HandoverSummary } from '../components/HandoverSummary';
import { usePolling } from '../hooks/usePolling';

export default function HandoverMacro() {
  const handover = usePolling(() => call('getHandover', {}), { enabled: false });

  return (
    <div className="no-root compact no-stack tight">
      <h2 className="no-title">🌙 NightOps handover</h2>
      {handover.loading && !handover.data ? (
        <Loading label="Loading handover…" />
      ) : handover.error && !handover.data ? (
        <ErrorState error={handover.error} title="Couldn't load the handover" onRetry={() => void handover.refresh()} />
      ) : handover.data ? (
        <HandoverSummary
          handover={handover.data}
          emptyText="No handover yet. Close the night shift from the Night Console."
        />
      ) : null}
    </div>
  );
}
