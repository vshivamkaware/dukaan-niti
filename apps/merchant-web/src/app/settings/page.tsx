'use client';

import { SettingsStaffView } from '../../components/SettingsStaffView';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function SettingsPage() {
  const { language, setLanguage, activeBusiness, activeMembership, context, loadContext } =
    useMerchantSession();
  if (!activeBusiness || !activeMembership) return null;

  return (
    <SettingsStaffView
      language={language}
      business={activeBusiness}
      membership={activeMembership}
      staffMembers={context?.staffMembers ?? []}
      pendingInvites={context?.pendingInvites ?? []}
      onRefresh={() => loadContext(activeBusiness.id)}
      onChangeLanguage={setLanguage}
    />
  );
}
