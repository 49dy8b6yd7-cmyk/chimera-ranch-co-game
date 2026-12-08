import { Component, type ErrorInfo, type ReactNode } from 'react';

interface StartupErrorBoundaryProps {
  children: ReactNode;
}

interface StartupErrorBoundaryState {
  hasError: boolean;
}

const RANCH_SAVE_KEYS = [
  'chimera_ranch_save_v8',
  'chimera_ranch_save_backup_v8',
  'chimera_ranch_save_damaged_v8',
  'chimera_ranch_save_v7',
  'chimera_ranch_save_backup_v7',
  'chimera_ranch_save_damaged_v7',
  'chimera_ranch_save_v6',
  'chimera_ranch_save_backup_v6',
  'chimera_ranch_save_v5',
  'chimera_ranch_save_backup_v5',
  'chimera_ranch_save_v4',
  'chimera_ranch_save_v3',
  'chimera_ranch_save_v2',
  'chimera_ranch_save_v1',
];

export class StartupErrorBoundary extends Component<
  StartupErrorBoundaryProps,
  StartupErrorBoundaryState
> {
  state: StartupErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): StartupErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('CHIMERA RANCH CO. startup/render error:', error, info);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetAndReload = (): void => {
    try {
      for (const key of RANCH_SAVE_KEYS) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors and still reload cleanly
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="min-h-dvh w-full bg-[#243B32] text-[#271D19] flex items-center justify-center p-4">
        <section
          role="alert"
          aria-labelledby="startup-recovery-title"
          className="w-full max-w-md rounded-3xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_6px_0_#271D19] p-5 flex flex-col gap-3.5"
        >
          <div className="flex flex-col gap-1">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#A85A17]">
              CHIMERA RANCH CO.
            </p>
            <h1
              id="startup-recovery-title"
              className="text-lg font-extrabold text-[#271D19] leading-tight"
            >
              Ranch Display Needs a Fresh Load
            </h1>
          </div>

          <p className="text-sm font-medium text-[#43362F] leading-relaxed">
            An unexpected display error interrupted startup. Reloading usually
            resolves this right away without touching your saved ranch progress.
          </p>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#FFD15C] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-sm font-extrabold text-[#271D19] hover:bg-[#F7C548] active:translate-y-[1px] active:shadow-none transition-all"
            >
              Reload Ranch
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#EFE7D6] border-2 border-[#271D19] text-xs font-bold text-[#271D19] hover:bg-[#E5DAC3] transition-colors"
            >
              Reset Local Save &amp; Reload
            </button>
          </div>
        </section>
      </main>
    );
  }
}
