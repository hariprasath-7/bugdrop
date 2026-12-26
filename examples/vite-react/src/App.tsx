import { useState } from 'react';
import { BugDrop, type BugDropPosition, type BugDropTheme } from '@bugdrop-js/react';

export default function App() {
  const [theme, setTheme] = useState<BugDropTheme>('auto');
  const [position, setPosition] = useState<BugDropPosition>('bottom-left');
  const [accentColor, setAccentColor] = useState('#4f46e5');
  const [errorCount, setErrorCount] = useState(0);

  const endpoint = import.meta.env.VITE_BUGDROP_ENDPOINT || 'http://localhost:8787';
  const projectKey = import.meta.env.VITE_BUGDROP_PROJECT_KEY || 'my-web-app';

  const triggerTestError = () => {
    const next = errorCount + 1;
    setErrorCount(next);
    console.error(`Simulated demo console error #${next}: failed to load billing summary`);
  };

  return (
    <main className="page">
      <section className="card">
        <h1>BugDrop Demo</h1>
        <p className="muted">
          Click the floating <strong>Report Issue</strong> button or press{' '}
          <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> to capture a screenshot, annotate or
          blur sensitive areas, and send a structured GitHub issue to{' '}
          <code>{endpoint}</code>.
        </p>

        <div className="controls">
          <label>
            Theme
            <select value={theme} onChange={(e) => setTheme(e.target.value as BugDropTheme)}>
              <option value="auto">Auto</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>

          <label>
            Position
            <select
              value={position}
              onChange={(e) => setPosition(e.target.value as BugDropPosition)}
            >
              <option value="left">Left</option>
              <option value="bottom-left">Bottom left</option>
              <option value="bottom-right">Bottom right</option>
              <option value="right">Right</option>
            </select>
          </label>

          <label>
            Accent
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
            />
          </label>
        </div>

        <div className="actions">
          <button type="button" onClick={triggerTestError}>
            Simulate Console Error ({errorCount})
          </button>
        </div>

        <div className="mock-dashboard">
          <div className="kpi">
            <span>Active Users</span>
            <strong>1,284</strong>
          </div>
          <div className="kpi">
            <span>Error Rate</span>
            <strong>0.42%</strong>
          </div>
          <div className="kpi">
            <span>API Latency</span>
            <strong>148 ms</strong>
          </div>
        </div>
      </section>

      <BugDrop
        endpoint={endpoint}
        projectKey={projectKey}
        theme={theme}
        position={position}
        accentColor={accentColor}
        metadata={{ env: 'demo', version: '0.1.0' }}
        onSuccess={(res) => console.info('BugDrop submitted:', res)}
        onError={(err) => console.warn('BugDrop error:', err.message)}
      />
    </main>
  );
}
