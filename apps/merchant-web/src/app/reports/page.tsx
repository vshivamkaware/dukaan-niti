'use client';

import { FinanceReportsView } from '../../components/FinanceReportsView';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function ReportsPage() {
  const { language, activeBusiness, activeMembership, loadContext } = useMerchantSession();
  if (!activeBusiness || !activeMembership) return null;

  return (
    <FinanceReportsView
      language={language}
      businessId={activeBusiness.id}
      membership={activeMembership}
      onUpdated={() => loadContext(activeBusiness.id)}
    />
  );
}
