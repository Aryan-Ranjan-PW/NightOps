import { useState } from 'react';
import Button from '@atlaskit/button/new';
import { ProgressTracker, type Stages } from '@atlaskit/progress-tracker';
import SectionMessage from '@atlaskit/section-message';
import Select from '@atlaskit/select';
import Textfield from '@atlaskit/textfield';
import { call } from '../../api/client';
import type { ChaosHint, SetupResult } from '../../api/types';
import { useAction } from '../../hooks/useAction';
import { usePolling } from '../../hooks/usePolling';
import { Card, Loading, WarningBanner } from '../../components/common';
import { SafeLink } from '../../components/SafeLink';
import { WorkerConnectForm } from './WorkerConnectForm';

const STEPS = ['Jira project', 'Confluence space', 'Seed runbooks', 'Demo Worker'];

interface Option {
  label: string;
  value: string;
}

function KeyPicker({
  id,
  label,
  options,
  loading,
  warning,
  warningText,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  options: Option[];
  loading: boolean;
  warning?: string;
  warningText: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  const selected = options.find((o) => o.value === value) ?? null;
  return (
    <div className="no-stack">
      {warning && <WarningBanner>{warningText}</WarningBanner>}
      {options.length > 0 && (
        <div className="no-field">
          <label htmlFor={id}>{label}</label>
          <Select<Option>
            inputId={id}
            options={options}
            isLoading={loading}
            value={selected}
            onChange={(o) => onChange(o?.value ?? '')}
            placeholder={`Choose a ${label.toLowerCase()}`}
            menuPortalTarget={document.body}
            styles={{ menuPortal: (base) => ({ ...base, zIndex: 9999 }) }}
          />
        </div>
      )}
      <div className="no-field">
        <label htmlFor={`${id}-typed`}>{options.length > 0 ? 'Or type a key' : `${label} key`}</label>
        <Textfield
          id={`${id}-typed`}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange((e.target as HTMLInputElement).value.toUpperCase().trim())}
        />
      </div>
    </div>
  );
}

export default function SetupWizard({
  initialStep = 0,
  onSetupSaved,
  onDone,
}: {
  initialStep?: number;
  onSetupSaved: () => void;
  onDone: (hints?: ChaosHint[]) => void;
}) {
  const [step, setStep] = useState(initialStep);
  const [projectKey, setProjectKey] = useState('');
  const [spaceKey, setSpaceKey] = useState('');
  const [seeded, setSeeded] = useState<SetupResult>();

  const projects = usePolling(() => call('listJiraProjects', {}), { enabled: false });
  const spaces = usePolling(() => call('listConfluenceSpaces', {}), { enabled: false });

  const seed = useAction(async () => {
    const res = await call('setupNightOpsDemo', {
      projectKey: projectKey || undefined,
      confluenceSpaceKey: spaceKey,
    });
    if (!res.ok) throw new Error('setup failed');
    setSeeded(res);
    onSetupSaved();
  });

  const stages: Stages = STEPS.map((label, i) => ({
    id: label,
    label,
    percentageComplete: i < step ? 100 : 0,
    status: i < step ? 'visited' : i === step ? 'current' : 'unvisited',
  }));

  const listError = (e: unknown) => (e ? 'unavailable' : undefined);

  return (
    <div className="no-root no-stack">
      <div>
        <h1 className="no-page-title">🌙 Set up NightOps</h1>
        <p className="no-subtle">Four quick steps, then you can break things and watch NightOps fix them.</p>
      </div>
      <ProgressTracker items={stages} />

      {step === 0 && (
        <Card title="1 · Pick the Jira project for incidents">
          {projects.loading ? (
            <Loading label="Loading Jira projects…" />
          ) : (
            <div className="no-stack">
              <KeyPicker
                id="project"
                label="Jira project"
                options={(projects.data?.projects ?? []).map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))}
                loading={projects.loading}
                warning={projects.data?.error ?? listError(projects.error)}
                warningText="Couldn't load your Jira projects. Type a project key instead, or leave it empty to use the default."
                value={projectKey}
                onChange={setProjectKey}
                placeholder="NOPS"
              />
              <div className="no-row">
                <Button appearance="primary" onClick={() => setStep(1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {step === 1 && (
        <Card title="2 · Pick the Confluence space for runbooks and handovers">
          {spaces.loading ? (
            <Loading label="Loading Confluence spaces…" />
          ) : (
            <div className="no-stack">
              <KeyPicker
                id="space"
                label="Confluence space"
                options={(spaces.data?.spaces ?? []).map((s) => ({ label: `${s.name} (${s.key})`, value: s.key }))}
                loading={spaces.loading}
                warning={spaces.data?.error ?? listError(spaces.error)}
                warningText="Couldn't load your Confluence spaces. Type a space key instead."
                value={spaceKey}
                onChange={setSpaceKey}
                placeholder="OPS"
              />
              <div className="no-row">
                <Button onClick={() => setStep(0)}>Back</Button>
                <Button appearance="primary" isDisabled={!spaceKey} onClick={() => setStep(2)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {step === 2 && (
        <Card title="3 · Seed demo runbooks">
          {seeded ? (
            <div className="no-stack">
              <SectionMessage appearance="success" title="Runbooks ready">
                <div className="no-stack tight">
                  <span>
                    NightOps will file incidents in <strong>{seeded.projectKey}</strong> and use these runbooks:
                  </span>
                  <ul className="no-bullets">
                    {seeded.runbookUrls.map((r) => (
                      <li key={r.title}>
                        <SafeLink href={r.url}>{r.title}</SafeLink>
                      </li>
                    ))}
                  </ul>
                  <span>
                    Handovers go under: <SafeLink href={seeded.handoverParentUrl}>Night shift handovers</SafeLink>
                  </span>
                </div>
              </SectionMessage>
              <div className="no-row">
                <Button appearance="primary" onClick={() => setStep(3)}>
                  Next
                </Button>
              </div>
            </div>
          ) : (
            <div className="no-stack">
              <p className="no-subtle" style={{ margin: 0 }}>
                NightOps will use project <strong>{projectKey || 'default'}</strong> and space <strong>{spaceKey}</strong>, and
                make sure the demo runbooks exist.
              </p>
              {seed.error && (
                <SectionMessage appearance="error" title="Setup failed">
                  {seed.error}
                </SectionMessage>
              )}
              <div className="no-row">
                <Button onClick={() => setStep(1)} isDisabled={seed.pending}>
                  Back
                </Button>
                <Button appearance="primary" isLoading={seed.pending} onClick={() => void seed.run()}>
                  Set up NightOps
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {step === 3 && (
        <Card title="4 · Connect the Demo Worker (optional)">
          <WorkerConnectForm onConnected={(hints) => onDone(hints)} onSkip={() => onDone()} />
        </Card>
      )}
    </div>
  );
}
