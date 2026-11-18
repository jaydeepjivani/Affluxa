/**
 * Affiliate BFF client. Talks to trusted `/api/affiliate/*` routes.
 * Never sends a client-chosen affiliate_id — the server derives it from session.
 */

export type AffiliateApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number };

export type AffiliateApiFetcher = (
  path: string,
  init?: RequestInit,
) => Promise<Response>;

function resolveBaseUrl(): string {
  return (
    process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ||
    'http://127.0.0.1:3000'
  );
}

export function createAffiliateApiClient(
  fetcher?: AffiliateApiFetcher,
  getAccessToken?: () => Promise<string | null> | string | null,
) {
  const baseUrl = resolveBaseUrl();

  async function request<T>(
    path: string,
    init?: RequestInit,
  ): Promise<AffiliateApiResult<T>> {
    const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    try {
      const token =
        typeof getAccessToken === 'function'
          ? await getAccessToken()
          : getAccessToken ?? null;
      const response = await (fetcher ?? fetch)(url, {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init?.headers ?? {}),
        },
        credentials: 'include',
      });
      const body = (await response.json().catch(() => ({}))) as {
        data?: T;
        error?: string;
      };
      if (!response.ok) {
        return {
          ok: false,
          error: body.error ?? `HTTP_${response.status}`,
          status: response.status,
        };
      }
      return { ok: true, data: body.data as T };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'NETWORK_ERROR',
        status: 0,
      };
    }
  }

  return {
    getDashboard: (period = 'daily') =>
      request(`/api/affiliate/dashboard?period=${encodeURIComponent(period)}`),
    getReports: (period = 'daily') =>
      request(`/api/affiliate/reports?period=${encodeURIComponent(period)}`),
    getLinks: () => request('/api/affiliate/links'),
    generateLink: (body: unknown) =>
      request('/api/affiliate/links', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    getPostbacks: () => request('/api/affiliate/postbacks'),
    createPostback: (body: unknown) =>
      request('/api/affiliate/postbacks', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    getPostbackLogs: () => request('/api/affiliate/postbacks/logs'),
    getNotifications: () => request('/api/affiliate/notifications'),
    updateNotifications: (body: unknown) =>
      request('/api/affiliate/notifications', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    getInvoices: () => request('/api/affiliate/invoices'),
    getInvoice: (id: string) =>
      request(`/api/affiliate/invoices/${encodeURIComponent(id)}`),
    uploadInvoice: (body: unknown) =>
      request('/api/affiliate/invoices', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    getProfile: () => request('/api/affiliate/profile'),
    updateProfile: (body: unknown) =>
      request('/api/affiliate/profile', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
  };
}

export type AffiliateApiClient = ReturnType<typeof createAffiliateApiClient>;
