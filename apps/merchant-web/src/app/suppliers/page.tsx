'use client';

import { SuppliersBillsView } from '../../components/SuppliersBillsView';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function SuppliersPage() {
  const { language, activeBusiness, activeMembership, loadContext } = useMerchantSession();
  if (!activeBusiness || !activeMembership) return null;

  return (
    <SuppliersBillsView
      language={language}
      businessId={activeBusiness.id}
      membership={activeMembership}
      onUpdated={() => loadContext(activeBusiness.id)}
    />
  );
}
