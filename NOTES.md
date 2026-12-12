# T3 Code custom frontend: research notes (2026-12-12)

Source: pingdotgg/t3code PRs #51214 (feature, Dec 8), #51848 (reload fix), #51722 (command palette).
Upstream docs: docs/user/custom-frontends.md, docs/internals/04_environment-auth.md.

- The desktop app (Electron) can replace its bundled web UI with a Vite dev server URL or a build folder.
- Pick it with View → Use Custom Frontend… or the command palette entry "Custom frontend". Restore with View → Restore Bundled Frontend.
- The backend, agents, sign-ins and connections keep running. Only the renderer reloads.
- The frontend is served at `t3code://app`. Only GET/HEAD are served. `/api`, `/oauth`, `/.well-known`, `/ws`, `/mcp` are not proxied.
- Vite servers sign every response with a per-checkout ML-DSA-44 key (`~/.t3/frontend-keys`). Assets over 64 MiB are rejected.
- The backend address and token come from `window.desktopBridge`. Leave `VITE_HTTP_URL` / `VITE_WS_URL` unset.
- `@t3tools/contracts` and `@t3tools/web` are private packages. No stable public API: fork at the tag matching the installed version.
