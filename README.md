# BugDrop

**[Open the BugDrop Dashboard → https://bugdrop-dashboard.vercel.app](https://bugdrop-dashboard.vercel.app)** — sign in with GitHub, register your project, and copy your snippet in 30 seconds. **100% free.**

A lightweight, Shadow DOM-isolated bug-reporting widget that sends user feedback, annotated screenshots, environment details, console errors, failed network requests, and safe user breadcrumbs straight to **private GitHub repositories** via [`bugdrop-server`](https://github.com/hariprasath-7/bugdrop-server).

No personal GitHub tokens in your frontend. No WhatsApp → copy → paste → GitHub loop.

## Live Links

| Resource | URL |
| --- | --- |
| **Dashboard (Hosted)** | https://bugdrop-dashboard.vercel.app |
| **Backend API (`bugdrop-server`)** | https://bugdrop-server.vercel.app/health |
| **React / Next.js package** | https://www.npmjs.com/package/@bugdrop-js/react |
| **Vanilla / HTML `<script>` package** | https://www.npmjs.com/package/@bugdrop-js/vanilla |
| **Core SDK** | https://www.npmjs.com/package/@bugdrop-js/core |
| **CDN `<script>` bundle** | `https://unpkg.com/@bugdrop-js/vanilla/dist/bugdrop.global.js` |
| **Dashboard Repo** | https://github.com/hariprasath-7/bugdrop-dashboard- |
| **Server Repo** | https://github.com/hariprasath-7/bugdrop-server |

---

## Packages

| Package | Purpose |
| --- | --- |
| [`@bugdrop-js/react`](./packages/react) | SSR-safe React 18+ / Next.js (`'use client'`) widget with floating button, area selector, annotation editor, and accessible modal. |
| [`@bugdrop-js/vanilla`](./packages/vanilla) | Zero-framework widget for plain HTML (`<script>` CDN tag), Vue, Svelte, Angular, WordPress, and Webflow. |
| [`@bugdrop-js/core`](./packages/core) | Framework-independent SDK: API client, diagnostics ring buffer, screenshot capture & compression, canvas annotation engine, and Shadow DOM CSS. |
| `examples/vite-react` | Interactive React + Vite playground. |
| `examples/vanilla-html` | Zero-build plain HTML `<script>` demo. |

---

## Get Started in 30 Seconds (Hosted)

> **Important (for developers & AI coding agents):** Always authorize and register the project through the **[BugDrop Dashboard](https://bugdrop-dashboard.vercel.app)** **before** mounting the widget. **Never invent or copy a placeholder `projectKey`** (like `my-web-app` or a guessed repo name) — unregistered keys return HTTP `404` (`Unknown projectKey`), and unlisted domains return HTTP `403`. Both responses include a pre-filled `setupUrl` (logged to the browser console via `console.warn`) that opens the Dashboard to authorize the project or origin in one click.

No backend deployment required to try BugDrop:

1. Open the **[BugDrop Dashboard](https://bugdrop-dashboard.vercel.app)** and click **Continue with GitHub**.
2. Install the **BugDrop1** GitHub App on any private (or public) repository.
3. Click **+ New Project** (repo homepage URLs auto-fill `allowedOrigins`), copy your snippet for **React / Next.js**, **HTML `<script>`**, or **Vanilla JS** — or click **Copy AI Setup Prompt** and paste it into your editor.
4. Click **Send Test Issue** on your project page to verify reports land in your GitHub repo immediately.

> **Free tier:** up to **5 projects** on the hosted backend (`https://bugdrop-server.vercel.app`). Need unlimited projects or full data control? [Self-host `bugdrop-server`](#setting-up-the-backend-bugdrop-server).

---

## Quick Start (React / Vite)

### 1. Install

```bash
npm install @bugdrop-js/react
```

### 2. Mount `<BugDrop />` once at the root of your app

```tsx
import { BugDrop } from '@bugdrop-js/react';

export default function App() {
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

### Next.js (App Router)

Drop `<BugDrop />` inside `app/layout.tsx` (the package includes `'use client'` and is SSR-safe):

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

> **Tip:** Copy your exact `endpoint` and `projectKey` from the [BugDrop Dashboard](https://bugdrop-dashboard.vercel.app) — or put them in environment variables (`VITE_BUGDROP_ENDPOINT` / `NEXT_PUBLIC_BUGDROP_ENDPOINT`). Neither value is a secret; security is enforced on `bugdrop-server` via origin allowlists, rate limiting, and optional Turnstile.

---

## Quick Start (HTML / Vanilla JS / Vue / Svelte / WordPress)

### Option A — One `<script>` tag (zero build step)

```html
<script
  src="https://unpkg.com/@bugdrop-js/vanilla/dist/bugdrop.global.js"
  data-endpoint="https://your-bugdrop-server.vercel.app"
  data-project-key="my-web-app"
  data-position="bottom-left"
  data-theme="auto"
  defer
></script>
```

### Option B — npm package (`initBugDrop`)

```bash
npm install @bugdrop-js/vanilla
```

```ts
import { initBugDrop } from '@bugdrop-js/vanilla';

const bugdrop = initBugDrop({
  endpoint: 'https://your-bugdrop-server.vercel.app',
  projectKey: 'my-web-app',
  position: 'bottom-left',
  theme: 'auto',
});

// Optional programmatic control:
// bugdrop.open();
// bugdrop.close();
// bugdrop.destroy();
```

See [`packages/vanilla/README.md`](./packages/vanilla/README.md) for all `data-*` attributes and options.

---

## Capture Multiple Pages in One Report

Need a screenshot from **Home** *and* another from **Dashboard** in the **same report**? (Requires `@bugdrop-js/react@0.4.0+`, `@bugdrop-js/vanilla@0.3.0+`, and `@bugdrop-js/core@0.4.0+`.)

1. On **Home**, click **Report issue** → click **Capture Page** (or **Select Area**) and save the annotation editor if it opens (`1/6`).
2. Click **`Capture another page`** inside the Screenshots box *(or click `✕` → **`Keep as draft`**)*. The modal minimizes into a draggable floating capture bar showing **`1/6`**.
3. Navigate to **Dashboard** (works for both SPA route changes and full page reloads — drafts auto-save via `sessionStorage` + `IndexedDB` with 24-hour cleanup).
4. Click **`Capture Page`** (or **`Select Area`**) right on the floating capture bar. The bar stays minimized with a flash/toast and updates to **`2/6`**.
5. Click **`Back to report`** (or press `Alt+Shift+B`) to reopen the report with both screenshots (`#1 /` and `#2 /dashboard`), reorder them (`←` / `→`), add optional captions, annotate, and click **Send report**.

> **Still seeing `Screenshots (1/3)` or no `Capture another page` button?** Upgrade your app:
> `npm install @bugdrop-js/react@0.4.0` (or `npm install @bugdrop-js/vanilla@0.3.0`).
> Each screenshot's redacted `pagePath`, `pageUrl`, `caption`, `capturedAt`, and `stepIndex` are sent via `metadata.screenshotContext` (up to `4000` characters on `bugdrop-server`, which renders `caption`, `pagePath`, and `capturedAt` cleanly under each screenshot and omits it from `Custom Metadata`).

---

## Features Built In

- **Non-intrusive floating button**
  - Frosted pill (`bottom-left` by default) isolated in **Shadow DOM** so Tailwind, Bootstrap, or CSS resets never break it.
  - **Auto-compact on mobile (`≤ 640px`)**: shrinks to a small circular icon button and lifts `76px` above the bottom safe area so mobile nav/progress bars stay clear.
  - **Draggable**: users can drag it anywhere out of the way (position saved in `localStorage`; double-click resets to the default corner).
  - **Collapsible edge tab**: click the tuck chevron (`‹`/`›`) to collapse into a slim edge handle at the same height on the nearest side.
  - **Keyboard shortcut**: press **`Alt + Shift + B`** to open/close from anywhere.
- **Screenshots & annotation editor**
  - Up to **6 screenshots** per report (configurable via `maxScreenshots`) via **Capture Page** (`modern-screenshot`), **Select Area**, **Screen** (`getDisplayMedia` fallback with clear error messages for HTTP/unsupported/blocked/cancelled states), **Upload**, **Drag & Drop**, or **Ctrl+V / Cmd+V paste**.
  - **Multi-page capture bar**: click **Capture another page** (or **Keep as draft** when closing) to minimize the modal into a draggable floating pill (`Capture Page`, `Select Area`, count badge, `Back to report`, `Discard`). Navigate across SPA routes or full page reloads — capturing from the bar stays minimized with a flash & toast, and breadcrumbs keep recording steps across pages.
  - **Auto-saved tab-scoped drafts**: text & screenshots persist across reloads (`sessionStorage` metadata + `IndexedDB` blobs, with in-memory fallback and 24-hour stale draft cleanup). Reopening after reload restores cleanly as the minimized capture bar.
  - **Ordered screenshots with context**: reorder screenshots (`←` / `→`), add optional per-shot captions, and automatically record each shot's redacted `pagePath` / `pageUrl`, timestamp, and `stepIndex` (sent via `metadata.screenshotContext` for backward compatibility with `bugdrop-server`).
  - Client-side resize & compression (`maxWidth: 1440px`, WebP `0.80`, `≤ 2 MB` each).
  - Built-in canvas editor: **Box**, **Arrow**, **Draw**, **Blur / Redact**, **Text**, **Crop**, colors, **Undo**, and **Clear**.
- **Production UX & safety**
  - 1-tap **Category** chips (`Bug`, `Visual`, `Slow`, `Idea`, `Other`) and optional **Severity** chips.
  - **Discard-draft guard**: closing with typed text or screenshots asks *"Discard this draft?"* before clearing.
  - **Instant cleanup**: form and screenshots are wiped immediately on submit so the next report starts completely fresh.
  - **Friendly plain-English errors** for offline, `400` (includes failing field names + logs `details` to `console.warn`), `403`, `413`, `429`, and `5xx` responses.
  - Auto-captures page URL, browser, OS, viewport, `console.error` / unhandled rejections, **failed `fetch`/XHR requests** (status `>= 400` or network error; secret query params redacted, never bodies/headers), and **safe user breadcrumbs** (last 25 route changes & clicks, never input values).
  - Built-in `enabled` / `excludePaths` route guards, React `<BugDropErrorBoundary />`, and programmatic `reportError()`.

---

## Props Reference (`<BugDrop />`)

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `endpoint` | `string` | *(required)* | Base URL of your `bugdrop-server` (no trailing slash). |
| `projectKey` | `string` | *(required)* | Project key configured on `bugdrop-server`. |
| `position` | `'bottom-left' \| 'bottom-right' \| 'left' \| 'right'` | `'bottom-left'` | Default corner/edge placement. |
| `theme` | `'auto' \| 'light' \| 'dark'` | `'auto'` | Matches system preference when `'auto'`. |
| `accentColor` | `string` | `'#4f46e5'` | Primary CSS accent color. |
| `buttonLabel` | `string` | `'Report issue'` | Text on the default floating button. |
| `dialogTitle` | `string` | `'Report an issue'` | Modal heading. |
| `dialogSubtitle` | `string` | `'Help us improve by sharing what happened.'` | Modal subheading. |
| `successTitle` | `string` | `'Thanks for letting us know!'` | Confirmation screen heading. |
| `successMessage` | `string` | `'We received your report and will take a look shortly.'` | Confirmation screen message. |
| `showReference` | `boolean` | `false` | Show the random opaque reference ID pill (`bd-xxxx`) on success. |
| `showSeverity` | `boolean` | `false` | Show Severity selector chips (great for internal QA apps). |
| `showBranding` | `boolean` | `true` | Show the subtle *"Powered by BugDrop"* footer line. |
| `defaultOpen` | `boolean` | `false` | Open the modal immediately on mount. |
| `keyboardShortcut` | `boolean` | `true` | Enable `Alt+Shift+B` shortcut. |
| `enabled` | `boolean` | `true` | Show/enable the widget (e.g. `enabled={Boolean(user)}`). |
| `excludePaths` | `Array<string \| RegExp>` | `undefined` | Hide on matching paths (exact `/login`, wildcard `/auth/*`, or `RegExp`). |
| `captureConsoleErrors` | `boolean` | `true` | Attach recent `console.error` & unhandled rejections. |
| `captureNetworkErrors` | `boolean` | `true` | Attach failed `fetch`/XHR metadata (secret query params redacted, no bodies/headers). |
| `captureBreadcrumbs` | `boolean` | `true` | Attach last 25 route changes & safe clicks (never input values). |
| `draggable` | `boolean` | `true` | Allow users to drag the button (saved in `localStorage`). |
| `collapsible` | `boolean` | `true` | Allow tucking the button into an edge tab. |
| `maxScreenshots` | `number` | `6` | Maximum screenshots per report (`1–20`; match your `bugdrop-server` cap). |
| `defaultReporter` | `{ name?: string; email?: string }` | `undefined` | Prefill name/email for signed-in users. |
| `metadata` | `Record<string, string \| number \| boolean \| null>` | `undefined` | Extra non-sensitive key/value context (e.g. `{ role, version }`). |
| `renderTrigger` | `({ open, isOpen }) => ReactNode` | `undefined` | Replace the floating button with your own UI element (e.g. sidebar link). |
| `getTurnstileToken` | `() => Promise<string \| undefined>` | `undefined` | Provide a Cloudflare Turnstile token when enabled on the server. |
| `onSuccess` | `(result) => void` | `undefined` | Called with `{ id, status: 'created', issueNumber?, issueUrl? }`. |
| `onError` | `(error: Error) => void` | `undefined` | Called when a submission fails. |

---

## White-Label & QA Recipes

### Consumer / student app (clean, minimal)

```tsx
<BugDrop
  endpoint="https://your-bugdrop-server.vercel.app"
  projectKey="my-app"
  position="bottom-right"
  theme="auto"
  dialogTitle="Send feedback"
  dialogSubtitle="Spot a bug or have an idea? Let us know."
  showBranding={false}
/>
```

### Internal QA app (with severity + copyable reference ID + user prefill)

```tsx
<BugDrop
  endpoint="https://your-bugdrop-server.vercel.app"
  projectKey="internal-admin"
  showSeverity
  showReference
  defaultReporter={{ name: user.name, email: user.email }}
  metadata={{ role: user.role, appVersion: '2.4.0' }}
/>
```

### Custom trigger (e.g. inside your navbar or settings menu)

```tsx
<BugDrop
  endpoint="https://your-bugdrop-server.vercel.app"
  projectKey="my-app"
  renderTrigger={({ open }) => (
    <button type="button" onClick={open}>
      Help &amp; Feedback
    </button>
  )}
/>
```

### Only show after login / hide on auth pages

```tsx
<BugDrop
  endpoint="https://your-bugdrop-server.vercel.app"
  projectKey="my-app"
  enabled={Boolean(user)}
  excludePaths={['/login', '/auth/*']}
/>
```

Or on plain HTML `<script>` tags:

```html
<script
  src="https://unpkg.com/@bugdrop-js/vanilla/dist/bugdrop.global.js"
  data-endpoint="https://your-bugdrop-server.vercel.app"
  data-project-key="my-app"
  data-exclude-paths="/login,/auth/*"
  defer
></script>
```

### React ErrorBoundary (1-click crash reporting)

```tsx
import { BugDropErrorBoundary } from '@bugdrop-js/react';

export function App() {
  return (
    <BugDropErrorBoundary
      endpoint="https://your-bugdrop-server.vercel.app"
      projectKey="my-app"
    >
      <YourApp />
    </BugDropErrorBoundary>
  );
}
```

### Vue 3

```vue
<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { initBugDrop, type BugDropInstance } from '@bugdrop-js/vanilla';

let bugdrop: BugDropInstance | null = null;
onMounted(() => {
  bugdrop = initBugDrop({
    endpoint: import.meta.env.VITE_BUGDROP_ENDPOINT,
    projectKey: import.meta.env.VITE_BUGDROP_PROJECT_KEY,
    excludePaths: ['/login', '/auth/*'],
  });
});
onUnmounted(() => bugdrop?.destroy());
</script>
```

### Svelte / SvelteKit

```svelte
<script lang="ts">
  import { onMount } from 'svelte';
  import { initBugDrop } from '@bugdrop-js/vanilla';

  onMount(() => {
    const bugdrop = initBugDrop({
      endpoint: import.meta.env.PUBLIC_BUGDROP_ENDPOINT,
      projectKey: import.meta.env.PUBLIC_BUGDROP_PROJECT_KEY,
      excludePaths: ['/login', '/auth/*'],
    });
    return () => bugdrop.destroy();
  });
</script>
```

### Programmatic crash reporting (`reportError`)

```ts
// Vanilla JS
try {
  await runRiskyAction();
} catch (err) {
  await bugdrop.reportError(err, { severity: 'high' });
}

// Headless core (no UI widget)
import { BugDropClient } from '@bugdrop-js/core';
const client = new BugDropClient({
  endpoint: 'https://your-bugdrop-server.vercel.app',
  projectKey: 'my-app',
});
await client.reportError(new Error('Background sync failed'));
```

---

## Setting Up the Backend (`bugdrop-server`)

BugDrop keeps all GitHub credentials off the client. To receive reports in your private GitHub repository:

1. Create a GitHub App with repository permissions:
   - **Issues**: Read & write
   - **Contents**: Read & write *(creates an orphan `bugdrop-assets` branch for screenshots)*
2. Install the GitHub App on your private repository, upload a square **Logo** under **General → Display information**, and generate a `.pem` key under **Credentials → Key pairs → New key**.
3. Deploy [`bugdrop-server`](https://github.com/hariprasath-7/bugdrop-server) to **Vercel** (zero-config Container/Hono) or **Docker** with:
   - `GITHUB_APP_ID`
   - `GITHUB_APP_PRIVATE_KEY`
   - `BUGDROP_CONFIG_JSON` *(or Supabase Postgres via `DATABASE_URL` / `POSTGRES_URL` + `ADMIN_API_KEY`)*
4. Add your website's exact HTTPS origin to `allowedOrigins` for that `projectKey`.

Optional: manage projects without editing env vars using [`bugdrop-dashboard`](https://github.com/hariprasath-7/bugdrop-dashboard-) (hosted live at https://bugdrop-dashboard.vercel.app).

---

## Privacy & Security

- **No GitHub secrets in the browser.** App ID, private key, and installation tokens live exclusively on `bugdrop-server`.
- **Private repos stay private.** By default, the API returns only `{ id, status: "created" }` — neither the GitHub issue URL nor issue number is exposed unless you explicitly opt in on the server (`exposeIssueUrl` / `exposeIssueNumber`).
- **About the `Ref bd-xxxxxxxx` ID:** it is a random opaque UUID prefix (~4.3 billion possibilities) with no public lookup endpoint. It is safe to enable (`showReference={true}`) for support workflows and hidden by default for cleaner end-user UX.
- **Built-in anti-spam:** per-project `allowedOrigins`, optional `requireOrigin: true`, sliding-window IP/project rate limits, honeypot field, payload size caps, and optional Cloudflare Turnstile verification.
- **Redact before sending:** users can use the **Blur** tool in the annotation editor to obscure emails, tokens, or personal data.

---

## Troubleshooting

- **`Invalid report payload` (HTTP 400)** → Check the failing field name(s) shown in parentheses (e.g. `(check: metadata)`) and the `details` object logged via `console.warn`. Older self-hosted `bugdrop-server` instances enforce a `500`-char limit on all `metadata` strings and a `3`-screenshot cap — upgrade `bugdrop-server` to support `metadata.screenshotContext` up to `4000` chars, `6` screenshots, and `14 MB` total upload size.
- **`Unknown projectKey "..."` (HTTP 404)** → The project is not registered on the server yet. Never invent or reuse a placeholder key — open the pre-filled `setupUrl` logged in your browser console (`[BugDrop] ... Authorize here: ...`) or register it at [bugdrop-dashboard.vercel.app](https://bugdrop-dashboard.vercel.app) (**+ New Project**), and add your exact origin to `allowedOrigins`.
- **`This site is not allowed to send reports right now` (HTTP 403)** → Your site's exact origin (scheme + host + port, no trailing slash) is missing from `allowedOrigins`. Open the pre-filled `setupUrl` logged in your browser console to click **Approve origin** in the Dashboard.
- **`Could not reach the feedback service` / `Failed to fetch`** → Confirm `https://<server>/health` returns `"status": "ok"` and your `endpoint` URL has no typo or trailing slash.
- **Button isn't where I want it on mobile/desktop** → Drag it to any spot, tuck it into the edge tab (`‹`/`›`), double-click to reset, or pass `position="bottom-right"`.
- **Page capture looks blank for cross-origin images or iframes** → Use the **Screen** button (`getDisplayMedia`) or paste/upload a screenshot directly.

---

## Local Development

```bash
npm install
npm run build
npm run typecheck
npm test
npm run dev:example
```

## Publishing a Release

Push a `v*` tag to trigger `.github/workflows/publish.yml` (publishes any package whose current version isn't already on npm, with provenance):

```bash
git tag v0.5.0
git push origin v0.5.0
```

## License

MIT © Hariprasath
