import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Something went wrong while loading your shifts.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error && parsed.operationType) {
        readable = `Could not ${parsed.operationType} data: ${parsed.error}`;
      }
    } catch {
      // Keep plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('TruckClock runtime error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E7EC] rounded-xl p-8">
            <h1 className="font-display text-xl font-bold text-[#101828]">
              Something interrupted the time clock
            </h1>
            <p className="mt-2 text-sm text-[#475467] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#101828] text-white text-sm font-medium hover:bg-[#1D2939] transition-colors"
            >
              Reload Time Clock
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
