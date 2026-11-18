import type { AffiliateApiClient } from '../api/client';

export type PostbacksScreenModel = {
  title: 'Postbacks';
  description: string;
  configs: unknown[];
  logs: unknown[];
  error: string | null;
};

export const postbacksCopy = {
  title: 'Postbacks',
  description:
    'Manage your own postback endpoints and review redacted delivery history.',
} as const;

export async function loadPostbacksScreen(
  api: AffiliateApiClient,
): Promise<PostbacksScreenModel> {
  const [configs, logs] = await Promise.all([
    api.getPostbacks(),
    api.getPostbackLogs(),
  ]);
  if (!configs.ok) {
    return {
      title: 'Postbacks',
      description: postbacksCopy.description,
      configs: [],
      logs: [],
      error: configs.error,
    };
  }
  return {
    title: 'Postbacks',
    description: postbacksCopy.description,
    configs: Array.isArray(configs.data) ? configs.data : [],
    logs: logs.ok && Array.isArray(logs.data) ? logs.data : [],
    error: logs.ok ? null : logs.error,
  };
}
