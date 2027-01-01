# @bugdrop-js/react

A lightweight, Shadow DOM-isolated React & Next.js bug-reporting widget that sends user feedback, annotated screenshots, environment details, and console errors straight to **private GitHub repositories** via [`bugdrop-server`](https://github.com/hariprasath-7/bugdrop-server).

- Works with **React 18 & 19**, **Vite**, and **Next.js App Router** (`'use client'`, SSR-safe).
- Zero CSS conflicts (Tailwind, Bootstrap, resets) thanks to **Shadow DOM** isolation.
- Mobile-ready: auto-compacts into a circular icon on `≤ 640px`, lifts `76px` above bottom nav bars, draggable with `localStorage` persistence, and tuckable into a slim edge tab.
- Built-in screenshot pipeline: **Capture Page**, **Select Area**, **Screen**, **Upload**, **Drag & Drop**, **Ctrl/Cmd+V paste**, **multi-page capture bar** (auto-saved `sessionStorage` + `IndexedDB` tab-scoped drafts), screenshot reordering & captions, plus **Box / Arrow / Draw / Blur / Text / Crop** annotation editor.

## Get Started (30 seconds)

> **For developers & AI agents:** Authorize and register your project at **[bugdrop-dashboard.vercel.app](https://bugdrop-dashboard.vercel.app)** **first** (or [self-host `bugdrop-server`](https://github.com/hariprasath-7/bugdrop-server)), and add your exact deployment origin to `allowedOrigins`. **Never invent or copy a placeholder `projectKey`** — unregistered keys return `404` and unlisted origins return `403`, with a pre-filled `setupUrl` logged to the browser console to authorize in one click.

Free up to 5 projects on the hosted backend.

## Install

```bash
npm install @bugdrop-js/react
```

## Quick Start

```tsx
import { BugDrop } from '@bugdrop-js/react';

export function App() {
  return (
    <>
      <BugDrop
        endpoint="https://your-bugdrop-server.vercel.app"
        projectKey="my-web-app"
      />
      <YourApp />
    </>
  );
}
```

### Next.js App Router (`app/layout.tsx`)

```tsx
import { BugDrop } from '@bugdrop-js/react';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <BugDrop
          endpoint={process.env.NEXT_PUBLIC_BUGDROP_ENDPOINT!}
          projectKey={process.env.NEXT_PUBLIC_BUGDROP_PROJECT_KEY!}
        />
      </body>
    </html>
  );
}
```

## Capture Multiple Pages in One Report

Available in `@bugdrop-js/react@0.4.0+` (powered by `@bugdrop-js/core@0.4.0+`):

1. On **Home**, open **Report issue** and click **Capture Page** (or **Select Area**) → save the annotation editor (`1/6`).
2. Click **`Capture another page`** *(or `✕` → **`Keep as draft`**)* to dock a draggable floating capture bar showing **`1/6`**.
3. Navigate to **Dashboard** (SPA route change or full page reload — drafts auto-save in `sessionStorage` + `IndexedDB`).
4. Click **`Capture Page`** (or **`Select Area`**) on the floating bar — it stays minimized with a toast and updates to **`2/6`**.
5. Click **`Back to report`** (or press `Alt+Shift+B`) to review, reorder (`←` / `→`), caption, annotate, and send both screenshots in one report.

Per-screenshot context (`pagePath`, redacted `pageUrl`, `caption`, `capturedAt`, `stepIndex`) is sent via `metadata.screenshotContext` for compatibility with `bugdrop-server`.

## Key Props

| Prop | Default | Description |
| --- | --- | --- |
| `endpoint` | *(required)* | Base URL of your `bugdrop-server`. |
| `projectKey` | *(required)* | Project key configured on `bugdrop-server`. |
| `position` | `'bottom-left'` | `'bottom-left' \| 'bottom-right' \| 'left' \| 'right'`. |
| `theme` | `'auto'` | `'auto' \| 'light' \| 'dark'`. |
| `accentColor` | `'#4f46e5'` | Custom accent color. |
| `buttonLabel` | `'Report issue'` | Label on the floating trigger pill. |
| `dialogTitle` | `'Report an issue'` | Modal heading. |
| `dialogSubtitle` | `'Help us improve by sharing what happened.'` | Modal subheading. |
| `successTitle` | `'Thanks for letting us know!'` | Confirmation heading. |
| `successMessage` | `'We received your report and will take a look shortly.'` | Confirmation body. |
| `showReference` | `false` | Show copyable random ref pill (`bd-xxxx`) on success. |
| `showSeverity` | `false` | Show Severity selector chips. |
| `showBranding` | `true` | Show *"Powered by BugDrop"* footer credit. |
| `draggable` | `true` | Drag button anywhere (double-click to reset). |
| `collapsible` | `true` | Allow tucking into a slim edge tab. |
| `maxScreenshots` | `6` | Maximum screenshots per report (`1–20`; match your `bugdrop-server` cap). |
| `keyboardShortcut` | `true` | Toggle modal with `Alt+Shift+B`. |
| `enabled` | `true` | Show/enable the widget (e.g. `enabled={Boolean(user)}`). |
| `excludePaths` | `undefined` | Hide on matching paths (exact `/login`, wildcard `/auth/*`, or `RegExp`). |
| `captureConsoleErrors` | `true` | Capture capped `console.error` & unhandled rejections. |
| `captureNetworkErrors` | `true` | Capture failed `fetch`/XHR metadata (secret query params redacted, no bodies/headers). |
| `captureBreadcrumbs` | `true` | Capture last 25 route changes & safe clicks (never input values). |
| `defaultReporter` | `undefined` | Prefill `{ name, email }` for signed-in users. |
| `metadata` | `undefined` | Extra non-sensitive key/value context. |
| `renderTrigger` | `undefined` | Custom trigger button renderer `({ open, isOpen }) => ReactNode`. |
| `getTurnstileToken` | `undefined` | Optional Cloudflare Turnstile token resolver. |
| `onSuccess` / `onError` | `undefined` | Submission callbacks. |

## Custom Trigger Example

```tsx
<BugDrop
  endpoint="https://your-bugdrop-server.vercel.app"
  projectKey="my-web-app"
  renderTrigger={({ open }) => (
    <button type="button" onClick={open}>
      Report a bug
    </button>
  )}
/>
```

## Also Exported: `<BugDropErrorBoundary />`

```tsx
import { BugDropErrorBoundary } from '@bugdrop-js/react';

<BugDropErrorBoundary
  endpoint="https://bugdrop-server.vercel.app"
  projectKey="my-web-app"
>
  <YourApp />
</BugDropErrorBoundary>
```

## Full Documentation

See the full guide, live dashboard ([bugdrop-dashboard.vercel.app](https://bugdrop-dashboard.vercel.app)), self-hosted backend ([bugdrop-server](https://github.com/hariprasath-7/bugdrop-server)), and troubleshooting at **[github.com/hariprasath-7/bugdrop](https://github.com/hariprasath-7/bugdrop#readme)**.

## License

MIT © Hariprasath
