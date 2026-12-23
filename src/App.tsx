import { AppShell } from './app/ui/AppShell';
import { DiagnosticsOverlayHost, SystemErrorBoundary } from './app/ui/SystemErrorBoundary';

export default function App() {
  return (
    <SystemErrorBoundary>
      <AppShell />
      <DiagnosticsOverlayHost />
    </SystemErrorBoundary>
  );
}
