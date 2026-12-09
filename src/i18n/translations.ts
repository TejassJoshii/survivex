import type { EmergencyCategory, LanguageCode } from '../shared/contracts';

export interface UiStrings {
  appName: string;
  tagline: string;
  online: string;
  offline: string;
  lowPower: string;
  lowPowerOn: string;
  pendingSync: string;
  navSos: string;
  navTracker: string;
  navLifeGuard: string;
  navBlackout: string;
  navShelters: string;
  sosButtonLabel: string;
  sosButtonSub: string;
  sosCreatedBanner: string;
  silentSosLabel: string;
  silentSosDesc: string;
  optionalDetailsTitle: string;
  voiceInputLabel: string;
  voiceListening: string;
  voiceUnsupported: string;
  smsFallbackBtn: string;
  copySmsBtn: string;
  offlineHonestyWarning: string;
  deliveredBadge: string;
  queuedOfflineBadge: string;
  acknowledgedBadge: string;
  syncingBadge: string;
  failedBadge: string;
  localOnlyBadge: string;
  retrySyncNow: string;
  trackerTitle: string;
  trackerEmpty: string;
  lifeguardTitle: string;
  lifeguardSubtitle: string;
  lifeguardPlaceholder: string;
  lifeguardAnalyzeBtn: string;
  yes: string;
  no: string;
  attachToIncidentBtn: string;
  blackoutTitle: string;
  blackoutSubtitle: string;
  generateQrTab: string;
  scanRelayTab: string;
  sheltersTitle: string;
  sheltersSubtitle: string;
  categories: Record<EmergencyCategory, string>;
}

export const UI_TRANSLATIONS: Record<LanguageCode, UiStrings> = {
  en: {
    appName: 'AEGIS Citizen',
    tagline: 'Offline-First Emergency Portal',
    online: 'ONLINE',
    offline: 'OFFLINE',
    lowPower: 'Low Power',
    lowPowerOn: 'Low Power ON',
    pendingSync: 'Pending Sync',
    navSos: 'QuickSOS',
    navTracker: 'Tracker',
    navLifeGuard: 'LifeGuard AI',
    navBlackout: 'Blackout QR',
    navShelters: 'Shelters',
    sosButtonLabel: 'TAP FOR SOS',
    sosButtonSub: 'Instant alert • No forms required',
    sosCreatedBanner: 'Incident Created Locally',
    silentSosLabel: 'Silent SOS',
    silentSosDesc: 'No sound, flash, or vibration',
    optionalDetailsTitle: 'Optional Details (After or Before SOS)',
    voiceInputLabel: 'Voice Note',
    voiceListening: 'Listening...',
    voiceUnsupported: 'Voice unavailable — type below',
    smsFallbackBtn: 'Send via SMS (112)',
    copySmsBtn: 'Copy SMS Text',
    offlineHonestyWarning:
      'Device is offline. SOS is saved locally and queued — NOT yet delivered to responders. Use SMS fallback or Blackout QR relay.',
    deliveredBadge: 'Delivered to Command',
    queuedOfflineBadge: 'Queued Offline — Not Delivered Yet',
    acknowledgedBadge: 'Responder Assigned',
    syncingBadge: 'Syncing...',
    failedBadge: 'Sync Failed — Retrying',
    localOnlyBadge: 'Saved Locally Only',
    retrySyncNow: 'Retry Sync Now',
    trackerTitle: 'Rescue Tracker',
    trackerEmpty: 'No active SOS incidents on this device.',
    lifeguardTitle: 'LifeGuard AI',
    lifeguardSubtitle: 'Offline verified triage & first-aid assistant',
    lifeguardPlaceholder: 'Describe situation (e.g. heavy bleeding, trapped, flood, chest pain)...',
    lifeguardAnalyzeBtn: 'Assess Situation',
    yes: 'YES',
    no: 'NO',
    attachToIncidentBtn: 'Save Severity to Active SOS',
    blackoutTitle: 'Blackout Protocol',
    blackoutSubtitle: 'Peer QR relay when network & towers are down',
    generateQrTab: 'My SOS QR Beacon',
    scanRelayTab: 'Scan & Relay Peer QR',
    sheltersTitle: 'Shelter Recommendations',
    sheltersSubtitle: 'Member 3 verified safe zones (cached for offline)',
    categories: {
      medical: 'Medical',
      trapped: 'Trapped',
      fire: 'Fire',
      flood: 'Flood',
      earthquake: 'Earthquake',
      violence: 'Safety / Threat',
      supplies: 'Food / Water',
      other: 'Other'
    }
  },
  hi: {
    appName: 'एजिस नागरिक',
    tagline: 'ऑफलाइन-फर्स्ट आपातकालीन पोर्टल',
    online: 'ऑनलाइन',
    offline: 'ऑफलाइन',
    lowPower: 'लो पावर',
    lowPowerOn: 'लो पावर चालू',
    pendingSync: 'सिंक बाकी',
    navSos: 'क्विक SOS',
    navTracker: 'ट्रैकर',
    navLifeGuard: 'लाइफगार्ड AI',
    navBlackout: 'ब्लैकआउट QR',
    navShelters: 'आश्रय',
    sosButtonLabel: 'SOS दबाएं',
    sosButtonSub: 'तुरंत अलर्ट • कोई फॉर्म जरूरी नहीं',
    sosCreatedBanner: 'आपातकाल डिवाइस पर सहेजा गया',
    silentSosLabel: 'साइलेंट SOS',
    silentSosDesc: 'कोई आवाज या कंपन नहीं',
    optionalDetailsTitle: 'वैकल्पिक जानकारी',
    voiceInputLabel: 'आवाज से लिखें',
    voiceListening: 'सुन रहा है...',
    voiceUnsupported: 'वॉइस उपलब्ध नहीं — नीचे लिखें',
    smsFallbackBtn: 'SMS से भेजें (112)',
    copySmsBtn: 'SMS कॉपी करें',
    offlineHonestyWarning:
      'नेटवर्क बंद है। SOS डिवाइस में सुरक्षित है — अभी बचाव दल तक पहुंचा नहीं है। SMS या ब्लैकआउट QR रिले का उपयोग करें।',
    deliveredBadge: 'कमांड को प्राप्त हुआ',
    queuedOfflineBadge: 'ऑफलाइन कतार में — अभी डिलीवर नहीं',
    acknowledgedBadge: 'बचाव दल नियुक्त',
    syncingBadge: 'सिंक हो रहा है...',
    failedBadge: 'सिंक विफल — पुनः प्रयास',
    localOnlyBadge: 'केवल स्थानीय डिवाइस में',
    retrySyncNow: 'अभी सिंक करें',
    trackerTitle: 'रेस्क्यू ट्रैकर',
    trackerEmpty: 'इस डिवाइस पर कोई सक्रिय SOS नहीं है।',
    lifeguardTitle: 'लाइफगार्ड AI',
    lifeguardSubtitle: 'ऑफलाइन प्राथमिक उपचार और ट्राइएज सहायक',
    lifeguardPlaceholder: 'स्थिति बताएं (जैसे: ज्यादा खून बहना, मलबे में फंसे, बाढ़, आग)...',
    lifeguardAnalyzeBtn: 'स्थिति जांचें',
    yes: 'हाँ',
    no: 'नहीं',
    attachToIncidentBtn: 'सक्रिय SOS में गंभीरता जोड़ें',
    blackoutTitle: 'ब्लैकआउट प्रोटोकॉल',
    blackoutSubtitle: 'नेटवर्क बंद होने पर QR से मदद रिले करें',
    generateQrTab: 'मेरा SOS QR कोड',
    scanRelayTab: 'दूसरों का QR स्कैन करें',
    sheltersTitle: 'आश्रय सुझाव',
    sheltersSubtitle: 'सदस्य 3 द्वारा सत्यापित सुरक्षित आश्रय',
    categories: {
      medical: 'चिकित्सा',
      trapped: 'फंसा हुआ',
      fire: 'आग',
      flood: 'बाढ़',
      earthquake: 'भूकंप',
      violence: 'सुरक्षा खतरा',
      supplies: 'भोजन / पानी',
      other: 'अन्य'
    }
  },
  mr: {
    appName: 'एजिस नागरिक',
    tagline: 'ऑफलाइन-फर्स्ट आपत्कालीन पोर्टल',
    online: 'ऑनलाइन',
    offline: 'ऑफलाइन',
    lowPower: 'लो पॉवर',
    lowPowerOn: 'लो पॉवर चालू',
    pendingSync: 'सिंक बाकी',
    navSos: 'क्विक SOS',
    navTracker: 'ट्रॅकर',
    navLifeGuard: 'लाइफगार्ड AI',
    navBlackout: 'ब्लॅकआउट QR',
    navShelters: 'निवारा',
    sosButtonLabel: 'SOS दाबा',
    sosButtonSub: 'त्वरित अलर्ट • फॉर्म आवश्यक नाही',
    sosCreatedBanner: 'घटना डिव्हाइसवर जतन केली',
    silentSosLabel: 'सायलेंट SOS',
    silentSosDesc: 'आवाज किंवा कंपन नाही',
    optionalDetailsTitle: 'ऐच्छिक माहिती',
    voiceInputLabel: 'आवाजाने नोंदवा',
    voiceListening: 'ऐकत आहे...',
    voiceUnsupported: 'व्हॉइस उपलब्ध नाही — खाली लिहा',
    smsFallbackBtn: 'SMS द्वारे पाठवा (112)',
    copySmsBtn: 'SMS मजकूर कॉपी करा',
    offlineHonestyWarning:
      'नेटवर्क बंद आहे. SOS डिव्हाइसवर जतन आहे — अद्याप मदत पथकापर्यंत पोहोचलेला नाही. SMS किंवा ब्लॅकआउट QR रिले वापरा.',
    deliveredBadge: 'कमांडला प्राप्त',
    queuedOfflineBadge: 'ऑफलाइन रांगेत — अद्याप पोहोचलेले नाही',
    acknowledgedBadge: 'बचाव पथक नेमले',
    syncingBadge: 'सिंक होत आहे...',
    failedBadge: 'सिंक अयशस्वी — पुन्हा प्रयत्न',
    localOnlyBadge: 'फक्त डिव्हाइसवर जतन',
    retrySyncNow: 'आता सिंक करा',
    trackerTitle: 'रेस्क्यू ट्रॅकर',
    trackerEmpty: 'या डिव्हाइसवर कोणतीही सक्रिय SOS घटना नाही.',
    lifeguardTitle: 'लाइफगार्ड AI',
    lifeguardSubtitle: 'ऑफलाइन प्रथमोपचार व ट्रायज मदतनीस',
    lifeguardPlaceholder: 'परिस्थिती लिहा (उदा. जास्त रक्तस्त्राव, ढिगाऱ्याखाली अडकले, पूर, आग)...',
    lifeguardAnalyzeBtn: 'परिस्थिती तपासा',
    yes: 'होय',
    no: 'नाही',
    attachToIncidentBtn: 'सक्रिय SOS मध्ये तीव्रता जोडा',
    blackoutTitle: 'ब्लॅकआउट प्रोटोकॉल',
    blackoutSubtitle: 'नेटवर्क बंद असताना QR द्वारे मदत पुढे पाठवा',
    generateQrTab: 'माझा SOS QR कोड',
    scanRelayTab: 'इतरांचा QR स्कॅन करा',
    sheltersTitle: 'सुरक्षित निवारा केंद्र',
    sheltersSubtitle: 'सदस्य 3 कडून प्रमाणित निवारे',
    categories: {
      medical: 'वैद्यकीय',
      trapped: 'अडकलेले',
      fire: 'आग',
      flood: 'पूर',
      earthquake: 'भूकंप',
      violence: 'सुरक्षा धोका',
      supplies: 'अन्न / पाणी',
      other: 'इतर'
    }
  }
};
