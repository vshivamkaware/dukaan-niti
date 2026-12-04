export interface MedusaClientConfig {
  baseUrl: string;
  getToken?: () => Promise<string | null>;
}

export function createMedusaApiClient(config: MedusaClientConfig) {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = config.getToken ? await config.getToken() : null;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const res = await fetch(`${config.baseUrl.replace(/\/$/, '')}${path}`, {
      ...init,
      headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `Medusa API failed with HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  return {
    getHealth: () =>
      request<{
        status: string;
        service: string;
        postgresConnected: boolean;
        geminiConfigured: boolean;
      }>('/health'),

    getBusinessAdvisor: (businessId: string) =>
      request<{
        businessId: string;
        dateRange: { startDateIso: string; endDateIso: string };
        insights: Array<{
          id: string;
          category: string;
          severity: 'info' | 'warning' | 'danger';
          title: string;
          detail: string;
          dataSource: string;
          dateRange: string;
          recommendedAction: string;
        }>;
      }>(`/merchant/advisor?businessId=${encodeURIComponent(businessId)}`),

    getStoreCatalog: (businessId?: string, search?: string) => {
      const params = new URLSearchParams();
      if (businessId) params.set('businessId', businessId);
      if (search) params.set('search', search);
      const q = params.toString();
      return request<{ items: Array<Record<string, unknown>>; currency: string }>(
        `/store/catalog${q ? `?${q}` : ''}`,
      );
    },

    getMerchantReports: (businessId: string, startDateIso?: string, endDateIso?: string) => {
      const params = new URLSearchParams({ businessId });
      if (startDateIso) params.set('startDateIso', startDateIso);
      if (endDateIso) params.set('endDateIso', endDateIso);
      return request<{
        businessId: string;
        startDateIso: string;
        endDateIso: string;
        summary: {
          salesCount: number;
          grossSalesMinor: number;
          estimatedCogsMinor: number;
          estimatedGrossProfitMinor: number;
          totalExpensesMinor: number;
          estimatedNetProfitMinor: number;
        };
        dailySeries: Array<{
          dateIso: string;
          salesMinor: number;
          expensesMinor: number;
        }>;
      }>(`/merchant/reports?${params.toString()}`);
    },

    getAdminTenants: () =>
      request<{ tenants: Array<Record<string, unknown>> }>('/admin/dukaan/tenants'),
  };
}
