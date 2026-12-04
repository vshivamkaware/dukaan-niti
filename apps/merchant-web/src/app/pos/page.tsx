'use client';

import { PosView } from '../../components/PosView';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function PosPage() {
  const { language, activeBusiness, loadContext } = useMerchantSession();
  if (!activeBusiness) return null;

  return (
    <PosView
      language={language}
      businessId={activeBusiness.id}
      onSalePosted={() => loadContext(activeBusiness.id)}
    />
  );
}
