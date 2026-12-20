# NightOps Custom UI (Aryan)

Vite + React 18 + TypeScript + Atlaskit + `@forge/bridge`. One bundle serves all three modules and routes on `view.getContext().moduleKey`:

| moduleKey | Surface |
|---|---|
| `nightops-console` (jira:globalPage) | Night Console: setup wizard, demo controls, forecast, approvals, incidents, timeline, handover |
| `nightops-issue-panel` (jira:issuePanel) | Investigation view for a NightOps incident issue |
| `nightops-handover-macro` (Confluence macro) | Latest morning handover |

**Integration doc (resolvers, site URL, golden path):** [../../../docs/FE_INTEGRATION.md](../../../docs/FE_INTEGRATION.md)
**Types:** [`contract/types.ts`](contract/types.ts) (source of truth, mirrors API contract v1.2) · **API:** [../../../docs/API_CONTRACT.md](../../../docs/API_CONTRACT.md)

## Commands

Run from this folder:

```sh
npm ci                # install (build/ and node_modules/ are gitignored)
npm run dev           # Vite on :3000 with the in-browser mock bridge (no Forge needed)
npm run dev:live      # Vite on :3000 against the real bridge; use with `forge tunnel`
npm run typecheck     # tsc --noEmit
npm run build         # tsc --noEmit && vite build -> build/index.html (relative ./assets paths)
npm run build:mock    # mock-enabled build, for static previews only; never deploy it
```

From `forge-app/`: `npm run build:ui` runs `npm run build` here. Deploy goes through Krish (deploy etiquette).

## Mock bridge (`npm run dev`)

`.env.mock` sets `VITE_MOCK_BRIDGE=true`. `src/mocks/bridge.ts` implements all 17 resolvers in memory, using the same names and shapes as production, with the scripted scenarios:
- worker-down: L1 auto-fix to resolved
- bad-deploy: L2 awaiting approval, then resolved or escalated
- unknown: L4 escalated

Production builds never include it: `USE_MOCK` is a compile-time constant, so the mock import is tree-shaken.

Query params:

| Param | Effect |
|---|---|
| `?module=nightops-issue-panel` / `nightops-handover-macro` | Pick the surface (default: console) |
| `?issueKey=NOPS-42` | Issue panel key. NOPS-42/43/44 auto-start the L1/L2/L4 scenario; any other key shows "not a NightOps incident" |
| `?setup=done` | Skip the setup wizard (simulated mode) |
| `?seed=demo` / `?seed=none` | Pre-seed a finished night (the macro defaults to `demo`) |
| `?fail=<resolver>` | That resolver returns `{ error }` (hard error) |
| `?throw=<resolver>` | That resolver throws (like a sanitised backend throw) |
| `?warn=lists` | `listJiraProjects` and `listConfluenceSpaces` return a warning with no data (typed-key fallback) |
| `?latency=<ms>` | Simulated resolver latency |
| `?theme=dark` / `light` | Colour mode (Forge uses `view.theme.enable()`) |

## Layout

```
src/
  api/        client.ts (invoke wrapper and error rules), context.ts (module/theme/router), types.ts (resolver map)
  mocks/      bridge.ts (dev only)
  hooks/      usePolling (non-overlapping, pauses when hidden), useAction
  components/ badges, SafeLink, TimelineList, HandoverSummary, common states
  surfaces/   console/ (Console, SetupWizard, panels, WorkerConnectForm), IssuePanel, HandoverMacro
```

## Behaviour notes

- Polling: console every 3s, setup every 10s, issue panel every 4s until resolved or escalated. It refreshes straight after each action.
- Errors: `{ error }` with no data is a hard error and shows an error state. `{ error }` with data, such as the list resolvers, shows a warning and keeps the data. A thrown resolver shows a generic message.
- An empty forecast or handover is detected with `ok === false`.
- Placeholder URLs that start with `#` render as plain text instead of links.
- Chaos button labels come from the `connectDemoWorker` `chaosHints`; otherwise defaults are used. If no Worker is connected, the buttons call `simulateIncident` and are labelled "(simulated)".
