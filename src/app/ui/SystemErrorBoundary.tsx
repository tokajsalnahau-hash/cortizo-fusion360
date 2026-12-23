import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  Download,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  exportEmergencyFcadBackup,
  installGlobalDiagnosticListeners,
  useDiagnosticsStore,
} from '../stores/diagnosticsStore';

interface SystemErrorBoundaryState {
  readonly hasError: boolean;
  readonly message: string;
  readonly stack: string;
  readonly componentStack: string;
  readonly copied: boolean;
  readonly backupSaved: boolean;
}

/**
 * Hlavní React ErrorBoundary pro celou aplikaci:
 * Zachycuje neočekávané pády UI nebo 3D jádra a zobrazí inženýrský Recovery dialog
 * s přímým stažením zálohy `.fcad.json` z IndexedDB.
 */
export class SystemErrorBoundary extends Component<
  { readonly children: ReactNode },
  SystemErrorBoundaryState
> {
  public override state: SystemErrorBoundaryState = {
    hasError: false,
    message: '',
    stack: '',
    componentStack: '',
    copied: false,
    backupSaved: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<SystemErrorBoundaryState> {
    return {
      hasError: true,
      message: error.message || 'Neočekávaná chyba jádra CAD/CAM.',
      stack: error.stack ?? '',
    };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    const compStack = info.componentStack ?? '';
    this.setState({ componentStack: compStack });
    useDiagnosticsStore.getState().setFatalError({
      message: error.message || 'Chyba React komponenty',
      stack: error.stack,
      componentStack: compStack,
      source: 'React.ErrorBoundary',
    });
  }

  private handleEmergencyBackup = async () => {
    const ok = await exportEmergencyFcadBackup();
    this.setState({ backupSaved: ok });
  };

  private handleCopyTrace = async () => {
    const payload = [
      `CHYBA: ${this.state.message}`,
      `ČAS: ${new Date().toISOString()}`,
      this.state.stack ? `\nSTACK:\n${this.state.stack}` : '',
      this.state.componentStack ? `\nKOMPONENTY:\n${this.state.componentStack}` : '',
    ].join('\n');
    try {
      await navigator.clipboard?.writeText(payload);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2500);
    } catch {
      // Ignorovat v sandboxu bez clipboard oprávnění
    }
  };

  private handleRecoverWorkspace = () => {
    useDiagnosticsStore.getState().setFatalError(null);
    this.setState({
      hasError: false,
      message: '',
      stack: '',
      componentStack: '',
      copied: false,
      backupSaved: false,
    });
  };

  public override render() {
    if (this.state.hasError) {
      return (
        <div
          data-testid="system-error-boundary-modal"
          className="flex h-screen w-screen flex-col items-center justify-center bg-[#0f1116] p-6 font-sans text-xs text-[#e2e8f0]"
        >
          <div className="w-full max-w-2xl border border-[#ef4444]/70 bg-[#14171f] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#1a1e28] px-5 py-3">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-5 w-5 text-[#ef4444]" />
                <div>
                  <h1 className="text-sm font-bold uppercase tracking-wider text-[#f8fafc]">
                    Ochrana proti pádu — Cortizo &amp; IZOS CAD Recovery
                  </h1>
                  <p className="text-[11px] text-[#94a3b8]">
                    Byla zachycena kritická výjimka. Data projektu zůstala chráněna v lokální paměti.
                  </p>
                </div>
              </div>
              <span className="border border-[#ef4444]/50 bg-[#ef4444]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#fca5a5]">
                SAFE MODE
              </span>
            </div>

            <div className="space-y-3 p-5">
              <div className="border border-[#ef4444]/40 bg-[#1c1418] p-3 font-mono text-[11px] text-[#fecaca]">
                {this.state.message}
              </div>

              {(this.state.stack || this.state.componentStack) && (
                <div>
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                    Inženýrský výpis zásobníku (Stack Trace)
                  </div>
                  <pre className="max-h-48 overflow-auto border border-[#2d3340] bg-[#0b0d12] p-3 font-mono text-[10px] leading-relaxed text-[#94a3b8]">
                    {this.state.stack}
                    {this.state.componentStack}
                  </pre>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void this.handleEmergencyBackup()}
                    className="inline-flex cursor-pointer items-center gap-1.5 border border-[#10b981]/60 bg-[#0d261e] px-3 py-2 text-[11px] font-bold text-[#6ee7b7] hover:bg-[#10b981] hover:text-[#042f2e]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {this.state.backupSaved
                        ? 'Záloha .fcad.json stažena ✓'
                        : 'Stáhnout nouzovou zálohu (.fcad.json)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void this.handleCopyTrace()}
                    className="inline-flex cursor-pointer items-center gap-1.5 border border-[#2d3340] bg-[#1c2027] px-3 py-2 text-[11px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-white"
                  >
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    <span>{this.state.copied ? 'Zkopírováno ✓' : 'Kopírovat diagnostiku'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={this.handleRecoverWorkspace}
                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#0098ff] bg-[#0098ff] px-4 py-2 text-[11px] font-bold uppercase text-white hover:bg-[#0284c7]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>RECOVER WORKSPACE</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * Plovoucí vrstva diagnostických toast notifikací, banneru obnovy WebGL kontextu
 * a nenápadného GPU/FPS telemetrického indikátoru.
 */
export function DiagnosticsOverlayHost() {
  const toasts = useDiagnosticsStore((s) => s.toasts);
  const dismissToast = useDiagnosticsStore((s) => s.dismissToast);
  const webglContextLost = useDiagnosticsStore((s) => s.webglContextLost);
  const gpuTelemetry = useDiagnosticsStore((s) => s.gpuTelemetry);
  const [showPerfHud, setShowPerfHud] = useState(false);

  useEffect(() => {
    const cleanup = installGlobalDiagnosticListeners();
    return cleanup;
  }, []);

  return (
    <>
      {/* Hardware Recovery Banner při ztrátě WebGL kontextu */}
      {webglContextLost && (
        <div
          data-testid="webgl-context-lost-banner"
          className="pointer-events-auto fixed top-16 left-1/2 z-[120] flex -translate-x-1/2 items-center gap-3 border border-[#f59e0b] bg-[#1f1910]/95 px-4 py-2.5 text-xs text-[#fde68a] shadow-2xl backdrop-blur"
        >
          <Cpu className="h-4 w-4 animate-pulse text-[#f59e0b]" />
          <div>
            <div className="font-bold uppercase tracking-wide text-[#fbbf24]">
              Hardware Guard: WebGL2 kontext byl uvolněn operačním systémem
            </div>
            <div className="text-[11px] text-[#fcd34d]/90">
              Probíhá automatická obnova 3D scény se zachováním všech parametrů sestavy…
            </div>
          </div>
        </div>
      )}

      {/* Kompaktní indikátor GPU Guard / Render-on-Demand */}
      <div className="pointer-events-auto fixed bottom-1.5 right-3 z-[95] flex items-center gap-1.5 font-mono text-[10px]">
        <button
          type="button"
          onClick={() => setShowPerfHud((v) => !v)}
          title="Zobrazit/skrýt telemetrii CPU/GPU a VRAM"
          className={`flex cursor-pointer items-center gap-1.5 border px-2 py-0.5 transition-colors ${
            gpuTelemetry.qualityMode === 'eco'
              ? 'border-[#f59e0b]/60 bg-[#241c10]/90 text-[#fbbf24]'
              : gpuTelemetry.idleSleeping
                ? 'border-[#2d3340] bg-[#14161c]/85 text-[#94a3b8]'
                : 'border-[#0098ff]/50 bg-[#14161c]/90 text-[#38bdf8]'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              gpuTelemetry.contextLost
                ? 'bg-[#ef4444]'
                : gpuTelemetry.idleSleeping
                  ? 'bg-[#10b981]'
                  : 'bg-[#38bdf8]'
            }`}
          />
          <span>
            {gpuTelemetry.idleSleeping
              ? 'GPU 0% IDLE'
              : `${gpuTelemetry.fps} FPS · ${gpuTelemetry.qualityMode.toUpperCase()}`}
          </span>
        </button>

        {showPerfHud && (
          <div className="border border-[#2d3340] bg-[#14161c]/95 px-2.5 py-1 text-[10px] text-[#cbd5e1] shadow-xl">
            <span>Δ {gpuTelemetry.triangles.toLocaleString('cs-CZ')}</span>
            <span className="mx-1.5 text-[#475569]">|</span>
            <span>Draws {gpuTelemetry.drawCalls}</span>
            <span className="mx-1.5 text-[#475569]">|</span>
            <span>DPR {gpuTelemetry.pixelRatio}</span>
            <span className="mx-1.5 text-[#475569]">|</span>
            <span>Shadow {gpuTelemetry.shadowMapSize}px</span>
          </div>
        )}
      </div>

      {/* Neinvazivní diagnostické Toasty (vpravo dole nad statusem) */}
      {toasts.length > 0 && (
        <div
          data-testid="diagnostics-toast-stack"
          className="pointer-events-none fixed bottom-16 right-4 z-[110] flex w-88 max-w-[92vw] flex-col gap-2"
        >
          {toasts.map((toast) => {
            const palette =
              toast.level === 'error'
                ? 'border-[#ef4444]/70 bg-[#1b1216]/95 text-[#fecaca]'
                : toast.level === 'warning'
                  ? 'border-[#f59e0b]/70 bg-[#1d1810]/95 text-[#fde68a]'
                  : toast.level === 'hardware'
                    ? 'border-[#38bdf8]/70 bg-[#101923]/95 text-[#bae6fd]'
                    : 'border-[#10b981]/70 bg-[#0f1d18]/95 text-[#a7f3d0]';

            const Icon =
              toast.level === 'error'
                ? ShieldAlert
                : toast.level === 'warning'
                  ? AlertTriangle
                  : toast.level === 'hardware'
                    ? Cpu
                    : CheckCircle2;

            return (
              <div
                key={toast.id}
                className={`pointer-events-auto flex items-start justify-between gap-2 border px-3 py-2 text-xs shadow-2xl backdrop-blur ${palette}`}
              >
                <div className="flex items-start gap-2">
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wide">{toast.title}</div>
                    <div className="mt-0.5 text-[11px] leading-snug opacity-95">{toast.message}</div>
                    {toast.detail && (
                      <div className="mt-1 truncate font-mono text-[9.5px] opacity-75">
                        {toast.detail}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Zavřít upozornění"
                  onClick={() => dismissToast(toast.id)}
                  className="cursor-pointer p-0.5 opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
