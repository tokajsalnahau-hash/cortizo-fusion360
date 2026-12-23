import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { CadShell } from './CadShell';

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly errorMessage: string;
}

class FusionErrorBoundary extends Component<{ readonly children: ReactNode }, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'Neočekávaná chyba jádra CAD.' };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Izolace pádu UI bez ztráty relace
  }

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#14161c] p-6 font-mono text-xs text-[#cbd5e1]">
          <div className="max-w-lg border border-[#ef4444]/60 bg-[#181b22] p-5 shadow-2xl">
            <div className="mb-2 text-sm font-bold uppercase text-[#ef4444]">
              Ochranné zachycení chyby Fusion 360 / Cortizo UI
            </div>
            <div className="mb-4 border border-[#2d3340] bg-[#14161c] p-2.5 text-[11px] text-[#fca5a5]">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="cursor-pointer border border-[#0098ff] bg-[#0098ff] px-3 py-1.5 font-bold uppercase text-white hover:bg-[#0080d8]"
            >
              Obnovit CAD pracovní plochu
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Autodesk Fusion 360 AppShell
 * Čisté jádro aplikace s ochranným zachycením chyb a 100vw x 100vh WebGL plátnem.
 */
export function AppShell() {
  return (
    <FusionErrorBoundary>
      <Suspense
        fallback={
          <div className="flex h-screen w-screen items-center justify-center bg-[#14161c] font-mono text-xs text-[#0098ff]">
            Načítání Autodesk Fusion 360 prostředí & Cortizo jádra…
          </div>
        }
      >
        <CadShell />
      </Suspense>
    </FusionErrorBoundary>
  );
}
