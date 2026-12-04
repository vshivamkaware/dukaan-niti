'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Bot,
  Package,
  ReceiptIndianRupee,
  ShoppingCart,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { formatInr } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../context/MerchantSessionContext';
import { getWebFirebase, getWebMedusaClient } from '../lib/firebase';

interface DayPoint {
  dateIso: string;
  label: string;
  salesMinor: number;
  expensesMinor: number;
}

export function OverviewDashboard() {
  const { language, context, activeBusiness, recentSales } = useMerchantSession();
  const dict = getDictionary(language);
  const businessId = activeBusiness?.id ?? '';

  const [referenceNowMs] = useState(() => Date.now());
  const today = new Date(referenceNowMs).toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(referenceNowMs - 6 * 86_400_000).toISOString().slice(0, 10);

  const reportQuery = useQuery({
    queryKey: ['merchant-overview-report', businessId, sevenDaysAgo, today],
    enabled: Boolean(businessId),
    queryFn: async () => {
      const { api } = getWebFirebase();
      const [report, prods, sales] = await Promise.all([
        api.getFinancialReport({ businessId, startDateIso: sevenDaysAgo, endDateIso: today }),
        api.listProducts({ businessId, lowStockOnly: false, limit: 100 }),
        api.listSales({ businessId, limit: 50 }),
      ]);
      return { report, products: prods.items, sales };
    },
  });

  const medusaAdvisorQuery = useQuery({
    queryKey: ['medusa-advisor', businessId],
    enabled: Boolean(businessId),
    retry: false,
    queryFn: async () => {
      try {
        return await getWebMedusaClient().getBusinessAdvisor(businessId);
      } catch {
        return null;
      }
    },
  });

  const summary = context?.dashboardSummary;
  const products = reportQuery.data?.products ?? [];
  const salesForChart = reportQuery.data?.sales ?? recentSales;
  const expensesForChart = reportQuery.data?.report.expenses ?? [];

  // Build deterministic 7-day chart points from actual sales and expenses.
  const dayPoints: DayPoint[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const dt = new Date(referenceNowMs - i * 86_400_000);
    const iso = dt.toISOString().slice(0, 10);
    const salesMinor = salesForChart
      .filter((s) => s.status === 'posted' && s.createdAt.slice(0, 10) === iso)
      .reduce((acc, s) => acc + s.grandTotalMinor, 0);
    const expensesMinor = expensesForChart
      .filter((e) => e.status === 'active' && e.incurredAt.slice(0, 10) === iso)
      .reduce((acc, e) => acc + e.amountMinor, 0);
    dayPoints.push({
      dateIso: iso,
      label: iso.slice(5),
      salesMinor,
      expensesMinor,
    });
  }

  const maxMinor = Math.max(
    10000,
    ...dayPoints.map((d) => Math.max(d.salesMinor, d.expensesMinor)),
  );

  // Derive local actionable insights even when Medusa HTTP service is offline.
  const lowStockItems = products.filter((p) => p.stockQty <= p.reorderPoint);
  const topMarginItem = [...products]
    .filter((p) => p.sellingPriceMinor > 0)
    .sort(
      (a, b) =>
        (b.sellingPriceMinor - b.purchaseCostMinor) / b.sellingPriceMinor -
        (a.sellingPriceMinor - a.purchaseCostMinor) / a.sellingPriceMinor,
    )[0];

  const advisorInsights = medusaAdvisorQuery.data?.insights?.length
    ? medusaAdvisorQuery.data.insights
    : [
        ...(lowStockItems.length > 0
          ? [
              {
                id: 'local_low_stock',
                severity: 'warning' as const,
                title: `${lowStockItems.length} item(s) at or below reorder threshold`,
                detail: lowStockItems
                  .slice(0, 3)
                  .map((i) => `${i.name} (${i.stockQty} ${i.baseUnit})`)
                  .join(', '),
                recommendedAction: 'Create a restock purchase order draft before weekend rush.',
              },
            ]
          : []),
        ...(topMarginItem
          ? [
              {
                id: 'local_top_margin',
                severity: 'info' as const,
                title: `High-margin SKU: ${topMarginItem.name}`,
                detail: `Sells at ${formatInr(topMarginItem.sellingPriceMinor)} vs cost ${formatInr(topMarginItem.purchaseCostMinor)} (${Math.round(((topMarginItem.sellingPriceMinor - topMarginItem.purchaseCostMinor) / topMarginItem.sellingPriceMinor) * 100)}% gross margin).`,
                recommendedAction:
                  'Feature this item in WhatsApp festive offers or counter bundles.',
              },
            ]
          : []),
      ];

  const kpiCards = [
    {
      label: dict.todaySalesLabel,
      value: summary ? formatInr(summary.todaySalesMinor) : '₹0',
      sub: `${salesForChart.length} order(s) recorded`,
      accent: colors.brandPrimary,
    },
    {
      label: dict.paymentsReceivedLabel,
      value: summary ? formatInr(summary.paymentsReceivedMinor) : '₹0',
      sub: `Receivables due: ${summary ? formatInr(summary.outstandingReceivablesMinor) : '₹0'}`,
      accent: colors.warning,
    },
    {
      label: dict.estimatedProfitLabel,
      value: summary ? formatInr(summary.estimatedGrossProfitMinor) : '₹0',
      sub: 'Revenue minus estimated COGS',
      accent: colors.success,
    },
    {
      label: dict.lowStockBadge,
      value: String(summary?.lowStockCount ?? lowStockItems.length),
      sub: `${summary?.expiryAlertCount ?? 0} expiring soon`,
      accent: colors.danger,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Top KPI Cards */}
      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="flex flex-col justify-between rounded-2xl border p-4 shadow-xs"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <p className="text-xs font-semibold" style={{ color: colors.textSecondary }}>
              {card.label}
            </p>
            <p className="mt-2 text-2xl font-bold" style={{ color: card.accent }}>
              {card.value}
            </p>
            <p className="mt-1 text-[11px]" style={{ color: colors.textSecondary }}>
              {card.sub}
            </p>
          </div>
        ))}
      </section>

      {/* Quick Actions */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            href: '/pos',
            label: dict.posTitle,
            desc: 'Fast counter billing & receipts',
            icon: <ShoppingCart className="h-4 w-4" />,
            primary: true,
          },
          {
            href: '/suppliers',
            label: dict.navSuppliers,
            desc: 'Upload supplier bill & Margin Guard',
            icon: <ReceiptIndianRupee className="h-4 w-4" />,
          },
          {
            href: '/copilot',
            label: dict.navCopilot,
            desc: 'Voice / Marathi / Hinglish commands',
            icon: <Bot className="h-4 w-4" />,
          },
          {
            href: '/khata',
            label: dict.navKhata,
            desc: 'Record udhar payments & reminders',
            icon: <BookOpen className="h-4 w-4" />,
          },
        ].map((act) => (
          <Link
            key={act.href}
            href={act.href}
            className="flex items-center justify-between gap-3 rounded-2xl border p-4 transition-transform hover:-translate-y-0.5"
            style={{
              backgroundColor: act.primary ? colors.brandPrimary : colors.surface,
              borderColor: act.primary ? colors.brandPrimary : colors.border,
              color: act.primary ? colors.textOnBrand : colors.textPrimary,
            }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: act.primary ? 'rgba(255,255,255,0.18)' : colors.brandSoft,
                  color: act.primary ? colors.textOnBrand : colors.brandPrimary,
                }}
              >
                {act.icon}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{act.label}</p>
                <p
                  className="truncate text-[11px]"
                  style={{
                    color: act.primary ? 'rgba(255,255,255,0.8)' : colors.textSecondary,
                  }}
                >
                  {act.desc}
                </p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 opacity-75" />
          </Link>
        ))}
      </section>

      {/* Chart + AI Business Advisor */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section
          className="flex min-w-0 flex-col justify-between rounded-2xl border p-5 lg:col-span-7"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <TrendingUp className="h-4 w-4" style={{ color: colors.brandPrimary }} />
                7-Day Sales vs. Expenses
              </h2>
              <p className="text-xs" style={{ color: colors.textSecondary }}>
                Live posted bills & operating expenses ({sevenDaysAgo} to {today})
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: colors.brandPrimary }}
                />
                Sales
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: colors.warning }}
                />
                Expenses
              </span>
            </div>
          </div>

          <div className="mt-4 w-full overflow-x-auto">
            <svg
              viewBox="0 0 560 190"
              className="h-48 w-full min-w-[420px]"
              role="img"
              aria-label="7-day sales and expenses bar chart"
            >
              {[0.25, 0.5, 0.75, 1].map((step) => {
                const y = 155 - step * 130;
                return (
                  <g key={step}>
                    <line
                      x1="44"
                      x2="545"
                      y1={y}
                      y2={y}
                      stroke={colors.border}
                      strokeDasharray="3 3"
                    />
                    <text
                      x="38"
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill={colors.textSecondary}
                    >
                      ₹{Math.round((maxMinor * step) / 100)}
                    </text>
                  </g>
                );
              })}

              {dayPoints.map((d, idx) => {
                const groupX = 62 + idx * 70;
                const salesH = Math.max(2, Math.round((d.salesMinor / maxMinor) * 130));
                const expH = Math.max(2, Math.round((d.expensesMinor / maxMinor) * 130));
                return (
                  <g key={d.dateIso}>
                    <rect
                      x={groupX}
                      y={155 - salesH}
                      width="18"
                      height={salesH}
                      rx="4"
                      fill={colors.brandPrimary}
                    >
                      <title>{`${d.dateIso} Sales: ${formatInr(d.salesMinor)}`}</title>
                    </rect>
                    <rect
                      x={groupX + 21}
                      y={155 - expH}
                      width="18"
                      height={expH}
                      rx="4"
                      fill={colors.warning}
                    >
                      <title>{`${d.dateIso} Expenses: ${formatInr(d.expensesMinor)}`}</title>
                    </rect>
                    <text
                      x={groupX + 19}
                      y="174"
                      textAnchor="middle"
                      fontSize="10"
                      fill={colors.textSecondary}
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        <section
          className="flex min-w-0 flex-col gap-3 rounded-2xl border p-5 lg:col-span-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Sparkles className="h-4 w-4" style={{ color: colors.brandPrimary }} />
              AI Retail Advisor
            </h2>
            <Link
              href="/copilot"
              className="text-xs font-semibold"
              style={{ color: colors.brandPrimary }}
            >
              Open Copilot →
            </Link>
          </div>

          {advisorInsights.length === 0 ? (
            <div
              className="rounded-xl border p-4 text-xs"
              style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
            >
              Inventory margins and stock levels look balanced today.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {advisorInsights.slice(0, 3).map((ins) => (
                <div
                  key={ins.id}
                  className="rounded-xl border p-3"
                  style={{
                    backgroundColor:
                      ins.severity === 'danger'
                        ? colors.dangerSoft
                        : ins.severity === 'warning'
                          ? colors.warningSoft
                          : colors.surfaceSubtle,
                    borderColor: colors.border,
                  }}
                >
                  <p className="text-xs font-bold">{ins.title}</p>
                  <p className="mt-0.5 text-xs" style={{ color: colors.textSecondary }}>
                    {ins.detail}
                  </p>
                  <p
                    className="mt-1 text-[11px] font-semibold"
                    style={{ color: colors.brandPrimary }}
                  >
                    Next: {ins.recommendedAction}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Activity & Low Stock Table */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">{dict.recentActivityTitle}</h2>
            <Link
              href="/pos"
              className="text-xs font-semibold"
              style={{ color: colors.brandPrimary }}
            >
              View POS →
            </Link>
          </div>
          {recentSales.length === 0 ? (
            <p className="mt-3 text-sm" style={{ color: colors.textSecondary }}>
              No sales recorded yet. Start from POS Billing to record your first bill.
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {recentSales.slice(0, 5).map((sale) => (
                <div
                  key={sale.id}
                  className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm"
                  style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                >
                  <div>
                    <p className="font-semibold">{sale.receiptNumber}</p>
                    <p className="text-xs" style={{ color: colors.textSecondary }}>
                      {sale.items
                        .map((i) => `${i.productName} (${i.quantity} ${i.unit})`)
                        .join(', ')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{formatInr(sale.grandTotalMinor)}</p>
                    <p
                      className="text-[11px] font-semibold uppercase"
                      style={{
                        color: sale.status === 'reversed' ? colors.danger : colors.success,
                      }}
                    >
                      {sale.status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Package className="h-4 w-4" style={{ color: colors.warning }} />
              {dict.lowStockBadge}
            </h2>
            <Link
              href="/inventory"
              className="text-xs font-semibold"
              style={{ color: colors.brandPrimary }}
            >
              Manage Stock →
            </Link>
          </div>

          {lowStockItems.length === 0 ? (
            <p className="mt-3 text-sm" style={{ color: colors.textSecondary }}>
              All tracked catalog SKUs are above reorder level.
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {lowStockItems.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm"
                  style={{ borderColor: colors.border, backgroundColor: colors.warningSoft }}
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: colors.warning }} />
                    <div>
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-xs" style={{ color: colors.textSecondary }}>
                        {dict.categories[item.category]} · Reorder at {item.reorderPoint}{' '}
                        {item.baseUnit}
                      </p>
                    </div>
                  </div>
                  <span
                    className="rounded-lg px-2.5 py-1 text-xs font-bold"
                    style={{ backgroundColor: colors.surface, color: colors.danger }}
                  >
                    {item.stockQty} {item.baseUnit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
