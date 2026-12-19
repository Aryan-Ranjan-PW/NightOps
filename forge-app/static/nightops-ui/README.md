# NightOps Custom UI (Aryan)

Own this folder entirely: Vite + React + Atlaskit + `@forge/bridge`. Output **`build/`** (gitignored).

**Integration doc (resolvers, site URL, golden path):** [../../../docs/FE_INTEGRATION.md](../../../docs/FE_INTEGRATION.md)  
**Types:** [`contract/types.ts`](contract/types.ts) · **API:** [../../../docs/API_CONTRACT.md](../../../docs/API_CONTRACT.md)

- **Manifest:** `resources.main.path` → `static/nightops-ui/build`
- **Tunnel:** `tunnel.port: 3000` — Vite on 3000 + `forge tunnel` (your env only)
- **Deploy:** `cd forge-app && npm run deploy` (coordinate with Krish per deploy etiquette)
- **Mocks:** same resolver names as `invoke()`; see FE_INTEGRATION §4

Replace stub `package.json` / `stub/` when you scaffold Vite. Backend never imports this tree.