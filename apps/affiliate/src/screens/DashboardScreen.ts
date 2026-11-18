import type { AffiliateDashboardAggregates } from '@affluxa/shared';
import type { AffiliateApiClient } from '../api/client';

export type DashboardScreenModel = {
  title: 'Dashboard';
  description: string;
  period: string;
  aggregates: AffiliateDashboardAggregates | null;
  error: string | null;
  loading: boolean;
};

export const dashboardCopy = {
  title: 'Dashboard',
  description:
    'Aggregate performance only — individual leads and customer fields are never shown.',
  empty: 'No activity in this period yet.',
} as const;

export async function loadDashboardScreen(
  api: AffiliateApiClient,
  period = 'daily',
): Promise<DashboardScreenModel> {
  const result = await api.getDashboard(period);
  if (!result.ok) {
    return {
      title: 'Dashboard',
      description: dashboardCopy.description,
      period,
      aggregates: null,
      error: result.error,
      loading: false,
    };
  }
  return {
    title: 'Dashboard',
    description: dashboardCopy.description,
    period,
    aggregates: result.data as AffiliateDashboardAggregates,
    error: null,
    loading: false,
  };
}
