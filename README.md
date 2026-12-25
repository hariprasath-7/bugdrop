# BugDrop

A lightweight, Shadow DOM-isolated bug-reporting widget that sends user reports, annotated screenshots, environment details, and console errors directly to private GitHub repositories via [bugdrop-server](https://github.com/hariprasath-7/bugdrop-server).

## Packages

- `@bugdrop-js/core` — Framework-independent SDK (API client, diagnostics ring buffer, `modern-screenshot` + `getDisplayMedia` capture, resize/compression, canvas annotation engine).
- `@bugdrop-js/react` — SSR-safe React 18+ / Next.js (`'use client'`) widget with floating button, `Alt+Shift+B` shortcut, area selector, and built-in annotation editor (box, arrow, draw, blur/redact, text, crop).
- `examples/vite-react` — Interactive Vite + React demo app.

## Install

```bash
npm install @bugdrop-js/react
```

*(Until the `@bugdrop` npm organization is published, you can build locally or install from the workspace.)*

## Quick Start

```tsx
import { BugDrop } from '@bugdrop-js/react';

export function App() {
  return (
    <>
      <BugDrop
        endpoint="https://your-bugdrop-server.vercel.app"
        projectKey="my-web-app"
        position="left"
        theme="auto"
      />
      <YourApp />
    </>
  );
}
```

## Privacy & Security

- GitHub App credentials stay exclusively on `bugdrop-server`.
- By default, the API returns only `{ id, status: "created" }` — neither the private GitHub issue URL nor issue number is exposed to reporters.
- Screenshot blur/redact lets users obscure sensitive information before submitting.

## Development

```bash
npm install
npm run build
npm run typecheck
npm test
npm run dev:example
```

## Publishing a Release

1. Create the `@bugdrop-js` organization on npmjs.com (or update the scope in both package manifests).
2. Add an `NPM_TOKEN` repository secret in GitHub Settings → Secrets and variables → Actions (with publish permission for `@bugdrop-js/core` and `@bugdrop-js/react`).
3. Bump versions in `packages/core/package.json` and `packages/react/package.json`, commit, and push a tag:
   ```bash
   git tag v0.1.0
   git push origin v0.1.0
   ```

## Companion Server

Deploy [`bugdrop-server`](https://github.com/hariprasath-7/bugdrop-server) to Vercel (zero-config Hono support) or self-host via the included `Dockerfile`.
