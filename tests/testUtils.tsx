import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { render, screen } from '@testing-library/react-native';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// gcTime: Infinity – a cache's clean-up timers (5 minutes by default) kept Jest workers
// alive after the tests had finished («A worker process has failed to exit gracefully»).
export function renderWithProviders(ui: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </SafeAreaProvider>,
  );
}

/**
 * The screen's level-1 headers. Section headings are level 2 (`aria-level` 2, change log › Section headings) and are
 * left out, so «exactly one header per screen» stays checkable.
 */
export const levelOneHeaders = () => screen.getAllByRole('header').filter((h) => !h.props['aria-level']);
