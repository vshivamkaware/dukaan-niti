import type {
  BusinessRole,
  BusinessType,
  ProductCategory,
  SupportedLanguage,
  TaxMode,
} from '@dukaan-niti/domain';

export interface TranslationDictionary {
  appName: string;
  tagline: string;
  languageLabel: string;
  chooseLanguageTitle: string;
  chooseLanguageSubtitle: string;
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
  navSuppliers: string;
  navReports: string;
  navMarketing: string;
  navMore: string;
  // Auth & profile
  signInTitle: string;
  signUpTitle: string;
  signInButton: string;
  signUpButton: string;
  switchToSignUp: string;
  switchToSignIn: string;
  emailLabel: string;
  passwordLabel: string;
  fullNameLabel: string;
  signOutButton: string;
  permissionRationaleTitle: string;
  permissionRationaleBody: string;
  // Onboarding
  onboardingTitle: string;
  onboardingSubtitle: string;
  createShopTab: string;
  joinShopTab: string;
  demoShopTab: string;
  shopNameLabel: string;
  shopCategoryLabel: string;
  shopAddressLabel: string;
  shopCityLabel: string;
  shopStateLabel: string;
  shopPincodeLabel: string;
  createShopButton: string;
  inviteCodeLabel: string;
  joinShopButton: string;
  launchDemoButton: string;
  demoBannerTitle: string;
  demoBannerBody: string;
  // Dashboard
  todaySalesLabel: string;
  paymentsReceivedLabel: string;
  creditGivenLabel: string;
  expensesLabel: string;
  estimatedProfitLabel: string;
  profitDisclaimer: string;
  alertsTitle: string;
  alertsEmpty: string;
  recentActivityTitle: string;
  recentActivityEmpty: string;
  // Settings & Staff
  shopProfileTitle: string;
  saveShopProfileButton: string;
  staffTitle: string;
  inviteStaffButton: string;
  staffInviteCreated: string;
  permissionDeniedMessage: string;
  emptyShopsMessage: string;
  retryButton: string;
  comingSoonTitle: string;
  comingSoonBody: string;
  searchProductsPlaceholder: string;
  addProductButton: string;
  adjustStockButton: string;
  lowStockBadge: string;
  inStockBadge: string;
  purchaseCostLabel: string;
  sellingPriceLabel: string;
  currentStockLabel: string;
  reorderPointLabel: string;
  movementHistoryTitle: string;
  csvImportTitle: string;
  csvPreviewButton: string;
  csvCommitButton: string;
  customersTitle: string;
  addCustomerButton: string;
  searchCustomersPlaceholder: string;
  creditLimitLabel: string;
  balanceLabel: string;
  consentGranted: string;
  consentNotGranted: string;
  confirmStockAdjustmentTitle: string;
  posTitle: string;
  newSaleButton: string;
  cartEmpty: string;
  discountLabel: string;
  grandTotalLabel: string;
  reviewAndConfirmSale: string;
  postSaleButton: string;
  saveOfflineDraftButton: string;
  offlineQueueTitle: string;
  syncNowButton: string;
  khataDueListTitle: string;
  recordPaymentButton: string;
  reverseSaleButton: string;
  editProductButton: string;
  subtotalLabel: string;
  gstTaxLabel: string;
  receiptTitle: string;
  reminderDraftButton: string;
  roles: Record<BusinessRole, string>;
  categories: Record<ProductCategory, string>;
  businessTypes: Record<BusinessType, string>;
  taxModes: Record<TaxMode, string>;
}

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDictionary> = {
  en: {
    appName: 'Dukaan-Niti',
    tagline: 'AI Margin & Operations Copilot for Local Retailers',
    languageLabel: 'English',
    chooseLanguageTitle: 'Choose your preferred shop language',
    chooseLanguageSubtitle: 'You can change this anytime in Shop Settings.',
    foundationStatusTitle: 'Phase 0 Foundation Ready',
    foundationStatusBody:
      'Merchant workspace, design tokens, and Firebase Emulator bindings are configured.',
    emulatorReady: 'Local Emulator Mode',
    offlineLabel: 'Offline — showing last synced view',
    loadingLabel: 'Loading...',
    adminConsoleTitle: 'Dukaan-Niti Platform Console',
    adminConsoleSubtitle: 'Internal Operations & Tenant Governance Shell',
    navHome: 'Home',
    navCopilot: 'Copilot',
    navInventory: 'Inventory',
    navKhata: 'Khata',
    navSuppliers: 'Suppliers & Bills',
    navReports: 'Expenses & Reports',
    navMarketing: 'Marketing Studio',
    navMore: 'More',
    signInTitle: 'Sign in to your Dukaan',
    signUpTitle: 'Create your Merchant Account',
    signInButton: 'Sign In',
    signUpButton: 'Create Account',
    switchToSignUp: 'New shopkeeper? Create account',
    switchToSignIn: 'Already registered? Sign in',
    emailLabel: 'Email Address',
    passwordLabel: 'Password (min 6 characters)',
    fullNameLabel: 'Your Name',
    signOutButton: 'Sign Out',
    permissionRationaleTitle: 'Privacy & Permissions Promise',
    permissionRationaleBody:
      'Your shop data stays isolated to your business. Camera and microphone permissions are only requested later when you scan bills or speak to Copilot.',
    onboardingTitle: 'Set up your Shop Workspace',
    onboardingSubtitle: 'Create your store, join as staff with an invite code, or try Demo mode.',
    createShopTab: 'Create Shop',
    joinShopTab: 'Join with Code',
    demoShopTab: 'Try Demo',
    shopNameLabel: 'Shop Name',
    shopCategoryLabel: 'Shop Type',
    shopAddressLabel: 'Shop Address',
    shopCityLabel: 'City',
    shopStateLabel: 'State',
    shopPincodeLabel: 'Pincode (6 digits)',
    createShopButton: 'Create Shop & Open Dashboard',
    inviteCodeLabel: 'Staff Invite Code',
    joinShopButton: 'Join Shop',
    launchDemoButton: 'Launch Sample Pune Kirana Demo',
    demoBannerTitle: 'DEMO STORE — Sample Data Only',
    demoBannerBody:
      'You are viewing a clearly labelled Pune kirana demo workspace. Numbers below are sample illustrations.',
    todaySalesLabel: "Today's Sales",
    paymentsReceivedLabel: 'Payments Received',
    creditGivenLabel: 'Credit Given (Udhar)',
    expensesLabel: 'Expenses',
    estimatedProfitLabel: 'Est. Gross Profit',
    profitDisclaimer: 'Estimated gross profit = Sales minus purchase cost. Revenue is not profit.',
    alertsTitle: 'Stock, Expiry & Supplier Alerts',
    alertsEmpty: 'No alerts yet. Alerts appear once inventory and supplier bills are added.',
    recentActivityTitle: 'Recent Ledger Activity',
    recentActivityEmpty: 'No sales or ledger entries recorded yet.',
    shopProfileTitle: 'Shop Profile & Language',
    saveShopProfileButton: 'Save Shop Profile',
    staffTitle: 'Staff & Role Access',
    inviteStaffButton: 'Generate Staff Invite Code',
    staffInviteCreated: 'Share this invite code with your staff member:',
    permissionDeniedMessage: 'Only a Business Owner or Business Admin can change shop settings.',
    emptyShopsMessage: 'No shop linked to your account yet.',
    retryButton: 'Retry',
    comingSoonTitle: 'Module Ready in Next Phase',
    comingSoonBody:
      'Identity, shop setup, and staff roles are live. Inventory, POS/Khata, and AI Copilot unlock in the upcoming phases.',
    searchProductsPlaceholder: 'Search product, alias, or barcode...',
    addProductButton: '+ Add Product',
    adjustStockButton: 'Adjust Stock',
    lowStockBadge: 'Low Stock',
    inStockBadge: 'In Stock',
    purchaseCostLabel: 'Purchase Cost',
    sellingPriceLabel: 'Selling Price',
    currentStockLabel: 'Current Stock',
    reorderPointLabel: 'Reorder Point',
    movementHistoryTitle: 'Stock Movement History',
    csvImportTitle: 'Import Products via CSV',
    csvPreviewButton: 'Preview CSV Rows',
    csvCommitButton: 'Confirm & Import Valid Rows',
    customersTitle: 'Customers',
    addCustomerButton: '+ Add Customer',
    searchCustomersPlaceholder: 'Search customer name or phone...',
    creditLimitLabel: 'Credit Limit',
    balanceLabel: 'Outstanding Balance',
    consentGranted: 'WhatsApp/SMS Opt-In',
    consentNotGranted: 'No Messaging Consent',
    confirmStockAdjustmentTitle: 'Review & Confirm Stock Adjustment',
    posTitle: 'Point of Sale (Billing)',
    newSaleButton: 'New Sale',
    cartEmpty: 'Cart is empty. Tap a product to add it.',
    discountLabel: 'Discount (INR)',
    grandTotalLabel: 'Grand Total',
    reviewAndConfirmSale: 'Review & Confirm Sale',
    postSaleButton: 'Confirm & Post Sale',
    saveOfflineDraftButton: 'Save Offline Draft',
    offlineQueueTitle: 'Unsynced Offline Drafts',
    syncNowButton: 'Sync Drafts',
    khataDueListTitle: 'Khata & Receivables',
    recordPaymentButton: 'Record Payment',
    reverseSaleButton: 'Reverse Sale',
    receiptTitle: 'Sale Receipt',
    reminderDraftButton: 'Draft Reminder',
    editProductButton: 'Edit',
    subtotalLabel: 'Subtotal',
    gstTaxLabel: 'GST Tax',
    roles: {
      business_owner: 'Owner',
      business_admin: 'Admin',
      manager: 'Manager',
      cashier: 'Cashier',
      inventory_staff: 'Inventory Staff',
    },
    categories: {
      grains_pulses: 'Grains & Pulses',
      dairy_bakery: 'Dairy & Bakery',
      oils_ghee: 'Oils & Ghee',
      spices_masala: 'Spices & Masala',
      beverages_snacks: 'Beverages & Snacks',
      personal_home_care: 'Personal & Home Care',
      medicines: 'Medicines & Wellness',
      other: 'Other Items',
    },
    businessTypes: {
      kirana: 'Kirana & Provision Store',
      general_store: 'General Store',
      medical: 'Medical & Pharmacy',
      dairy: 'Dairy & Sweets',
      bakery: 'Bakery',
      hardware: 'Hardware & Electricals',
      other: 'Other Retail',
    },
    taxModes: {
      none: 'No GST (Unregistered)',
      gst_regular: 'GST Regular',
      gst_composition: 'GST Composition',
    },
  },
  mr: {
    appName: 'दुकान-नीती',
    tagline: 'स्थानिक दुकानदारांसाठी एआय नफा आणि व्यवहार सहाय्यक',
    languageLabel: 'मराठी',
    chooseLanguageTitle: 'तुमची दुकानाची भाषा निवडा',
    chooseLanguageSubtitle: 'तुम्ही सेटिंग्जमध्ये कधीही भाषा बदलू शकता.',
    foundationStatusTitle: 'टप्पा ० पायाभूत रचना तयार',
    foundationStatusBody: 'व्यापारी कार्यक्षेत्र, डिझाइन टोकन्स आणि फायरबेस एम्युलेटर जोडणी सज्ज आहे.',
    emulatorReady: 'लोकल एम्युलेटर मोड',
    offlineLabel: 'ऑफलाइन — शेवटची जतन केलेली माहिती दिसत आहे',
    loadingLabel: 'लोड होत आहे...',
    adminConsoleTitle: 'दुकान-नीती प्लॅटफॉर्म कन्सोल',
    adminConsoleSubtitle: 'अंतर्गत संचालन आणि दुकान नियंत्रण प्रणाली',
    navHome: 'होम',
    navCopilot: 'सहाय्यक',
    navInventory: 'मालसाठा',
    navKhata: 'खाते',
    navSuppliers: 'पुरवठादार आणि बिले',
    navReports: 'खर्च आणि अहवाल',
    navMarketing: 'मार्केटिंग स्टुडिओ',
    navMore: 'अधिक',
    signInTitle: 'तुमच्या दुकानात लॉगिन करा',
    signUpTitle: 'नवीन व्यापारी खाते तयार करा',
    signInButton: 'लॉगिन करा',
    signUpButton: 'खाते तयार करा',
    switchToSignUp: 'नवीन दुकानदार? खाते उघडा',
    switchToSignIn: 'आधीच खाते आहे? लॉगिन करा',
    emailLabel: 'ईमेल पत्ता',
    passwordLabel: 'पासवर्ड (किमान ६ अक्षरे)',
    fullNameLabel: 'तुमचे नाव',
    signOutButton: 'बाहेर पडा',
    permissionRationaleTitle: 'गोपनीयता आणि परवानगी माहिती',
    permissionRationaleBody:
      'तुमच्या दुकानाचा डेटा फक्त तुमच्याच व्यवसायापुरता सुरक्षित राहतो. बिल स्कॅन किंवा व्हॉइस वापरतानाच कॅमेरा/माइक परवानगी विचारली जाईल.',
    onboardingTitle: 'तुमचे दुकान सुरू करा',
    onboardingSubtitle: 'नवीन दुकान जोडा, आमंत्रण कोडने सामील व्हा किंवा डेमो पहा.',
    createShopTab: 'नवीन दुकान',
    joinShopTab: 'कोडने सामील व्हा',
    demoShopTab: 'डेमो पहा',
    shopNameLabel: 'दुकानाचे नाव',
    shopCategoryLabel: 'दुकानाचा प्रकार',
    shopAddressLabel: 'दुकानाचा पत्ता',
    shopCityLabel: 'शहर',
    shopStateLabel: 'राज्य',
    shopPincodeLabel: 'पिनकोड (६ अंकी)',
    createShopButton: 'दुकान तयार करा',
    inviteCodeLabel: 'कर्मचारी आमंत्रण कोड',
    joinShopButton: 'दुकानात सामील व्हा',
    launchDemoButton: 'पुणे किराणा डेमो दुकान सुरू करा',
    demoBannerTitle: 'डेमो दुकान — फक्त नमुना माहिती',
    demoBannerBody: 'तुम्ही नमुना पुणे किराणा डेमो पाहत आहात. ही वास्तविक विक्री आकडेवारी नाही.',
    todaySalesLabel: 'आजची विक्री',
    paymentsReceivedLabel: 'मिळालेले पैसे',
    creditGivenLabel: 'दिलेली उधारी',
    expensesLabel: 'खर्च',
    estimatedProfitLabel: 'अंदाजे ढोबळ नफा',
    profitDisclaimer: 'अंदाजे नफा = विक्री वजा खरेदी खर्च. एकूण विक्री म्हणजे नफा नव्हे.',
    alertsTitle: 'स्टॉक, मुदत आणि पुरवठादार सूचना',
    alertsEmpty: 'अद्याप कोणतीही सूचना नाही. मालसाठा आणि बिले जोडल्यावर सूचना दिसतील.',
    recentActivityTitle: 'अलीकडील व्यवहार',
    recentActivityEmpty: 'अद्याप कोणतीही विक्री किंवा खाते नोंद नाही.',
    shopProfileTitle: 'दुकानाची माहिती आणि भाषा',
    saveShopProfileButton: 'माहिती जतन करा',
    staffTitle: 'कर्मचारी आणि अधिकार',
    inviteStaffButton: 'आमंत्रण कोड तयार करा',
    staffInviteCreated: 'हा आमंत्रण कोड तुमच्या कर्मचाऱ्यासोबत शेअर करा:',
    permissionDeniedMessage: 'फक्त दुकान मालक किंवा अ‍ॅडमिनच ही माहिती बदलू शकतात.',
    emptyShopsMessage: 'तुमच्या खात्याशी अद्याप कोणतेही दुकान जोडलेले नाही.',
    retryButton: 'पुन्हा प्रयत्न करा',
    comingSoonTitle: 'पुढील टप्प्यात उपलब्ध',
    comingSoonBody:
      'लॉगिन, दुकान सेटअप आणि कर्मचारी अधिकार सुरू आहेत. मालसाठा, पीओएस आणि एआय पुढील टप्प्यात येतील.',
    searchProductsPlaceholder: 'माल, मराठी नाव किंवा बारकोड शोधा...',
    addProductButton: '+ नवीन माल जोडा',
    adjustStockButton: 'स्टॉक बदला',
    lowStockBadge: 'कमी स्टॉक',
    inStockBadge: 'उपलब्ध',
    purchaseCostLabel: 'खरेदी दर',
    sellingPriceLabel: 'विक्री दर',
    currentStockLabel: 'सध्याचा स्टॉक',
    reorderPointLabel: 'किमान मर्यादा',
    movementHistoryTitle: 'स्टॉक हालचाल इतिहास',
    csvImportTitle: 'CSV मधून माल अपलोड करा',
    csvPreviewButton: 'CSV तपासा (प्रिव्ह्यू)',
    csvCommitButton: 'योग्य नोंदी जतन करा',
    customersTitle: 'ग्राहक यादी',
    addCustomerButton: '+ नवीन ग्राहक',
    searchCustomersPlaceholder: 'ग्राहकाचे नाव किंवा फोन शोधा...',
    creditLimitLabel: 'उधारी मर्यादा',
    balanceLabel: 'येणे बाकी',
    consentGranted: 'संदेश संमती दिली',
    consentNotGranted: 'संमती नाही',
    confirmStockAdjustmentTitle: 'स्टॉक बदल तपासा आणि मंजूर करा',
    posTitle: 'बिलिंग (POS)',
    newSaleButton: 'नवीन बिल',
    cartEmpty: 'कार्ट रिकामा आहे. वस्तू जोडण्यासाठी उत्पादनावर टॅप करा.',
    discountLabel: 'सूट (रुपये)',
    grandTotalLabel: 'एकूण रक्कम',
    reviewAndConfirmSale: 'बिल तपासा आणि मंजूर करा',
    postSaleButton: 'बिल पक्के करा',
    saveOfflineDraftButton: 'ऑफलाइन मसुदा जतन करा',
    offlineQueueTitle: 'सिंक न झालेले ऑफलाइन मसुदे',
    syncNowButton: 'आता सिंक करा',
    khataDueListTitle: 'उधारी खाते (Khata)',
    recordPaymentButton: 'जमा नोंदवा',
    reverseSaleButton: 'बिल रद्द / रिव्हर्स करा',
    receiptTitle: 'विक्री पावती',
    reminderDraftButton: 'आठवण मसुदा तयार करा',
    editProductButton: 'बदला',
    subtotalLabel: 'उप-एकूण',
    gstTaxLabel: 'जीएसटी कर',
    roles: {
      business_owner: 'मालक',
      business_admin: 'अ‍ॅडमिन',
      manager: 'मॅनेजर',
      cashier: 'कॅशियर',
      inventory_staff: 'स्टॉक कर्मचारी',
    },
    categories: {
      grains_pulses: 'धान्य आणि डाळी',
      dairy_bakery: 'दूध आणि बेकरी',
      oils_ghee: 'तेल आणि तूप',
      spices_masala: 'मसाले',
      beverages_snacks: 'पेये आणि खाऊ',
      personal_home_care: 'घरगुती व वैयक्तिक साहित्य',
      medicines: 'औषधे',
      other: 'इतर वस्तू',
    },
    businessTypes: {
      kirana: 'किराणा दुकान',
      general_store: 'जनरल स्टोअर',
      medical: 'मेडिकल स्टोअर',
      dairy: 'डेअरी',
      bakery: 'बेकरी',
      hardware: 'हार्डवेअर',
      other: 'इतर दुकान',
    },
    taxModes: {
      none: 'जीएसटी नाही',
      gst_regular: 'नियमित जीएसटी',
      gst_composition: 'कंपोझिशन जीएसटी',
    },
  },
  hi: {
    appName: 'दुकान-नीति',
    tagline: 'स्थानीय दुकानदारों के लिए एआई मार्जिन और संचालन सहायक',
    languageLabel: 'हिन्दी',
    chooseLanguageTitle: 'अपनी दुकान की भाषा चुनें',
    chooseLanguageSubtitle: 'आप इसे दुकान की सेटिंग्स में कभी भी बदल सकते हैं।',
    foundationStatusTitle: 'चरण 0 आधार तैयार',
    foundationStatusBody: 'व्यापारी कार्यक्षेत्र, डिज़ाइन टोकन और फायरबेस एम्युलेटर सेटअप तैयार है।',
    emulatorReady: 'लोकल एम्युलेटर मोड',
    offlineLabel: 'ऑफलाइन — अंतिम सहेजा गया डेटा दिख रहा है',
    loadingLabel: 'लोड हो रहा है...',
    adminConsoleTitle: 'दुकान-नीति प्लेटफ़ॉर्म कंसोल',
    adminConsoleSubtitle: 'आंतरिक संचालन और स्टोर प्रबंधन शेल',
    navHome: 'होम',
    navCopilot: 'सहायक',
    navInventory: 'स्टॉक',
    navKhata: 'खाता',
    navSuppliers: 'सप्लायर और बिल',
    navReports: 'खर्च और रिपोर्ट',
    navMarketing: 'मार्केटिंग स्टूडियो',
    navMore: 'और',
    signInTitle: 'अपनी दुकान में लॉगिन करें',
    signUpTitle: 'नया व्यापारी खाता बनाएं',
    signInButton: 'लॉगिन करें',
    signUpButton: 'खाता बनाएं',
    switchToSignUp: 'नए दुकानदार? खाता बनाएं',
    switchToSignIn: 'पहले से खाता है? लॉगिन करें',
    emailLabel: 'ईमेल पता',
    passwordLabel: 'पासवर्ड (कम से कम 6 अक्षर)',
    fullNameLabel: 'आपका नाम',
    signOutButton: 'लॉगआउट',
    permissionRationaleTitle: 'गोपनीयता और अनुमति भरोसा',
    permissionRationaleBody:
      'आपकी दुकान का डेटा आपके व्यवसाय तक सुरक्षित रहता है। बिल स्कैन या वॉइस सहायक के समय ही कैमरा/माइक अनुमति मांगी जाएगी।',
    onboardingTitle: 'अपनी दुकान सेटअप करें',
    onboardingSubtitle: 'नई दुकान बनाएं, स्टाफ कोड से जुड़ें या डेमो मोड आज़माएं।',
    createShopTab: 'नई दुकान',
    joinShopTab: 'कोड से जुड़ें',
    demoShopTab: 'डेमो देखें',
    shopNameLabel: 'दुकान का नाम',
    shopCategoryLabel: 'दुकान का प्रकार',
    shopAddressLabel: 'दुकान का पता',
    shopCityLabel: 'शहर',
    shopStateLabel: 'राज्य',
    shopPincodeLabel: 'पिनकोड (6 अंक)',
    createShopButton: 'दुकान बनाएं',
    inviteCodeLabel: 'स्टाफ आमंत्रण कोड',
    joinShopButton: 'दुकान से जुड़ें',
    launchDemoButton: 'पुणे किराना डेमो शुरू करें',
    demoBannerTitle: 'डेमो स्टोर — केवल नमूना डेटा',
    demoBannerBody: 'आप नमूना पुणे किराना डेमो देख रहे हैं। ये वास्तविक लेनदेन नहीं हैं।',
    todaySalesLabel: 'आज की बिक्री',
    paymentsReceivedLabel: 'प्राप्त भुगतान',
    creditGivenLabel: 'दी गई उधारी',
    expensesLabel: 'खर्च',
    estimatedProfitLabel: 'अनुमानित सकल लाभ',
    profitDisclaimer: 'अनुमानित लाभ = बिक्री घटा खरीद लागत। कुल बिक्री लाभ नहीं है।',
    alertsTitle: 'स्टॉक, एक्सपायरी और सप्लायर अलर्ट',
    alertsEmpty: 'अभी कोई अलर्ट नहीं है। स्टॉक और बिल जोड़ने पर अलर्ट दिखेंगे।',
    recentActivityTitle: 'हालिया खाता गतिविधि',
    recentActivityEmpty: 'अभी तक कोई बिक्री या खाता प्रविष्टि नहीं है।',
    shopProfileTitle: 'दुकान प्रोफ़ाइल और भाषा',
    saveShopProfileButton: 'प्रोफ़ाइल सहेजें',
    staffTitle: 'स्टाफ और भूमिकाएं',
    inviteStaffButton: 'स्टाफ आमंत्रण कोड बनाएं',
    staffInviteCreated: 'यह आमंत्रण कोड अपने स्टाफ के साथ साझा करें:',
    permissionDeniedMessage: 'केवल मालिक या एडमिन ही दुकान की सेटिंग बदल सकते हैं।',
    emptyShopsMessage: 'आपके खाते से अभी कोई दुकान नहीं जुड़ी है।',
    retryButton: 'पुनः प्रयास करें',
    comingSoonTitle: 'अगले चरण में उपलब्ध',
    comingSoonBody: 'लॉगिन, दुकान सेटअप और स्टाफ भूमिकाएं सक्रिय हैं। स्टॉक, बिलिंग और एआई अगले चरणों में जुड़ेंगे।',
    searchProductsPlaceholder: 'उत्पाद, नाम या बारकोड खोजें...',
    addProductButton: '+ नया उत्पाद जोड़ें',
    adjustStockButton: 'स्टॉक सुधारें',
    lowStockBadge: 'कम स्टॉक',
    inStockBadge: 'उपलब्ध',
    purchaseCostLabel: 'खरीद मूल्य',
    sellingPriceLabel: 'बिक्री मूल्य',
    currentStockLabel: 'वर्तमान स्टॉक',
    reorderPointLabel: 'न्यूनतम सीमा',
    movementHistoryTitle: 'स्टॉक मूवमेंट इतिहास',
    csvImportTitle: 'CSV से उत्पाद जोड़ें',
    csvPreviewButton: 'CSV प्रीव्यू देखें',
    csvCommitButton: 'सही पंक्तियाँ आयात करें',
    customersTitle: 'ग्राहक',
    addCustomerButton: '+ नया ग्राहक',
    searchCustomersPlaceholder: 'ग्राहक का नाम या फ़ोन खोजें...',
    creditLimitLabel: 'उधार सीमा',
    balanceLabel: 'बकाया राशि',
    consentGranted: 'मैसेज सहमति है',
    consentNotGranted: 'सहमति नहीं',
    confirmStockAdjustmentTitle: 'स्टॉक बदलाव जांचें और पुष्टि करें',
    posTitle: 'बिलिंग (POS)',
    newSaleButton: 'नया बिल',
    cartEmpty: 'कार्ट खाली है। उत्पाद जोड़ने के लिए टैप करें।',
    discountLabel: 'छूट (रुपये)',
    grandTotalLabel: 'कुल राशि',
    reviewAndConfirmSale: 'बिल जांचें और पुष्टि करें',
    postSaleButton: 'बिल पक्का करें',
    saveOfflineDraftButton: 'ऑफलाइन ड्राफ्ट सहेजें',
    offlineQueueTitle: 'सिंक न हुए ऑफलाइन ड्राफ्ट',
    syncNowButton: 'अभी सिंक करें',
    khataDueListTitle: 'उधार खाता (Khata)',
    recordPaymentButton: 'भुगतान दर्ज करें',
    reverseSaleButton: 'बिल रिवर्स करें',
    receiptTitle: 'बिक्री रसीद',
    reminderDraftButton: 'रिमाइंडर ड्राफ्ट बनाएं',
    editProductButton: 'संपादित करें',
    subtotalLabel: 'उप-योग',
    gstTaxLabel: 'जीएसटी कर',
    roles: {
      business_owner: 'मालिक',
      business_admin: 'एडमिन',
      manager: 'मैनेजर',
      cashier: 'कैशियर',
      inventory_staff: 'स्टॉक स्टाफ',
    },
    categories: {
      grains_pulses: 'अनाज और दालें',
      dairy_bakery: 'डेयरी और बेकरी',
      oils_ghee: 'तेल और घी',
      spices_masala: 'मसाले',
      beverages_snacks: 'पेय और स्नैक्स',
      personal_home_care: 'घरेलू देखभाल',
      medicines: 'दवाइयां',
      other: 'अन्य सामान',
    },
    businessTypes: {
      kirana: 'किराना स्टोर',
      general_store: 'जनरल स्टोर',
      medical: 'मेडिकल स्टोर',
      dairy: 'डेयरी',
      bakery: 'बेकरी',
      hardware: 'हार्डवेयर',
      other: 'अन्य दुकान',
    },
    taxModes: {
      none: 'जीएसटी नहीं',
      gst_regular: 'नियमित जीएसटी',
      gst_composition: 'कंपोज़िशन जीएसटी',
    },
  },
  hinglish: {
    appName: 'Dukaan-Niti',
    tagline: 'Local dukaanon ke liye AI Margin aur Operations Copilot',
    languageLabel: 'Hinglish',
    chooseLanguageTitle: 'Apni dukaan ki bhasha chunein',
    chooseLanguageSubtitle: 'Aap ise Shop Settings mein kabhi bhi badal sakte hain.',
    foundationStatusTitle: 'Phase 0 Foundation Taiyaar',
    foundationStatusBody:
      'Merchant workspace, design tokens, aur Firebase Emulator setup ready hai.',
    emulatorReady: 'Local Emulator Mode',
    offlineLabel: 'Offline — last synced data dikh raha hai',
    loadingLabel: 'Load ho raha hai...',
    adminConsoleTitle: 'Dukaan-Niti Platform Console',
    adminConsoleSubtitle: 'Internal Operations & Store Governance Shell',
    navHome: 'Home',
    navCopilot: 'Copilot',
    navInventory: 'Stock',
    navKhata: 'Khata',
    navSuppliers: 'Suppliers & Bills',
    navReports: 'Expenses & Reports',
    navMarketing: 'Marketing Studio',
    navMore: 'More',
    signInTitle: 'Apni Dukaan mein Sign In karein',
    signUpTitle: 'Naya Merchant Account banayein',
    signInButton: 'Sign In',
    signUpButton: 'Account Banayein',
    switchToSignUp: 'Naye shopkeeper hain? Account banayein',
    switchToSignIn: 'Pehle se account hai? Sign In karein',
    emailLabel: 'Email Address',
    passwordLabel: 'Password (min 6 chars)',
    fullNameLabel: 'Aapka Naam',
    signOutButton: 'Sign Out',
    permissionRationaleTitle: 'Privacy aur Permission Bharosa',
    permissionRationaleBody:
      'Aapka store data sirf aapke business ke liye safe rehta hai. Camera/mic permission sirf bill scan ya voice Copilot ke time li jaati hai.',
    onboardingTitle: 'Apni Dukaan Setup karein',
    onboardingSubtitle: 'Nayi shop banayein, invite code se join karein, ya Demo try karein.',
    createShopTab: 'Create Shop',
    joinShopTab: 'Join with Code',
    demoShopTab: 'Try Demo',
    shopNameLabel: 'Shop Name',
    shopCategoryLabel: 'Shop Category',
    shopAddressLabel: 'Shop Address',
    shopCityLabel: 'City',
    shopStateLabel: 'State',
    shopPincodeLabel: 'Pincode (6 digits)',
    createShopButton: 'Shop Banayein',
    inviteCodeLabel: 'Staff Invite Code',
    joinShopButton: 'Shop Join karein',
    launchDemoButton: 'Sample Pune Kirana Demo chalayein',
    demoBannerTitle: 'DEMO STORE — Sirf Sample Data',
    demoBannerBody: 'Aap sample Pune kirana demo dekh rahe hain. Ye asli hisaab nahi hai.',
    todaySalesLabel: 'Aaj ki Bikri',
    paymentsReceivedLabel: 'Mile hue Paise',
    creditGivenLabel: 'Di hui Udhaari',
    expensesLabel: 'Kharcha',
    estimatedProfitLabel: 'Est. Gross Profit',
    profitDisclaimer: 'Est. Gross Profit = Sales minus purchase cost. Total sales profit nahi hai.',
    alertsTitle: 'Stock, Expiry & Supplier Alerts',
    alertsEmpty: 'Abhi koi alert nahi hai. Stock aur bills add karne par alerts dikhenge.',
    recentActivityTitle: 'Recent Ledger Activity',
    recentActivityEmpty: 'Abhi tak koi sale ya khata entry record nahi hui hai.',
    shopProfileTitle: 'Shop Profile & Language',
    saveShopProfileButton: 'Profile Save karein',
    staffTitle: 'Staff & Role Access',
    inviteStaffButton: 'Invite Code Banayein',
    staffInviteCreated: 'Ye invite code apne staff member ko bhejein:',
    permissionDeniedMessage: 'Sirf Business Owner ya Admin hi shop settings badal sakte hain.',
    emptyShopsMessage: 'Aapke account se abhi koi shop linked nahi hai.',
    retryButton: 'Retry',
    comingSoonTitle: 'Agle Phase mein Available',
    comingSoonBody:
      'Login, shop setup, aur staff roles live hain. Stock, POS/Khata, aur AI Copilot agle phases mein aayenge.',
    searchProductsPlaceholder: 'Product, alias, ya barcode search karein...',
    addProductButton: '+ Product Add karein',
    adjustStockButton: 'Stock Adjust karein',
    lowStockBadge: 'Low Stock',
    inStockBadge: 'In Stock',
    purchaseCostLabel: 'Khareed Rate',
    sellingPriceLabel: 'Bikri Rate',
    currentStockLabel: 'Current Stock',
    reorderPointLabel: 'Reorder Point',
    movementHistoryTitle: 'Stock Movement History',
    csvImportTitle: 'CSV se Products Import karein',
    csvPreviewButton: 'CSV Preview dekhein',
    csvCommitButton: 'Valid Rows Import karein',
    customersTitle: 'Customers',
    addCustomerButton: '+ Customer Add karein',
    searchCustomersPlaceholder: 'Customer naam ya phone search karein...',
    creditLimitLabel: 'Credit Limit',
    balanceLabel: 'Baki Balance',
    consentGranted: 'Messaging Consent Hai',
    consentNotGranted: 'Consent Nahi Hai',
    confirmStockAdjustmentTitle: 'Stock Adjustment Review & Confirm',
    posTitle: 'POS Billing',
    newSaleButton: 'Naya Bill',
    cartEmpty: 'Cart khali hai. Product tap karke add karein.',
    discountLabel: 'Discount (INR)',
    grandTotalLabel: 'Grand Total',
    reviewAndConfirmSale: 'Bill Review & Confirm',
    postSaleButton: 'Confirm & Post Sale',
    saveOfflineDraftButton: 'Offline Draft Save karein',
    offlineQueueTitle: 'Unsynced Offline Drafts',
    syncNowButton: 'Sync Now',
    khataDueListTitle: 'Khata & Udhaar',
    recordPaymentButton: 'Payment Record karein',
    reverseSaleButton: 'Sale Reverse karein',
    receiptTitle: 'Sale Receipt',
    reminderDraftButton: 'Reminder Draft banayein',
    editProductButton: 'Edit',
    subtotalLabel: 'Subtotal',
    gstTaxLabel: 'GST Tax',
    roles: {
      business_owner: 'Owner',
      business_admin: 'Admin',
      manager: 'Manager',
      cashier: 'Cashier',
      inventory_staff: 'Inventory Staff',
    },
    categories: {
      grains_pulses: 'Grains & Pulses',
      dairy_bakery: 'Dairy & Bakery',
      oils_ghee: 'Oil & Ghee',
      spices_masala: 'Spices & Masala',
      beverages_snacks: 'Drinks & Snacks',
      personal_home_care: 'Home & Personal Care',
      medicines: 'Medicines',
      other: 'Other Items',
    },
    businessTypes: {
      kirana: 'Kirana Store',
      general_store: 'General Store',
      medical: 'Medical Store',
      dairy: 'Dairy Shop',
      bakery: 'Bakery',
      hardware: 'Hardware',
      other: 'Other Shop',
    },
    taxModes: {
      none: 'No GST',
      gst_regular: 'GST Regular',
      gst_composition: 'GST Composition',
    },
  },
};

export function getDictionary(language: SupportedLanguage = 'en'): TranslationDictionary {
  return TRANSLATIONS[language];
}

export function t(
  language: SupportedLanguage,
  key: Exclude<keyof TranslationDictionary, 'roles' | 'categories' | 'businessTypes' | 'taxModes'>,
): string {
  return TRANSLATIONS[language][key];
}
