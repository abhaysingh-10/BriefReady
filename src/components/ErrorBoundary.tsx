import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
};

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally avoid logging user-entered text
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-[#FFFFFF] px-4 text-[#221216]">
          <div
            role="alert"
            className="max-w-md rounded-2xl border border-[#A65F70] bg-[#F7EEE5] p-6 space-y-4"
          >
            <h1 className="font-display text-xl font-bold text-[#713B4B]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#221216]">
              Something went wrong. Your text has not left this browser. Reload to start again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#713B4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B2D3B] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
            >
              Reload
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
