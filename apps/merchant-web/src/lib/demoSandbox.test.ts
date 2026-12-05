import { describe, expect, it } from 'vitest';
import { createDemoSandboxApiClient } from './demoSandbox';

describe('createDemoSandboxApiClient', () => {
  it('supports zero-login business context, POS sale, Khata payment, and financial report', async () => {
    const api = createDemoSandboxApiClient();

    const initial = await api.getBusinessContext({});
    expect(initial.activeBusiness?.id).toBe('demo_kirana_pune');
    expect(initial.dashboardSummary?.todaySalesMinor).toBe(54310);

    const { items: products } = await api.listProducts({
      businessId: 'demo_kirana_pune',
      lowStockOnly: false,
      limit: 20,
    });
    expect(products.length).toBeGreaterThanOrEqual(4);

    const rice = products.find((p) => p.id === 'prod_rice_indrayani')!;
    const beforeStock = rice.stockQty;

    const { sale } = await api.createSale({
      businessId: 'demo_kirana_pune',
      items: [{ productId: rice.id, quantity: 2, unit: rice.baseUnit }],
      tenders: [{ method: 'cash', amountMinor: rice.sellingPriceMinor * 2 }],
      discountMinor: 0,
      idempotencyKey: 'test_sandbox_sale_1',
    });
    expect(sale.grandTotalMinor).toBe(rice.sellingPriceMinor * 2);

    const { items: afterProducts } = await api.listProducts({
      businessId: 'demo_kirana_pune',
      lowStockOnly: false,
      limit: 20,
    });
    expect(afterProducts.find((p) => p.id === rice.id)?.stockQty).toBe(beforeStock - 2);

    const customers = await api.listCustomers({ businessId: 'demo_kirana_pune', limit: 20 });
    const ramesh = customers.find((c) => c.id === 'cust_ramesh')!;
    const beforeBalance = ramesh.balanceProjectionMinor;
    const paid = await api.recordCustomerPayment({
      businessId: 'demo_kirana_pune',
      customerId: ramesh.id,
      amountMinor: 5000,
      method: 'upi',
      idempotencyKey: 'test_sandbox_pay_1',
    });
    expect(paid.updatedBalanceMinor).toBe(beforeBalance - 5000);

    const report = await api.getFinancialReport({
      businessId: 'demo_kirana_pune',
      startDateIso: '2020-01-01',
      endDateIso: '2035-12-31',
    });
    expect(report.summary.postedSalesCount).toBe(3);
    expect(report.summary.grossSalesMinor).toBeGreaterThan(0);
    expect(report.csvContent).toContain('Gross Sales');
  });
});
