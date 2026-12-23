'use client';
import { isApiError } from '@dd/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: true,
            // Never retry auth/permission/validation failures.
            retry: (n, e) => !(isApiError(e) && e.status < 500) && n < 2,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      {children}
      {/* <Toaster/> is mounted once, here. */}
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: '!rounded-card !border-border !bg-surface-raised !text-ink !shadow-card',
            description: '!text-ink-muted',
          },
        }}
      />
    </QueryClientProvider>
  );
}
