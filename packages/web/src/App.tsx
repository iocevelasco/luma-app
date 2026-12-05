import { Toaster } from '@/components/ui/toast-region';
import { RouteErrorBoundary } from '@/components/error-boundary';
import { SupportWhatsAppButton } from '@/components/support-whatsapp-button';
import { UpdateNotification } from '@/components/update-notification';
import { AppProvider } from '@/providers/app-provider';
import { AppRoutes } from '@/routes';

export function App() {
  return (
    <AppProvider>
      <RouteErrorBoundary>
        <AppRoutes />
      </RouteErrorBoundary>
      <SupportWhatsAppButton />
      <Toaster />
      <UpdateNotification />
    </AppProvider>
  );
}

export default App;
