import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PaperlessLink crashed:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center px-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 text-center space-y-3">
            <div className="mx-auto w-10 h-10 rounded-md bg-amber-50 text-amber-800 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="font-display text-lg font-bold text-slate-900">
              The repository hit an unexpected error
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your saved records are still in local storage. Reload the page to reconnect to the
              repository.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-md bg-cobalt-700 hover:bg-cobalt-800 text-white text-sm font-medium"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reload Repository</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
