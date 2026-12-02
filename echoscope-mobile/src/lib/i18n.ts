import type { LanguageCode } from './types';

export interface MobileTranslations {
  appName: string;
  navAnalysis: string;
  navPhonebook: string;
  navCache: string;
  navRecovery: string;
  uploadContactsBtn: string;
  signOutBtn: string;
  timeframeHeading: string;
  timeframeDesc: string;
  timeframe7: string;
  timeframe14: string;
  timeframe21: string;
  timeframe30: string;
  pruneBtn: string;
  kpiContacts: string;
  kpiInteractions: string;
  kpiTopShare: string;
  kpiInactive: string;
  statusActive: string;
  statusInactive: string;
  daysAgo: string;
  today: string;
  filterPlaceholder: string;
  emptyContactsTitle: string;
  emptyContactsDesc: string;
  cacheTitle: string;
  cacheDesc: string;
  enterPinPrompt: string;
  unlockCache: string;
  lockCache: string;
  cantAccessCache: string;
  requestFromDbLink: string;
  restoreToPhone: string;
  searchCache: string;
  recoveryTitle: string;
  recoveryDesc: string;
  systemWaitWindow: string;
  loggedIdentity: string;
  hoursLabel: string;
  submitRequestBtn: string;
  reasonLabel: string;
  memoryClueLabel: string;
  memoryCluePlaceholder: string;
  searchDatabaseBtn: string;
  lockedNotice: string;
  unlockedNotice: string;
  activePhonebook: string;
  searchPhonebook: string;
  authSubtitle: string;
  tabSignIn: string;
  tabRegister: string;
  signInBtn: string;
  registerBtn: string;
  orDivider: string;
  googleRegisterBtn: string;
  googleSignInBtn: string;
  setupCachePinTitle: string;
  setupCachePinDesc: string;
  saveCachePinBtn: string;
  menuTitle: string;
  menuHome: string;
  menuUpload: string;
  menuAnalysis: string;
  menuPhonebook: string;
  menuCache: string;
  menuRecovery: string;
  menuBackToStart: string;
  exportActiveVcfBtn: string;
  privacyConsentLabel: string;
  changePinBtn: string;
  currentPinPrompt: string;
  newPinPrompt: string;
  saveNewPinBtn: string;
  pinBannerTitle: string;
  pinBannerBtn: string;
  importFromAndroidBtn: string;
  pickFileBtn: string;
  loadSampleBtn: string;
  uploadExplainTitle: string;
  uploadExplainBody: string;
  modeServer: string;
  modeOffline: string;
}

export const DICTIONARY: Record<LanguageCode, MobileTranslations> = {
  en: {
    appName: 'Echoscope',
    navAnalysis: 'Analysis',
    navPhonebook: 'Phonebook',
    navCache: 'Cache',
    navRecovery: 'Recovery',
    uploadContactsBtn: 'Upload Contacts & CSV',
    signOutBtn: 'Sign Out',
    timeframeHeading: 'Inactivity Threshold',
    timeframeDesc:
      'Choose how long without communication before a number is removed from your active list and moved to your private Cache. Export the updated .vcf file and re-import it on Android.',
    timeframe7: '7d',
    timeframe14: '14d',
    timeframe21: '21d',
    timeframe30: '30d',
    pruneBtn: 'Move Inactive to Cache',
    kpiContacts: 'Active Contacts',
    kpiInteractions: 'Total SMS & Calls',
    kpiTopShare: 'Highest Share',
    kpiInactive: 'Inactive Found',
    statusActive: 'Active',
    statusInactive: 'Inactive',
    daysAgo: 'd ago',
    today: 'Today',
    filterPlaceholder: 'Filter contacts by name or phone...',
    emptyContactsTitle: 'No phone numbers loaded yet',
    emptyContactsDesc:
      'Import directly from your Android Contacts or upload a CSV/VCF file to analyze communication share, move inactive numbers to Cache, and export active contacts (.vcf).',
    cacheTitle: 'Personal Cache',
    cacheDesc:
      'Encrypted storage protected by your 4–8 digit PIN. Contacts moved from your active list appear here so you can search and restore them.',
    enterPinPrompt: 'Enter Your Cache PIN (4–8 digits)',
    unlockCache: 'Unlock Cache',
    lockCache: 'Lock Cache',
    cantAccessCache: 'Unable to access Cache directly?',
    requestFromDbLink: 'Open DB Recovery Request',
    restoreToPhone: 'Restore to Active List',
    searchCache: 'Search saved name or phone in Cache...',
    recoveryTitle: 'Database Recovery Request',
    recoveryDesc:
      'If direct Cache access failed, submit a recovery request. It unlocks after the configured wait period and lets you search using how you saved the contact.',
    systemWaitWindow: 'Wait Window',
    loggedIdentity: 'Account & Device',
    hoursLabel: 'Hours',
    submitRequestBtn: 'Submit Recovery Request',
    reasonLabel: 'Why did direct Cache access fail?',
    memoryClueLabel: 'Saved name clue or last 3+ phone digits',
    memoryCluePlaceholder: 'e.g. Tailoring, Fundi, or 0004...',
    searchDatabaseBtn: 'Verify & Search',
    lockedNotice: 'Waiting for cooldown period before clue search unlocks.',
    unlockedNotice: 'Unlocked. Enter at least 3 characters or 3+ phone digits.',
    activePhonebook: 'Active Phonebook',
    searchPhonebook: 'Search active contacts...',
    authSubtitle:
      'Register your private account or sign in to analyze Android contacts and CSV communication logs.',
    tabSignIn: 'Sign In',
    tabRegister: 'Register',
    signInBtn: 'Sign In to Echoscope',
    registerBtn: 'Create My Account',
    orDivider: 'Or use Google Account (Server Mode)',
    googleRegisterBtn: 'Register with Google Account',
    googleSignInBtn: 'Sign in with Google Account',
    setupCachePinTitle: 'Create Your Personal Cache PIN',
    setupCachePinDesc:
      'Set a 4–8 digit PIN to protect your private Cache before archiving inactive numbers.',
    saveCachePinBtn: 'Save 4–8 Digit PIN',
    menuTitle: 'Echoscope Menu',
    menuHome: 'Home (Overview)',
    menuUpload: 'Step 1 · Import Contacts & CSV',
    menuAnalysis: 'Step 2 · Communication Analysis',
    menuPhonebook: 'Step 3 · Active Phonebook',
    menuCache: 'Step 4 · Personal Cache',
    menuRecovery: 'Step 5 · Database Recovery',
    menuBackToStart: 'Back to Start (Sign Out)',
    exportActiveVcfBtn: 'Export active contacts (.vcf)',
    privacyConsentLabel:
      'I consent to private analysis of my uploaded contacts and communication counts per my account.',
    changePinBtn: 'Change PIN',
    currentPinPrompt: 'Current Cache PIN (4–8 digits)',
    newPinPrompt: 'New Cache PIN (4–8 digits)',
    saveNewPinBtn: 'Update Cache PIN',
    pinBannerTitle: 'Create your 4–8 digit Cache PIN to protect archived contacts.',
    pinBannerBtn: 'Create PIN',
    importFromAndroidBtn: 'Import from Android Phonebook',
    pickFileBtn: 'Pick .csv or .vcf File',
    loadSampleBtn: 'Load Sample CSV (5 Contacts)',
    uploadExplainTitle: 'How SMS & Call Counts Work',
    uploadExplainBody:
      'Android restricts third-party apps from reading private SMS/call logs directly. Phone numbers come from your Android Contacts or .vcf, while SMS/call counts use CSV format: Name, Phone, SMSCount, CallCount, DaysAgo.',
    modeServer: 'Server Sync',
    modeOffline: 'On-Device Android',
  },
  sw: {
    appName: 'Echoscope',
    navAnalysis: 'Uchambuzi',
    navPhonebook: 'Majina',
    navCache: 'Cache',
    navRecovery: 'Maombi DB',
    uploadContactsBtn: 'Pakia Contacts & CSV',
    signOutBtn: 'Toka',
    timeframeHeading: 'Muda wa Kutowasiliana',
    timeframeDesc:
      'Chagua muda bila mawasiliano kabla namba haijaondolewa kwenye orodha active na kuhamishiwa Cache yako binafsi. Hamisha faili la .vcf na ulipakie tena kwenye simu.',
    timeframe7: '7d',
    timeframe14: '14d',
    timeframe21: '21d',
    timeframe30: '30d',
    pruneBtn: 'Hamisha Wasioactive -> Cache',
    kpiContacts: 'Namba Active',
    kpiInteractions: 'Jumla SMS & Simu',
    kpiTopShare: 'Asilimia ya Juu',
    kpiInactive: 'Zisizoactive',
    statusActive: 'Active',
    statusInactive: 'Hauwasiliani',
    daysAgo: 'd zilizopita',
    today: 'Leo',
    filterPlaceholder: 'Tafuta kwa jina au namba...',
    emptyContactsTitle: 'Hakuna namba zilizopakiwa bado',
    emptyContactsDesc:
      'Vuta majina kutoka simu yako ya Android au pakia faili la CSV/VCF ili kuhesabu asilimia za mawasiliano, kuhamisha zisizoactive kwenda Cache, na kutoa faili la active (.vcf).',
    cacheTitle: 'Cache Yako Binafsi',
    cacheDesc:
      'Hifadhi iliyosimbwa na kulindwa kwa PIN yako ya tarakimu 4–8. Namba zilizohamishwa kutoka orodha active huonekana hapa ili uzitafute na kuzirejesha.',
    enterPinPrompt: 'Weka PIN yako ya Cache (tarakimu 4–8)',
    unlockCache: 'Fungua Cache',
    lockCache: 'Funga Cache',
    cantAccessCache: 'Umeshindwa kufungua Cache moja kwa moja?',
    requestFromDbLink: 'Omba Kutoka Database ya Mfumo',
    restoreToPhone: 'Rudisha Kwenye Orodha Active',
    searchCache: 'Tafuta jina au namba kwenye Cache...',
    recoveryTitle: 'Maombi ya Kurejesha Database',
    recoveryDesc:
      'Kama umeshindwa kufungua Cache, tuma ombi. Litafunguka baada ya muda wa kusubiri kuisha kisha andika jina ulivyolisevu.',
    systemWaitWindow: 'Muda wa Kusubiri',
    loggedIdentity: 'Akaunti & Kifaa',
    hoursLabel: 'Masaa',
    submitRequestBtn: 'Tuma Ombi la Database',
    reasonLabel: 'Kwa nini umeshindwa kufungua Cache?',
    memoryClueLabel: 'Jina unalokumbuka au tarakimu 3+ za mwisho',
    memoryCluePlaceholder: 'Mfano: Fundi, Tailoring, au 0004...',
    searchDatabaseBtn: 'Thibitisha & Tafuta',
    lockedNotice: 'Inasubiri muda wa mfumo uishe kabla ya kutafuta.',
    unlockedNotice: 'Muda umeisha. Weka angalau herufi 3 au tarakimu 3+ za mwisho.',
    activePhonebook: 'Orodha ya Majina Active',
    searchPhonebook: 'Tafuta namba kwenye orodha active...',
    authSubtitle:
      'Fungua akaunti au ingia ili kuchambua contacts za Android na idadi ya mawasiliano ya CSV.',
    tabSignIn: 'Ingia',
    tabRegister: 'Jisajili',
    signInBtn: 'Ingia Echoscope',
    registerBtn: 'Fungua Akaunti Yangu',
    orDivider: 'Au tumia Google Account (Server Mode)',
    googleRegisterBtn: 'Jisajili kwa Google Account',
    googleSignInBtn: 'Ingia kwa Google Account',
    setupCachePinTitle: 'Weka PIN Yako ya Cache',
    setupCachePinDesc:
      'Weka PIN ya tarakimu 4–8 kulinda Cache yako kabla ya kuhifadhi namba zisizoactive.',
    saveCachePinBtn: 'Hifadhi PIN (4–8)',
    menuTitle: 'Menyu ya Echoscope',
    menuHome: 'Nyumbani (Mwanzo)',
    menuUpload: 'Hatua 1 · Pakia Contacts & CSV',
    menuAnalysis: 'Hatua 2 · Uchambuzi wa Mawasiliano',
    menuPhonebook: 'Hatua 3 · Majina Active',
    menuCache: 'Hatua 4 · Cache Binafsi',
    menuRecovery: 'Hatua 5 · Maombi ya Database',
    menuBackToStart: 'Rudi Mwanzoni (Toka)',
    exportActiveVcfBtn: 'Pakua active contacts (.vcf)',
    privacyConsentLabel:
      'Nakubali uchambuzi wa faragha wa contacts na idadi ya mawasiliano yangu kwa akaunti yangu pekee.',
    changePinBtn: 'Badili PIN',
    currentPinPrompt: 'PIN ya Sasa ya Cache (tarakimu 4–8)',
    newPinPrompt: 'PIN Mpya ya Cache (tarakimu 4–8)',
    saveNewPinBtn: 'Sasisha PIN ya Cache',
    pinBannerTitle: 'Weka PIN ya Cache (tarakimu 4–8) kulinda namba zilizohamishwa.',
    pinBannerBtn: 'Weka PIN',
    importFromAndroidBtn: 'Vuta Kutoka Contacts za Simu',
    pickFileBtn: 'Chagua Faili (.csv au .vcf)',
    loadSampleBtn: 'Tumia CSV ya Mfano (Namba 5)',
    uploadExplainTitle: 'Jinsi Idadi ya SMS & Simu Inavyofanya Kazi',
    uploadExplainBody:
      'Android inazuia app za kawaida kusoma SMS/call logs moja kwa moja. Majina na namba hutoka kwenye Android Contacts au .vcf, na idadi ya SMS/simu hutumia muundo wa CSV: Name, Phone, SMSCount, CallCount, DaysAgo.',
    modeServer: 'Seva (Online)',
    modeOffline: 'Ndani ya Simu (Offline)',
  },
};
