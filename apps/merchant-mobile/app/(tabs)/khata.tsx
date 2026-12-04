import { getDictionary } from '@dukaan-niti/localization';
import { PhasePlaceholderTab } from '../../src/components/PhasePlaceholderTab';
import { useMerchantSession } from '../../src/context/MerchantSessionContext';

export default function KhataTab() {
  const { language } = useMerchantSession();
  return <PhasePlaceholderTab moduleTitle={getDictionary(language).navKhata} />;
}
