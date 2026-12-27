import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { reportClientError } from '../utils/errorMonitor';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan tak terduga saat memuat halaman.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError({
      source: 'react.error_boundary',
      level: 'error',
      message: error?.message || 'React ErrorBoundary caught crash',
      stack: `${error?.stack || ''}\nComponentStack:${info.componentStack || ''}`,
    });
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center px-4 py-12">
        <div
          role="alert"
          className="max-w-md w-full bg-surface-white rounded-3xl p-7 sm:p-8 border border-border-subtle shadow-sm text-center flex flex-col items-center gap-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-crimson-danger/10 text-crimson-danger flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-xl font-bold text-on-surface">
              Terjadi Gangguan Tampilan
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Sistem monitoring kami telah mencatat kendala ini secara otomatis. Silakan muat ulang halaman atau kembali ke beranda.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1 w-full">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-11 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-primary-container transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
            <a
              href="/"
              className="h-11 px-5 rounded-xl bg-surface-white border border-border-strong text-on-surface font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-surface-container transition-colors"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Ke Beranda</span>
            </a>
          </div>
        </div>
      </div>
    );
  }
}
