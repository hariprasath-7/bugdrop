# @bugdrop-js/react

A lightweight, Shadow DOM-isolated React & Next.js bug-reporting widget that sends user feedback, annotated screenshots, environment details, and console errors straight to **private GitHub repositories** via [`bugdrop-server`](https://github.com/hariprasath-7/bugdrop-server).

- Works with **React 18 & 19**, **Vite**, and **Next.js App Router** (`'use client'`, SSR-safe).
- Zero CSS conflicts (Tailwind, Bootstrap, resets) thanks to **Shadow DOM** isolation.
- Mobile-ready: auto-compacts into a circular icon on `≤ 640px`, lifts `76px` above bottom nav bars, draggable with `localStorage` persistence, and tuckable into a slim edge tab.
- Built-in screenshot pipeline: **Capture Page**, **Select Area**, **Screen**, **Upload**, **Drag & Drop**, **Ctrl/Cmd+V paste**, plus **Box / Arrow / Draw / Blur / Text / Crop** annotation editor.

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
| `keyboardShortcut` | `true` | Toggle modal with `Alt+Shift+B`. |
| `captureConsoleErrors` | `true` | Capture capped `console.error` & unhandled rejections. |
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

## Full Documentation

See the full guide, self-hosted backend setup (`bugdrop-server`), security details, and troubleshooting at **[github.com/hariprasath-7/bugdrop](https://github.com/hariprasath-7/bugdrop#readme)**.

## License

MIT © Hariprasath
