# @bugdrop-js/vanilla

Zero-framework BugDrop widget for **plain HTML, Vue, Svelte, Angular, WordPress, Webflow, Shopify**, or any website — with full feature parity with `@bugdrop-js/react` inside an isolated **Shadow DOM**.

> **For developers & AI agents:** Authorize and register your project at **[bugdrop-dashboard.vercel.app](https://bugdrop-dashboard.vercel.app)** **first** (or [self-host `bugdrop-server`](https://github.com/hariprasath-7/bugdrop-server)), and add your exact deployment origin to `allowedOrigins`. **Never invent or copy a placeholder `projectKey`** — unregistered keys return `404` and unlisted origins return `403`, with a pre-filled `setupUrl` logged to the browser console to authorize in one click.

Free up to 5 projects on the hosted backend.

## Option 1: Single `<script>` Tag (Zero Build Tools)

Paste this right before `</body>`:

```html
<script
  src="https://unpkg.com/@bugdrop-js/vanilla/dist/bugdrop.global.js"
  data-endpoint="https://your-bugdrop-server.vercel.app"
  data-project-key="my-web-app"
  data-position="bottom-left"
  data-theme="auto"
></script>
```

### Supported `data-*` Attributes

| Attribute | Default | Description |
| --- | --- | --- |
| `data-endpoint` | *(required)* | Base URL of your `bugdrop-server`. |
| `data-project-key` | *(required)* | Project key configured on `bugdrop-server`. |
| `data-position` | `bottom-left` | `bottom-left`, `bottom-right`, `left`, or `right`. |
| `data-theme` | `auto` | `auto`, `light`, or `dark`. |
| `data-accent-color` | `#4f46e5` | Primary CSS accent color. |
| `data-button-label` | `Report issue` | Floating pill text. |
| `data-dialog-title` | `Report an issue` | Modal heading. |
| `data-dialog-subtitle` | `Help us improve by sharing what happened.` | Modal subheading. |
| `data-show-severity` | `false` | Set `"true"` to display Severity chips. |
| `data-show-reference` | `false` | Set `"true"` to show copyable `Ref bd-xxxx` pill on success. |
| `data-show-branding` | `true` | Set `"false"` to hide *"Powered by BugDrop"*. |
| `data-draggable` | `true` | Set `"false"` to disable dragging. |
| `data-collapsible` | `true` | Set `"false"` to disable edge-tab tucking. |
| `data-max-screenshots` | `6` | Maximum screenshots per report (`1–20`; match your `bugdrop-server` cap). |
| `data-keyboard-shortcut` | `true` | Set `"false"` to disable `Alt+Shift+B`. |
| `data-enabled` | `true` | Set `"false"` to disable the widget. |
| `data-exclude-paths` | `undefined` | Comma-separated routes to hide on (e.g. `"/login,/auth/*"`). |
| `data-capture-network-errors` | `true` | Set `"false"` to disable failed `fetch`/XHR capture. |
| `data-capture-breadcrumbs` | `true` | Set `"false"` to disable route/click breadcrumbs. |

You can also call `window.BugDrop.initBugDrop({ ... })` programmatically.

## Option 2: NPM Package (Vue, Svelte, Angular, Vite, etc.)

```bash
npm install @bugdrop-js/vanilla
```

```ts
import { initBugDrop } from '@bugdrop-js/vanilla';

const bugdrop = initBugDrop({
  endpoint: 'https://your-bugdrop-server.vercel.app',
  projectKey: 'my-web-app',
  position: 'bottom-right',
  theme: 'auto',
});

// Programmatic control:
// bugdrop.open();
// bugdrop.close();
// await bugdrop.reportError(err, { severity: 'high' });
// bugdrop.destroy();
```

## Capture Multiple Pages in One Report

Available in `@bugdrop-js/vanilla@0.3.0+` (powered by `@bugdrop-js/core@0.4.0+`):

1. On **Home**, open **Report issue** and click **Capture Page** (or **Select Area**) → save the annotation editor (`1/6`).
2. Click **`Capture another page`** *(or `✕` → **`Keep as draft`**)* to dock a draggable floating capture bar showing **`1/6`**.
3. Navigate to **Dashboard** (works across SPA routes and full page reloads via `sessionStorage` + `IndexedDB` draft persistence).
4. Click **`Capture Page`** (or **`Select Area`**) on the floating bar — it stays minimized with a toast and updates to **`2/6`**.
5. Click **`Back to report`** (or press `Alt+Shift+B`) to reorder (`←` / `→`), caption, annotate, and send both screenshots in one report.

Per-screenshot context (`pagePath`, redacted `pageUrl`, `caption`, `capturedAt`, `stepIndex`) is sent via `metadata.screenshotContext` for compatibility with `bugdrop-server`.

## Full Documentation

See **[bugdrop-dashboard.vercel.app](https://bugdrop-dashboard.vercel.app)**, **[github.com/hariprasath-7/bugdrop](https://github.com/hariprasath-7/bugdrop#readme)**, and **[bugdrop-server](https://github.com/hariprasath-7/bugdrop-server)**.

## License

MIT © Hariprasath
