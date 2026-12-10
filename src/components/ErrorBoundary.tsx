import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro não capturado na UI:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div role="alert" className="rounded-[var(--radius-lg)] border border-[rgb(var(--color-danger))]/40 bg-[rgb(var(--color-danger-subtle))] p-4">
          <p className="text-[length:var(--text-sm)] font-semibold text-[rgb(var(--color-danger))]">
            Erro na interface
          </p>
          <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-primary))]">
            {this.state.error.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="mt-2 rounded-[var(--radius-md)] bg-[rgb(var(--color-bg-tertiary))] px-3 py-1.5 text-[length:var(--text-sm)] hover:bg-[rgb(var(--color-fg-muted))]/20"
          >
            Recarregar painel
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}