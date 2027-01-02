# @bugdrop-js/core

Framework-independent core SDK for [BugDrop](https://github.com/hariprasath-7/bugdrop) — send bug reports, compressed & annotated screenshots, environment details, and console errors to private GitHub repositories via [`bugdrop-server`](https://github.com/hariprasath-7/bugdrop-server).

## Install

```bash
npm install @bugdrop-js/core
```

*(For React / Next.js apps, install [`@bugdrop-js/react`](https://www.npmjs.com/package/@bugdrop-js/react) instead — it bundles this core SDK automatically.)*

## Usage

```ts
import {
  BugDropClient,
  ConsoleErrorBuffer,
  captureDomScreenshot,
  collectEnvironmentInfo,
} from '@bugdrop-js/core';

const errors = new ConsoleErrorBuffer(30);
const uninstall = errors.install();

const client = new BugDropClient({
  endpoint: 'https://your-bugdrop-server.vercel.app',
  projectKey: 'my-web-app',
});

const screenshot = await captureDomScreenshot();

const result = await client.submitReport({
  title: 'Checkout button unresponsive',
  description: 'Clicking Pay does nothing on Safari.',
  category: 'bug',
  severity: 'high',
  environment: collectEnvironmentInfo(),
  consoleErrors: errors.getEntries(),
  screenshots: [screenshot],
});

console.log(result); // { id: 'bd-a1b2c3d4', status: 'created' }
uninstall();
```

## Exports

- **Client:** `BugDropClient` (incl. `reportError()`), `BugDropApiError`, `extractValidationErrorFields`, `formatBugDropValidationError`
- **Diagnostics:** `collectEnvironmentInfo`, `ConsoleErrorBuffer`, `NetworkErrorBuffer`, `BreadcrumbBuffer`, `redactUrl`, `matchesExcludePath`
- **Screenshots:** `captureDomScreenshot`, `captureScreenScreenshot`, `formatScreenCaptureError`, `cropScreenshot`, `fileToScreenshot`, `dataUrlToScreenshot`, `compressCanvasToScreenshot`
- **Multi-page Drafts & Context:** `saveDraft`, `loadDraft`, `clearDraft`, `purgeStaleDrafts`, `createDraftId`, `hydrateDraftScreenshots`, `dehydrateScreenshots`, `attachScreenshotContext`, `buildScreenshotContextMetadata`, `resolveMaxScreenshots`
- **Annotations:** `renderAnnotationsOnCanvas`, `flattenAnnotationsToScreenshot`, `normalizeRect`
- **Styles:** `BUGDROP_SHADOW_CSS`
- **Constants & Types:** `BUGDROP_CONSTANTS` (`MAX_SCREENSHOTS: 6`, `MAX_IMAGE_WIDTH: 1440`, `MAX_IMAGE_BYTES: 2 MB`), `BUGDROP_DRAFT_TTL_MS` (24h), plus all TypeScript interfaces.

## Multi-Page Capture & Draft Persistence (`@bugdrop-js/core@0.4.0+`)

BugDrop supports capturing screenshots across multiple pages (Home → Dashboard, etc.) in a single report:

- **Draft storage:** `saveDraft` / `loadDraft` / `clearDraft` store tab-scoped metadata in `sessionStorage` and screenshot `Blob`s in `IndexedDB` (with an in-memory fallback for restricted environments). Call `purgeStaleDrafts` on init to clean up records older than `BUGDROP_DRAFT_TTL_MS` (24 hours).
- **Per-screenshot context:** `attachScreenshotContext` records `capturedAt`, redacted `pageUrl`, `pagePath`, optional `caption`, and `stepIndex`. `BugDropClient.submitReport()` automatically calls `buildScreenshotContextMetadata()` to pack those details into compact, truncated JSON in `metadata.screenshotContext` (up to `4000` chars on `bugdrop-server`, which renders `caption`, `pagePath`, and `capturedAt` beneath each screenshot and omits it from `Custom Metadata`).
- **Configurable limit:** `resolveMaxScreenshots(limit)` defaults to `BUGDROP_CONSTANTS.MAX_SCREENSHOTS` (`6`) and clamps custom values to `1–20`.

## Full Documentation

See **[bugdrop-dashboard.vercel.app](https://bugdrop-dashboard.vercel.app)**, **[github.com/hariprasath-7/bugdrop](https://github.com/hariprasath-7/bugdrop#readme)**, and **[bugdrop-server](https://github.com/hariprasath-7/bugdrop-server)**.

## License

MIT © Hariprasath
