import { Component, type ErrorInfo, type ReactNode } from 'react';
import type { FirestoreErrorInfo } from '../firebase';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  detail: string | null;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    detail: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Something went wrong while loading your account data.';
    let detail: string | null = null;

    try {
      const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
      if (parsed && typeof parsed.error === 'string' && parsed.operationType) {
        if (parsed.error.toLowerCase().includes('permission')) {
          message = 'Permission denied while accessing secure account records.';
        } else {
          message = parsed.error;
        }
        detail = `${parsed.operationType.toUpperCase()} ${parsed.path || ''}`.trim();
      } else {
        message = error.message || message;
      }
    } catch {
      message = error.message || message;
    }

    return {
      hasError: true,
      message,
      detail,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#FAF8F2] px-4 text-[#1A140B]">
        <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/50 bg-white/95 p-6 text-center shadow-[0_24px_64px_rgba(120,88,16,0.18)]">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#FEF7E0] font-display text-lg font-black text-[#A66E04]">
            !
          </div>
          <h1 className="font-display text-lg font-bold text-[#1A140B]">
            MAX WIN Service Notice
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5C4B32]">{this.state.message}</p>
          {this.state.detail && (
            <p className="mt-2 rounded-lg border border-[#D4AF37]/25 bg-[#FAF5E8] px-3 py-1.5 font-mono text-[11px] text-[#7A6748]">
              {this.state.detail}
            </p>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-5 flex h-11 w-full items-center justify-center rounded-full glass-3d-btn text-sm font-extrabold text-[#261803]"
          >
            Reload App
          </button>
        </div>
      </div>
    );
  }
}
