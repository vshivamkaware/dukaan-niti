'use client';

import { LandingPage } from '../../components/LandingPage';
import { useMerchantSession } from '../../context/MerchantSessionContext';

export default function GuidePage() {
  const { language, setLanguage, firebaseUser } = useMerchantSession();

  return (
    <LandingPage
      language={language}
      onChangeLanguage={setLanguage}
      isAuthenticated={Boolean(firebaseUser)}
      isEmulatorMode={process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR !== 'false'}
    />
  );
}
