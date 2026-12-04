'use client';

import { InventoryView } from '../../components/InventoryView';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function InventoryPage() {
  const { language, activeBusiness, activeMembership, loadContext } = useMerchantSession();
  if (!activeBusiness || !activeMembership) return null;

  return (
    <InventoryView
      language={language}
      businessId={activeBusiness.id}
      membership={activeMembership}
      onSummaryChanged={() => loadContext(activeBusiness.id)}
    />
  );
}
