import { Component, type ReactNode } from 'react';

/**
 * Shows `fallback` when something inside throws while rendering, which would otherwise take
 * the whole app off the screen. One goes around the app (main.tsx), and others around a game
 * that came from elsewhere, which may break the report somewhere down the page.
 */
export class ErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
