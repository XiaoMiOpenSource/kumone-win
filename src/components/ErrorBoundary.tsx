import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode; label?: string };
type State = { error: Error | null };

/** Keeps a single broken view from blanking the whole window. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[kumone] render error', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash">
        <div className="crash-card">
          <div className="crash-eyebrow">{this.props.label || '界面'}出错</div>
          <h2>这一页没能显示出来</h2>
          <p className="crash-msg">{error.message}</p>
          <div className="crash-actions">
            <button className="btn primary" onClick={() => this.setState({ error: null })}>
              重试
            </button>
            <button className="btn ghost" onClick={() => window.location.reload()}>
              重新加载
            </button>
          </div>
        </div>
      </div>
    );
  }
}
