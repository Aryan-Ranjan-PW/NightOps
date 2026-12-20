import { USE_MOCK } from './client';

export const MODULES = {
  console: 'nightops-console',
  issuePanel: 'nightops-issue-panel',
  handoverMacro: 'nightops-handover-macro',
} as const;

export interface AppContext {
  moduleKey: string;
  issueKey?: string;
}

/** Mock mode: pick the surface with `?module=nightops-issue-panel&issueKey=NOPS-42`. */
export async function getAppContext(): Promise<AppContext> {
  if (USE_MOCK) {
    const q = new URLSearchParams(window.location.search);
    return {
      moduleKey: q.get('module') ?? MODULES.console,
      issueKey: q.get('issueKey') ?? 'NOPS-42',
    };
  }
  const { view } = await import('@forge/bridge');
  const ctx = await view.getContext();
  const ext = (ctx.extension ?? {}) as { issue?: { key?: string } };
  return { moduleKey: ctx.moduleKey, issueKey: ext.issue?.key };
}

export async function enableTheme(): Promise<void> {
  if (USE_MOCK) {
    const { setGlobalTheme } = await import('@atlaskit/tokens/set-global-theme');
    const pref = new URLSearchParams(window.location.search).get('theme');
    const colorMode = pref === 'dark' || pref === 'light' ? pref : 'auto';
    await setGlobalTheme({ colorMode });
    return;
  }
  const { view } = await import('@forge/bridge');
  await view.theme.enable();
}

/** Opens a URL in a new tab; inside Forge the iframe must go through the bridge router. */
export async function openExternal(url: string): Promise<void> {
  if (USE_MOCK) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  const { router } = await import('@forge/bridge');
  await router.open(url);
}
