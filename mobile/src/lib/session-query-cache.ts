import type { QueryClient } from '@tanstack/react-query';
import { queryClient as defaultQueryClient } from './query-client';

export const sessionQueryKeys = {
  balances: (sessionId: string | null) =>
    ['transactions', sessionId, 'balances'] as const,
  dashboard: (sessionId: string | null) =>
    ['dashboard', 'stability', sessionId] as const,
  plan: (sessionId: string | null) => ['plan', sessionId] as const,
  activeGoal: (sessionId: string | null) =>
    ['goal', 'active', sessionId] as const,
  goalHistory: (sessionId: string | null) =>
    ['goals', 'history', sessionId] as const,
  transactions: (sessionId: string | null) =>
    ['transactions', sessionId] as const,
  alertPreferences: (sessionId: string | null) =>
    ['alerts', 'preferences', sessionId] as const,
  account: (sessionId: string | null) => ['account', sessionId] as const,
};

export async function clearSessionQueryCache(
  client: QueryClient = defaultQueryClient,
) {
  await client.cancelQueries();
  client.clear();
}
