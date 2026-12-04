import type { SupportedLanguage } from '@dukaan-niti/domain';

export interface TranslationDictionary {
  appName: string;
  tagline: string;
  languageLabel: string;
  foundationStatusTitle: string;
  foundationStatusBody: string;
  emulatorReady: string;
  offlineLabel: string;
  loadingLabel: string;
  adminConsoleTitle: string;
  adminConsoleSubtitle: string;
  navHome: string;
  navCopilot: string;
  navInventory: string;
  navKhata: string;
  navMore: string;
}

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDictionary> = {
  en: {
    appName: 'Dukaan-Niti',
    tagline: 'AI Margin & Operations Copilot for Local Retailers',
    languageLabel: 'English',
    foundationStatusTitle: 'Phase 0 Foundation Ready',
    foundationStatusBody:
      'Merchant workspace, design tokens, and Firebase Emulator bindings are configured.',
    emulatorReady: 'Local Emulator Mode',
    offlineLabel: 'Offline ready',
    loadingLabel: 'Loading...',
    adminConsoleTitle: 'Dukaan-Niti Platform Console',
    adminConsoleSubtitle: 'Internal Operations & Tenant Governance Shell',
    navHome: 'Home',
    navCopilot: 'Copilot',
    navInventory: 'Inventory',
    navKhata: 'Khata',
    navMore: 'More',
  },
  mr: {
    appName: 'दुकान-नीती',
    tagline: 'स्थानिक दुकानदारांसाठी एआय नफा आणि व्यवहार सहाय्यक',
    languageLabel: 'मराठी',
    foundationStatusTitle: 'टप्पा ० पायाभूत रचना तयार',
    foundationStatusBody: 'व्यापारी कार्यक्षेत्र, डिझाइन टोकन्स आणि फायरबेस एम्युलेटर जोडणी सज्ज आहे.',
    emulatorReady: 'लोकल एम्युलेटर मोड',
    offlineLabel: 'ऑफलाइन तयार',
    loadingLabel: 'लोड होत आहे...',
    adminConsoleTitle: 'दुकान-नीती प्लॅटफॉर्म कन्सोल',
    adminConsoleSubtitle: 'अंतर्गत संचालन आणि दुकान नियंत्रण प्रणाली',
    navHome: 'होम',
    navCopilot: 'सहाय्यक',
    navInventory: 'मालसाठा',
    navKhata: 'खाते',
    navMore: 'अधिक',
  },
  hi: {
    appName: 'दुकान-नीति',
    tagline: 'स्थानीय दुकानदारों के लिए एआई मार्जिन और संचालन सहायक',
    languageLabel: 'हिन्दी',
    foundationStatusTitle: 'चरण 0 आधार तैयार',
    foundationStatusBody: 'व्यापारी कार्यक्षेत्र, डिज़ाइन टोकन और फायरबेस एम्युलेटर सेटअप तैयार है।',
    emulatorReady: 'लोकल एम्युलेटर मोड',
    offlineLabel: 'ऑफलाइन तैयार',
    loadingLabel: 'लोड हो रहा है...',
    adminConsoleTitle: 'दुकान-नीति प्लेटफ़ॉर्म कंसोल',
    adminConsoleSubtitle: 'आंतरिक संचालन और स्टोर प्रबंधन शेल',
    navHome: 'होम',
    navCopilot: 'सहायक',
    navInventory: 'स्टॉक',
    navKhata: 'खाता',
    navMore: 'और',
  },
  hinglish: {
    appName: 'Dukaan-Niti',
    tagline: 'Local dukaanon ke liye AI Margin aur Operations Copilot',
    languageLabel: 'Hinglish',
    foundationStatusTitle: 'Phase 0 Foundation Taiyaar',
    foundationStatusBody:
      'Merchant workspace, design tokens, aur Firebase Emulator setup ready hai.',
    emulatorReady: 'Local Emulator Mode',
    offlineLabel: 'Offline ready',
    loadingLabel: 'Load ho raha hai...',
    adminConsoleTitle: 'Dukaan-Niti Platform Console',
    adminConsoleSubtitle: 'Internal Operations & Store Governance Shell',
    navHome: 'Home',
    navCopilot: 'Copilot',
    navInventory: 'Stock',
    navKhata: 'Khata',
    navMore: 'More',
  },
};

export function getDictionary(language: SupportedLanguage = 'en'): TranslationDictionary {
  return TRANSLATIONS[language];
}

export function t(language: SupportedLanguage, key: keyof TranslationDictionary): string {
  return TRANSLATIONS[language][key];
}
