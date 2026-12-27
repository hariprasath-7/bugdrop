'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { BugDropClient, type BugDropSubmitResult, type ReporterInfo } from '@bugdrop-js/core';

export interface BugDropErrorBoundaryProps {
  /** Base URL of your BugDrop server (no trailing slash). */
  endpoint: string;
  /** Project key configured on bugdrop-server. */
  projectKey: string;
  /** Optional custom fallback renderer. */
  fallback?: (props: {
    error: Error;
    reset: () => void;
    report: () => Promise<void>;
    reporting: boolean;
    reported: boolean;
    reportError: string | null;
  }) => ReactNode;
  /** Optional reporter prefill for signed-in users. */
  defaultReporter?: ReporterInfo;
  /** Optional extra non-sensitive metadata. */
  metadata?: Record<string, string | number | boolean | null>;
  /** Automatically send the caught error to BugDrop without waiting for a click. */
  autoReport?: boolean;
  /** Callback fired when an error is caught by React. */
  onError?: (error: Error, info: ErrorInfo) => void;
  /** Callback fired if the error report succeeds. */
  onReportSuccess?: (result: BugDropSubmitResult) => void;
  children: ReactNode;
}

interface State {
  error: Error | null;
  reporting: boolean;
  reported: boolean;
  reportError: string | null;
}

/**
 * React ErrorBoundary with one-click (or automatic) BugDrop error reporting.
 */
export class BugDropErrorBoundary extends Component<BugDropErrorBoundaryProps, State> {
  state: State = {
    error: null,
    reporting: false,
    reported: false,
    reportError: null,
  };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error, reported: false, reportError: null };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
    if (this.props.autoReport) {
      void this.handleReport(error, info.componentStack ?? undefined);
    }
  }

  private readonly handleReport = async (
    targetError?: Error,
    componentStack?: string,
  ): Promise<void> => {
    const err = targetError ?? this.state.error;
    if (!err || this.state.reporting || this.state.reported) return;

    this.setState({ reporting: true, reportError: null });
    try {
      const client = new BugDropClient({
        endpoint: this.props.endpoint,
        projectKey: this.props.projectKey,
      });
      const result = await client.reportError(err, {
        description: componentStack
          ? `Caught by React BugDropErrorBoundary.\n\nComponent stack:\n${componentStack.slice(0, 2000)}`
          : 'Caught by React BugDropErrorBoundary.',
        reporter: this.props.defaultReporter,
        metadata: this.props.metadata,
      });
      this.setState({ reporting: false, reported: true });
      this.props.onReportSuccess?.(result);
    } catch (reportErr) {
      this.setState({
        reporting: false,
        reportError:
          reportErr instanceof Error ? reportErr.message : 'Could not send error report.',
      });
    }
  };

  private readonly handleReset = (): void => {
    this.setState({ error: null, reporting: false, reported: false, reportError: null });
  };

  render(): ReactNode {
    const { error, reporting, reported, reportError } = this.state;
    if (!error) return this.props.children;

    if (this.props.fallback) {
      return this.props.fallback({
        error,
        reset: this.handleReset,
        report: () => this.handleReport(),
        reporting,
        reported,
        reportError,
      });
    }

    return (
      <div
        role="alert"
        style={{
          maxWidth: 460,
          margin: '48px auto',
          padding: 24,
          borderRadius: 14,
          border: '1px solid #e2e8f0',
          background: '#ffffff',
          color: '#0f172a',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          textAlign: 'center',
          boxShadow: '0 10px 28px rgba(15, 23, 42, 0.08)',
        }}
      >
        <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700 }}>Something went wrong</h2>
        <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#64748b', lineHeight: 1.5 }}>
          An unexpected error occurred on this page. You can try again or send a report so we can
          fix it.
        </p>
        {reportError && (
          <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#dc2626' }}>{reportError}</p>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={this.handleReset}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              color: '#0f172a',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
          <button
            type="button"
            disabled={reporting || reported}
            onClick={() => void this.handleReport()}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: 'none',
              background: reported ? '#16a34a' : '#4f46e5',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 600,
              cursor: reporting || reported ? 'default' : 'pointer',
              opacity: reporting ? 0.75 : 1,
            }}
          >
            {reported ? 'Report sent ✓' : reporting ? 'Sending…' : 'Report this error'}
          </button>
        </div>
      </div>
    );
  }
}
