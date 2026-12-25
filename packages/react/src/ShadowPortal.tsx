'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BUGDROP_SHADOW_CSS, type BugDropTheme } from '@bugdrop-js/core';

interface ShadowPortalProps {
  theme: BugDropTheme;
  accentColor?: string;
  children: ReactNode;
}

function resolveTheme(theme: BugDropTheme): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') return theme;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function ShadowPortal({ theme, accentColor, children }: ShadowPortalProps) {
  const [mountNode, setMountNode] = useState<HTMLDivElement | null>(null);
  const [hostNode, setHostNode] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const host = document.createElement('div');
    host.setAttribute('data-bugdrop-ignore', 'true');
    host.setAttribute('data-bugdrop-root', 'true');
    host.setAttribute('data-theme', resolveTheme(theme));
    if (accentColor) {
      host.style.setProperty('--bd-accent', accentColor);
      host.style.setProperty('--bd-accent-hover', accentColor);
    }

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = BUGDROP_SHADOW_CSS;
    const container = document.createElement('div');

    shadow.appendChild(style);
    shadow.appendChild(container);
    document.body.appendChild(host);

    setHostNode(host);
    setMountNode(container);

    return () => {
      host.remove();
      setHostNode(null);
      setMountNode(null);
    };
    // Mount Shadow DOM root once; theme & accentColor update in separate effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hostNode) return;
    hostNode.setAttribute('data-theme', resolveTheme(theme));

    if (theme !== 'auto' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      hostNode.setAttribute('data-theme', e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [hostNode, theme]);

  useEffect(() => {
    if (!hostNode) return;
    if (accentColor) {
      hostNode.style.setProperty('--bd-accent', accentColor);
      hostNode.style.setProperty('--bd-accent-hover', accentColor);
    } else {
      hostNode.style.removeProperty('--bd-accent');
      hostNode.style.removeProperty('--bd-accent-hover');
    }
  }, [hostNode, accentColor]);

  if (!mountNode) return null;
  return createPortal(children, mountNode);
}
