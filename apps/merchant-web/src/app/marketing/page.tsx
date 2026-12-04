'use client';

import { MarketingStudioView } from '../../components/MarketingStudioView';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function MarketingPage() {
  const { language, activeBusiness, activeMembership } = useMerchantSession();
  if (!activeBusiness || !activeMembership) return null;

  return (
    <MarketingStudioView
      language={language}
      businessId={activeBusiness.id}
      membership={activeMembership}
    />
  );
}
