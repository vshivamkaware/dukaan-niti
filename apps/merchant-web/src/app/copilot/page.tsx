'use client';

import { CopilotView } from '../../components/CopilotView';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function CopilotPage() {
  const { language, activeBusiness, activeMembership, loadContext } = useMerchantSession();
  if (!activeBusiness || !activeMembership) return null;

  return (
    <CopilotView
      language={language}
      businessId={activeBusiness.id}
      membership={activeMembership}
      onLedgerUpdated={() => loadContext(activeBusiness.id)}
    />
  );
}
