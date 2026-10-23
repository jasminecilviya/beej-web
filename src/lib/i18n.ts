import type { Language } from "../../shared/types.ts";

export interface Dictionary {
  tagline: string;
  field: string;
  result: string;
  advisor: string;
  history: string;
  settings: string;

  yourField: string;
  yourFieldSub: string;
  location: string;
  state: string;
  district: string;
  season: string;
  kharif: string;
  rabi: string;
  zaid: string;
  landAcres: string;
  water: string;
  rainfed: string;
  limited: string;
  assured: string;
  budget: string;
  risk: string;
  low: string;
  medium: string;
  high: string;

  soilTitle: string;
  soilSub: string;
  soilN: string;
  soilP: string;
  soilK: string;
  soilPh: string;
  haveLabReport: string;
  notTested: string;

  climateTitle: string;
  climateSub: string;
  temperature: string;
  humidity: string;
  rainfall: string;
  useDistrictAvg: string;

  preferredCrop: string;
  preferredCropHint: string;
  none: string;

  analyse: string;
  analysing: string;

  bestMatches: string;
  matchScore: string;
  confidence: string;
  whyThis: string;
  whyNot: string;
  economics: string;
  seasonPlan: string;
  runnersUp: string;
  blockersTitle: string;

  netMargin: string;
  cost: string;
  expectedYield: string;
  price: string;
  roi: string;
  breakEven: string;
  perAcre: string;
  seasonTotal: string;

  saveThis: string;
  saved: string;
  recordOutcome: string;
  askAnything: string;
  askPlaceholder: string;
  speak: string;
  listen: string;
  stopListening: string;
  thinking: string;

  dataQuality: string;
  baselinePrices: string;
  disclaimer: string;
  engineLine: string;
  saveFailed: string;
  dbNote: string;
  language: string;
  theme: string;
  reset: string;
}

const en: Dictionary = {
  tagline: "Field-first crop advisor",
  field: "My field",
  result: "Recommendation",
  advisor: "Ask Beej",
  history: "My records",
  settings: "Settings",

  yourField: "Tell Beej about your field",
  yourFieldSub: "Seven numbers decide the ranking. Everything here is editable and nothing leaves your device unless you save it.",
  location: "Location",
  state: "State",
  district: "District",
  season: "Season",
  kharif: "Kharif (monsoon)",
  rabi: "Rabi (winter)",
  zaid: "Zaid (summer)",
  landAcres: "Land (acres)",
  water: "Water availability",
  rainfed: "Rainfed only",
  limited: "Limited irrigation",
  assured: "Assured irrigation",
  budget: "Season budget (₹ per acre)",
  risk: "Risk appetite",
  low: "Prefer safe",
  medium: "Balanced",
  high: "Can take risk",

  soilTitle: "Soil test",
  soilSub: "From a lab report if you have one — otherwise use district estimates and the ranking will say so.",
  soilN: "Nitrogen (N)",
  soilP: "Phosphorus (P)",
  soilK: "Potassium (K)",
  soilPh: "pH",
  haveLabReport: "I have a lab report",
  notTested: "Not tested — estimate for me",

  climateTitle: "Climate",
  climateSub: "Temperature, humidity and seasonal rainfall. These cannot be changed, so they act as hard filters.",
  temperature: "Avg temperature (°C)",
  humidity: "Humidity (%)",
  rainfall: "Seasonal rainfall (mm)",
  useDistrictAvg: "Use district averages",

  preferredCrop: "A crop you're already considering",
  preferredCropHint: "Beej will tell you why it did or didn't make the top three.",
  none: "No preference",

  analyse: "Rank my crops",
  analysing: "Running the model…",

  bestMatches: "Best matches for your field",
  matchScore: "Match",
  confidence: "Confidence",
  whyThis: "Why this scored here",
  whyNot: "Why not",
  economics: "Season economics",
  seasonPlan: "Season plan",
  runnersUp: "Next best options",
  blockersTitle: "Weakest conditions",

  netMargin: "Net margin",
  cost: "Cost",
  expectedYield: "Expected yield",
  price: "Price",
  roi: "Return on cost",
  breakEven: "Break-even price",
  perAcre: "per acre",
  seasonTotal: "on your land",

  saveThis: "Save to my records",
  saved: "Saved",
  recordOutcome: "Record what actually happened",
  askAnything: "Ask anything about this recommendation",
  askPlaceholder: "e.g. What if it rains less? Or: why not cotton?",
  speak: "Read aloud",
  listen: "Speak",
  stopListening: "Stop",
  thinking: "Thinking…",

  dataQuality: "Data quality",
  baselinePrices: "Planning baseline, not a live mandi quote",
  disclaimer:
    "Beej is a decision aid, not an agronomy authority. Confirm inputs, doses and prices with your local Krishi Vigyan Kendra or block agriculture officer before spending money.",
  engineLine: "Ranked by",
  saveFailed: "Could not save — check your connection and try again.",
  dbNote: "Records are stored against an anonymous ID on this device. There is no account yet.",
  language: "Language",
  theme: "Theme",
  reset: "Reset",
};

const hi: Dictionary = {
  ...en,
  tagline: "खेत-केंद्रित फसल सलाहकार",
  field: "मेरा खेत",
  result: "सिफ़ारिश",
  advisor: "बीज से पूछें",
  history: "मेरे रिकॉर्ड",
  settings: "सेटिंग",
  yourField: "अपने खेत के बारे में बताएँ",
  yourFieldSub: "सात आँकड़े रैंकिंग तय करते हैं। सब कुछ बदला जा सकता है; सेव न करें तो कुछ भी आपके फ़ोन से बाहर नहीं जाता।",
  location: "स्थान",
  state: "राज्य",
  district: "ज़िला",
  season: "मौसम",
  kharif: "खरीफ़ (मानसून)",
  rabi: "रबी (सर्दी)",
  zaid: "ज़ायद (गर्मी)",
  landAcres: "ज़मीन (एकड़)",
  water: "पानी की उपलब्धता",
  rainfed: "केवल बारिश",
  limited: "सीमित सिंचाई",
  assured: "पक्की सिंचाई",
  budget: "मौसम का बजट (₹ प्रति एकड़)",
  risk: "जोखिम",
  low: "सुरक्षित चाहिए",
  medium: "संतुलित",
  high: "जोखिम ले सकते हैं",
  soilTitle: "मिट्टी जाँच",
  soilSub: "लैब रिपोर्ट हो तो वही डालें, वरना ज़िले का अनुमान — रैंकिंग इसे बता देगी।",
  soilN: "नाइट्रोजन (N)",
  soilP: "फ़ॉस्फ़ोरस (P)",
  soilK: "पोटैशियम (K)",
  soilPh: "पीएच",
  haveLabReport: "मेरे पास लैब रिपोर्ट है",
  notTested: "जाँच नहीं हुई — अनुमान लगाएँ",
  climateTitle: "जलवायु",
  climateSub: "तापमान, नमी और बारिश। ये बदले नहीं जा सकते, इसलिए ये सख़्त फ़िल्टर हैं।",
  temperature: "औसत तापमान (°C)",
  humidity: "नमी (%)",
  rainfall: "मौसमी बारिश (मिमी)",
  useDistrictAvg: "ज़िले का औसत लें",
  preferredCrop: "जो फ़सल आप सोच रहे हैं",
  preferredCropHint: "बीज बताएगा कि वह तीन में क्यों आई या क्यों नहीं।",
  none: "कोई नहीं",
  analyse: "फ़सलें क्रम में लगाएँ",
  analysing: "मॉडल चल रहा है…",
  bestMatches: "आपके खेत के लिए सबसे अच्छे",
  matchScore: "मेल",
  confidence: "भरोसा",
  whyThis: "यह स्कोर क्यों आया",
  whyNot: "यह क्यों नहीं",
  economics: "मौसम का हिसाब",
  seasonPlan: "मौसम योजना",
  runnersUp: "अगले विकल्प",
  blockersTitle: "कमज़ोर पहलू",
  netMargin: "शुद्ध मुनाफ़ा",
  cost: "लागत",
  expectedYield: "अनुमानित उपज",
  price: "भाव",
  roi: "लागत पर लाभ",
  breakEven: "बराबरी का भाव",
  perAcre: "प्रति एकड़",
  seasonTotal: "आपकी ज़मीन पर",
  saveThis: "रिकॉर्ड में सेव करें",
  saved: "सेव हो गया",
  recordOutcome: "असल में क्या हुआ, दर्ज करें",
  askAnything: "इस सिफ़ारिश पर कुछ भी पूछें",
  askPlaceholder: "जैसे: बारिश कम हुई तो? या: कपास क्यों नहीं?",
  speak: "सुनाएँ",
  listen: "बोलें",
  stopListening: "रोकें",
  thinking: "सोच रहा है…",
  dataQuality: "डेटा की गुणवत्ता",
  baselinePrices: "यह अनुमानित भाव है, आज का मंडी भाव नहीं",
  disclaimer:
    "बीज एक निर्णय-सहायक है, कृषि प्राधिकरण नहीं। पैसा लगाने से पहले मात्रा और भाव अपने कृषि विज्ञान केंद्र या ब्लॉक कृषि अधिकारी से जाँच लें।",
  engineLine: "क्रम तय किया",
  saveFailed: "सेव नहीं हुआ — कनेक्शन जाँचें।",
  dbNote: "रिकॉर्ड इस डिवाइस की अनाम आईडी से जुड़े हैं। खाता अभी नहीं है।",
  language: "भाषा",
  theme: "थीम",
  reset: "रीसेट",
};

const ta: Dictionary = {
  ...en,
  tagline: "நிலம் முதன்மை பயிர் ஆலோசகர்",
  field: "என் நிலம்",
  result: "பரிந்துரை",
  advisor: "பீஜிடம் கேள்",
  history: "என் பதிவுகள்",
  settings: "அமைப்புகள்",
  yourField: "உங்கள் நிலத்தைப் பற்றி சொல்லுங்கள்",
  yourFieldSub: "ஏழு எண்கள் தரவரிசையை முடிவு செய்கிறது. எல்லாம் மாற்றக்கூடியது; சேமிக்காத வரை எதுவும் உங்கள் சாதனத்தை விட்டு வெளியேறாது.",
  location: "இடம்",
  state: "மாநிலம்",
  district: "மாவட்டம்",
  season: "பருவம்",
  kharif: "கார் (மழை)",
  rabi: "ரபி (குளிர்)",
  zaid: "ஜைது (கோடை)",
  landAcres: "நிலம் (ஏக்கர்)",
  water: "நீர் வசதி",
  rainfed: "மழை நீர் மட்டும்",
  limited: "வரம்பான பாசனம்",
  assured: "உறுதியான பாசனம்",
  budget: "பருவ பட்ஜெட் (₹ / ஏக்கர்)",
  risk: "இடர் தன்மை",
  low: "பாதுகாப்பானது",
  medium: "சமநிலை",
  high: "இடர் ஏற்கலாம்",
  soilTitle: "மண் பரிசோதனை",
  soilSub: "ஆய்வக அறிக்கை இருந்தால் அதை இடுங்கள்; இல்லையெனில் மாவட்ட மதிப்பீடு — தரவரிசை அதைச் சொல்லும்.",
  soilN: "நைட்ரஜன் (N)",
  soilP: "பாஸ்பரஸ் (P)",
  soilK: "பொட்டாசியம் (K)",
  soilPh: "pH",
  haveLabReport: "என்னிடம் ஆய்வக அறிக்கை உள்ளது",
  notTested: "பரிசோதிக்கவில்லை — மதிப்பிடுங்கள்",
  climateTitle: "காலநிலை",
  climateSub: "வெப்பநிலை, ஈரப்பதம், பருவ மழை. இவை மாற்ற முடியாதவை, எனவே கடுமையான வடிகட்டிகள்.",
  temperature: "சராசரி வெப்பநிலை (°C)",
  humidity: "ஈரப்பதம் (%)",
  rainfall: "பருவ மழை (மிமீ)",
  useDistrictAvg: "மாவட்ட சராசரியைப் பயன்படுத்து",
  preferredCrop: "நீங்கள் நினைக்கும் பயிர்",
  preferredCropHint: "முதல் மூன்றில் ஏன் வந்தது/வரவில்லை என்பதை பீஜ் சொல்லும்.",
  none: "எதுவும் இல்லை",
  analyse: "பயிர்களை வரிசைப்படுத்து",
  analysing: "மாடல் இயங்குகிறது…",
  bestMatches: "உங்கள் நிலத்திற்கு சிறந்தவை",
  matchScore: "பொருத்தம்",
  confidence: "நம்பிக்கை",
  whyThis: "இந்த மதிப்பெண் ஏன்",
  whyNot: "இது ஏன் இல்லை",
  economics: "பருவ கணக்கு",
  seasonPlan: "பருவ திட்டம்",
  runnersUp: "அடுத்த வழிகள்",
  blockersTitle: "பலவீனமான காரணிகள்",
  netMargin: "நிகர லாபம்",
  cost: "செலவு",
  expectedYield: "எதிர்பார்க்கும் விளைச்சல்",
  price: "விலை",
  roi: "செலவில் வருவாய்",
  breakEven: "சமநிலை விலை",
  perAcre: "ஏக்கருக்கு",
  seasonTotal: "உங்கள் நிலத்தில்",
  saveThis: "பதிவில் சேமி",
  saved: "சேமிக்கப்பட்டது",
  recordOutcome: "உண்மையில் என்ன நடந்தது எனப் பதிவு செய்",
  askAnything: "இந்தப் பரிந்துரை பற்றி எதையும் கேளுங்கள்",
  askPlaceholder: "உதா: மழை குறைந்தால்? அல்லது: பருத்தி ஏன் இல்லை?",
  speak: "வாசித்துக் காட்டு",
  listen: "பேசு",
  stopListening: "நிறுத்து",
  thinking: "யோசிக்கிறது…",
  dataQuality: "தரவுத் தரம்",
  baselinePrices: "இது திட்டமிடல் அடிப்படை விலை, இன்றைய மண்டி விலை அல்ல",
  disclaimer:
    "பீஜ் ஒரு முடிவு உதவி, வேளாண் அதிகாரம் அல்ல. பணம் செலவழிக்கும் முன் உர அளவு, விலையை உங்கள் வேளாண் அலுவலரிடம் உறுதிசெய்யுங்கள்.",
  engineLine: "வரிசைப்படுத்தியது",
  saveFailed: "சேமிக்க முடியவில்லை — இணைப்பைச் சரிபார்க்கவும்.",
  dbNote: "பதிவுகள் இந்தச் சாதனத்தின் அநாமதேய ஐடியுடன் சேமிக்கப்படுகின்றன. கணக்கு இன்னும் இல்லை.",
  language: "மொழி",
  theme: "தீம்",
  reset: "மீட்டமை",
};

export const DICTIONARIES: Record<Language, Dictionary> = { en, hi, ta };

export function t(language: Language): Dictionary {
  return DICTIONARIES[language] ?? en;
}
