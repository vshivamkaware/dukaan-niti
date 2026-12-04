'use client';

import { KhataView } from '../../components/KhataView';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function KhataPage() {
  const { language, activeBusiness, loadContext } = useMerchantSession();
  if (!activeBusiness) return null;

  return (
    <KhataView
      language={language}
      businessId={activeBusiness.id}
      shopName={activeBusiness.name}
      onPaymentRecorded={() => loadContext(activeBusiness.id)}
    />
  );
}
