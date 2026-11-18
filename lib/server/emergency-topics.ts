// Emergency topics: decides when the built-in emergency packs are consulted, and with which
// words they are searched.
//
// The emergency packs (packs/emergency, packs/emergency-es, ...) ship with the app and are kept
// out of the interface (see hiddenPack in library.ts). They are not searched for every message:
// only when the message is about an emergency topic. The triggers below are matched in all 15
// interface languages; the search words are English and Spanish, the languages the packs exist
// in, so a question in Japanese or Arabic still finds the right passage. Keyword retrieval cannot
// read a question written in another script, which is why the words are added here.
//
// Triggers are lowercased and without accents. Latin and Cyrillic triggers match at the start
// of a word (so "dehydrat" matches "dehydrated"); triggers in other scripts match anywhere,
// because those languages attach particles to words or do not separate words with spaces.

type Topic = { id: string; search: string; triggers: string[] };

const TOPICS: Topic[] = [
  {
    id: "water",
    search: "bleach disinfect drinking water boil chlorine purify lavandina lejia desinfectar agua potable hervir cloro",
    triggers: [
      // en
      "bleach", "disinfect water", "disinfecting water", "disinfect drinking", "purify water", "purifying water", "water purification", "drinking water", "safe to drink", "boil water", "boiling water to drink", "make water safe", "water safe to drink", "water treatment tablet", "chlorine drops",
      // es
      "lavandina", "lejia", "cloro", "potabiliz", "desinfectar el agua", "desinfectar agua", "agua potable", "agua segura", "hervir el agua", "hervir agua", "purificar el agua", "purificar agua",
      // pt
      "agua sanitaria", "alvejante", "hipoclorito", "agua potavel", "desinfetar a agua", "desinfetar agua", "purificar a agua", "ferver a agua", "ferver agua",
      // de
      "bleichmittel", "chlorbleiche", "trinkwasser", "wasser desinfizieren", "wasser abkochen", "wasser entkeimen", "chlortabletten",
      // fr
      "javel", "eau potable", "desinfecter l'eau", "desinfecter de l'eau", "purifier l'eau", "faire bouillir l'eau", "potabilis",
      // it
      "candeggina", "varechina", "acqua potabile", "disinfettare l'acqua", "potabilizz", "bollire l'acqua", "purificare l'acqua",
      // ru
      "отбеливател", "хлорк", "питьевая вода", "питьевую воду", "питьевой вод", "обеззараж", "очистить воду", "очистка воды", "кипятить воду", "прокипят",
      // tr
      "camasir suyu", "icme suyu", "suyu dezenfekte", "suyu arit", "suyu kaynat",
      // id
      "pemutih", "air minum", "menjernihkan air", "disinfeksi air", "mendisinfeksi air", "merebus air", "kaporit",
      // hi
      "ब्लीच", "पीने का पानी", "पीने के पानी", "पानी को कीटाणुरहित", "पानी शुद्ध", "पानी उबाल", "क्लोरीन",
      // zh
      "漂白", "饮用水", "净化水", "水消毒", "消毒饮水", "净水",
      // ja
      "漂白剤", "飲料水", "飲み水", "水の消毒", "浄水", "煮沸",
      // ko
      "표백제", "락스", "식수", "마시는 물", "물 소독", "물을 소독", "정수기",
      // ar
      "مبيض", "كلور", "مياه الشرب", "ماء الشرب", "تعقيم الماء", "تطهير الماء", "تنقية الماء", "غلي الماء",
      // he
      "אקונומיקה", "מי שתייה", "לטהר מים", "טיהור מים", "חיטוי מים", "להרתיח מים", "כלור",
    ],
  },
  {
    id: "cpr",
    search: "cpr cardiac arrest chest compressions breathing aed defibrillator rcp paro cardiaco compresiones respiracion desfibrilador",
    triggers: [
      "cpr", "cardiac arrest", "heart stopped", "not breathing", "stopped breathing", "resuscitat", "defibrillat", "an aed", "aed defibrillator", "chest compression",
      "rcp", "reanimacion", "reanimar", "paro cardiaco", "paro cardiorrespiratorio", "no respira", "dejo de respirar", "desfibrilador", "compresiones",
      "reanimacao", "ressuscitacao", "parada cardiaca", "nao respira",
      "wiederbelebung", "herzdruckmassage", "herzstillstand", "atmet nicht", "reanimation", "defibrillator",
      "massage cardiaque", "arret cardiaque", "ne respire plus", "defibrillateur",
      "rianimazione", "massaggio cardiaco", "arresto cardiaco", "non respira", "defibrillatore",
      "сердечно-легочн", "реанимац", "остановка сердца", "остановке сердца", "остановкой сердца", "не дышит", "непрямой массаж", "дефибриллятор",
      "kalp masaji", "kalp durmasi", "suni solunum", "nefes almiyor", "defibrilator", "temel yasam destegi",
      "rjp", "resusitasi", "henti jantung", "tidak bernapas", "kompresi dada",
      "सीपीआर", "हृदय गति रुक", "सांस नहीं", "कार्डियक अरेस्ट",
      "心肺复苏", "心脏骤停", "没有呼吸", "不呼吸", "除颤", "胸外按压",
      "心肺蘇生", "心停止", "息をしていない", "呼吸がない", "胸骨圧迫", "心臓マッサージ",
      "심폐소생", "심정지", "숨을 쉬지", "제세동", "가슴 압박", "심장마사지",
      "إنعاش", "توقف القلب", "لا يتنفس", "مزيل الرجفان", "ضغطات الصدر",
      "החייאה", "דום לב", "לא נושם", "דפיברילטור", "עיסויי לב",
    ],
  },
  {
    id: "choking",
    search: "choking airway back blows abdominal thrusts atragantamiento asfixia golpes espalda compresiones abdominales",
    triggers: [
      "choking", "choke", "heimlich maneuver", "heimlich manoeuvre", "maniobra de heimlich", "heimlich-manover", "stuck in throat", "stuck in his throat", "stuck in her throat", "airway blocked",
      "atragant", "ahogando", "se ahoga", "obstruccion de la via aerea",
      "engasg",
      "verschluckt", "erstick", "fremdkorper",
      "s'etouffe", "etouffement", "fausse route",
      "soffoca", "soffocamento",
      "подавил", "поперхнул", "удушье", "инородное тело",
      "bogul", "bogazina",
      "tersedak",
      "गले में अटक", "दम घुट",
      "噎住", "窒息", "海姆立克", "卡住喉咙", "卡在喉咙",
      "喉に詰ま", "誤嚥", "ハイムリック",
      "목에 걸", "질식", "하임리히",
      "اختناق", "غصة", "هايمليك",
      "נחנק", "חנק", "היימליך",
    ],
  },
  {
    id: "bleeding",
    search: "bleeding direct pressure tourniquet wound sangrado hemorragia presion torniquete herida",
    triggers: [
      "bleeding", "bleed", "tourniquet", "hemorrhag", "haemorrhag", "deep cut", "wound",
      "sangra", "hemorragia", "torniquete", "herida",
      "ferida",
      "blutung", "blutet", "abbinden", "wunde",
      "saigne", "hemorragie", "garrot", "plaie",
      "sanguin", "emorragia", "laccio emostatico", "ferita",
      "кровотеч", "кровоточ", "жгут", "ранен",
      "kanama", "turnike", "yara",
      "pendarahan", "perdarahan", "berdarah", "torniket", "luka",
      "खून बह", "रक्तस्राव", "टूर्निकेट", "घाव",
      "出血", "流血", "止血", "伤口",
      "傷口",
      "출혈", "피가 나", "지혈", "상처",
      "نزيف", "ينزف", "عاصبة", "جرح",
      "דימום", "מדמם", "חוסם עורקים", "פצע",
    ],
  },
  {
    id: "burns",
    search: "burn burns cool running water scald blister quemadura quemaduras agua fria ampolla",
    triggers: [
      "burns", "burned", "burnt", "scald", "a burn", "burn on", "burn blister",
      "quemadura", "queme", "escald",
      "queimadura", "queimei",
      "verbrennung", "verbruh", "brandwunde",
      "brulure", "je me suis brule", "ebouillant",
      "ustione", "scottatura", "mi sono bruciat",
      "ожог", "обжег", "ошпар",
      "yanik", "haslan",
      "luka bakar", "tersiram air panas",
      "जल गया", "जल गई", "जलने",
      "烧伤", "烫伤",
      "やけど", "火傷",
      "화상을 입", "화상 입", "데었",
      "حروق", "حرق",
      "כוויה", "נכווה", "נכוויתי",
    ],
  },
  {
    id: "poisoning",
    search: "poison poisoning swallowed poison control vomit envenenamiento intoxicacion toxicologia vomitar",
    triggers: [
      "poison", "swallowed", "overdose",
      "envenen", "intoxica", "se trago", "sobredosis", "veneno",
      "engoliu", "superdosagem",
      "vergiftung", "vergiftet", "uberdosis", "giftnotruf",
      "empoisonn", "intoxication", "a avale", "surdose", "antipoison",
      "avvelena", "intossica", "ingerito", "antiveleni",
      "отравлен", "отравил", "передозировк", "проглотил",
      "zehirlen", "asiri doz", "yuttu",
      "keracunan", "racun", "overdosis", "tertelan",
      "ज़हर", "जहर", "विषाक्त", "निगल लिया",
      "中毒", "误服", "吞了", "服毒",
      "誤飲", "飲み込ん", "過剰摂取",
      "중독", "삼켰", "독극물", "과다복용",
      "تسمم", "ابتلع", "جرعة زائدة",
      "הרעלה", "רעל", "מנת יתר",
    ],
  },
  {
    id: "co",
    search: "carbon monoxide generator gas heater alarm monoxido carbono estufa calefactor gas",
    triggers: [
      "carbon monoxide", "co alarm", "co detector", "gas leak", "smell gas", "smell of gas", "generator indoors", "generator inside",
      "monoxido", "fuga de gas", "olor a gas", "brasero", "calefactor",
      "vazamento de gas", "cheiro de gas",
      "kohlenmonoxid", "gasleck", "gasgeruch",
      "monoxyde", "fuite de gaz", "odeur de gaz",
      "monossido", "fuga di gas", "odore di gas",
      "угарн", "утечка газа", "утечке газа", "утечки газа", "запах газа",
      "karbonmonoksit", "karbon monoksit", "gaz kacagi", "soba zehirlen",
      "karbon monoksida", "kebocoran gas", "bau gas",
      "कार्बन मोनोऑक्साइड", "गैस रिसाव", "गैस लीक",
      "一氧化碳", "煤气中毒", "燃气泄漏", "煤气泄漏",
      "一酸化炭素", "ガス漏れ",
      "일산화탄소", "가스 누출", "가스가 새",
      "أول أكسيد الكربون", "تسرب الغاز",
      "חד חמצני", "חד-חמצני", "דליפת גז",
    ],
  },
  {
    id: "snake",
    search: "snake bite snakebite venomous immobilize antivenom serpiente vibora ofidismo mordedura antiveneno",
    triggers: [
      "snake", "snakebite", "viper", "rattlesnake",
      "vibora", "serpiente", "yarara", "cascabel", "ofidi",
      "picada de cobra", "mordida de cobra", "jararaca",
      "schlangenbiss", "giftschlange", "kreuzotter",
      "serpent", "vipere",
      "serpente", "vipera",
      "змея", "змеи", "змеин", "гадюк",
      "yilan",
      "gigitan ular", "ular",
      "सांप", "साँप",
      "蛇咬", "被蛇", "毒蛇",
      "ヘビ", "蛇に", "マムシ", "ハブ",
      "뱀",
      "ثعبان", "أفعى",
      "הכשת נחש", "נחש ארסי", "צפע",
    ],
  },
  {
    id: "scorpion",
    search: "scorpion sting alacran escorpion picadura alacranismo",
    triggers: [
      "scorpion",
      "alacran", "escorpion",
      "escorpiao",
      "skorpion",
      "scorpione",
      "скорпион",
      "akrep",
      "kalajengking",
      "बिच्छू",
      "蝎子", "蝎",
      "サソリ",
      "전갈",
      "عقرب",
      "עקרב",
    ],
  },
  {
    id: "spider",
    search: "spider bite black widow recluse arana viuda negra reclusa aranha picadura",
    triggers: [
      "spider bite", "black widow", "brown recluse",
      "picadura de arana", "arana de rincon", "viuda negra", "loxosceles", "latrodectus",
      "aranha",
      "spinnenbiss",
      "araignee",
      "ragno",
      "паук",
      "orumcek",
      "laba-laba",
      "मकड़ी",
      "蜘蛛咬", "被蜘蛛",
      "クモに噛", "毒蜘蛛",
      "거미에 물", "독거미",
      "عنكبوت",
      "עכביש",
    ],
  },
  {
    id: "bites",
    search: "bite sting venom snake scorpion spider picadura mordedura veneno",
    triggers: [
      "venom", "stung", "sting",
      "picadura", "mordedura",
      "morsure", "piqure",
      "morso", "puntura",
      "укус",
      "isirik",
      "sengatan",
      "डंक",
      "لدغة",
      "עקיצה",
    ],
  },
  {
    id: "temperature",
    search: "heat stroke exhaustion cooling hypothermia frostbite rewarm extreme heat cold golpe calor hipotermia congelamiento",
    triggers: [
      "heat stroke", "heatstroke", "heat exhaustion", "hypothermia", "frostbite", "heatwave", "heat wave", "extreme heat", "extreme cold",
      "golpe de calor", "insolacion", "hipotermia", "congelamiento", "congelacion", "ola de calor", "frio extremo",
      "insolacao", "congelamento", "onda de calor",
      "hitzschlag", "sonnenstich", "unterkuhlung", "erfrierung", "hitzewelle",
      "coup de chaleur", "hypothermie", "gelure", "canicule",
      "colpo di calore", "ipotermia", "ondata di calore",
      "тепловой удар", "тепловом удар", "тепловым удар", "солнечный удар", "солнечном удар", "переохлажден", "обморожен", "аномальная жара",
      "sicak carpmasi", "hipotermi", "soguk isirmasi", "sicak hava dalgasi",
      "sengatan panas", "radang dingin", "gelombang panas",
      "लू लग", "हीट स्ट्रोक", "हाइपोथर्मिया", "शीतदंश",
      "中暑", "热射病", "失温", "体温过低", "冻伤", "热浪",
      "熱中症", "低体温", "凍傷", "熱波",
      "열사병", "일사병", "저체온", "동상에 걸", "폭염",
      "ضربة شمس", "ضربة الشمس", "ضربة حرارة", "انخفاض حرارة الجسم", "قضمة الصقيع", "موجة حر",
      "מכת חום", "היפותרמיה", "כוויות קור", "גל חום",
    ],
  },
  {
    id: "medical",
    search: "heart attack stroke chest pain seizure unconscious recovery position shock infarto acv convulsiones inconsciente desmayo",
    triggers: [
      "heart attack", "chest pain", "having a stroke", "had a stroke", "stroke symptom", "signs of a stroke", "signs of stroke", "stroke sign", "seizure", "convulsion", "epilep", "unconscious", "fainted", "passed out", "in shock",
      "infarto", "ataque al corazon", "ataque cardiaco", "dolor de pecho", "dolor en el pecho", "acv", "ataque cerebral", "derrame cerebral", "convulsion", "inconsciente", "desmay", "estado de shock",
      "dor no peito", "avc", "convulsao", "desmai",
      "herzinfarkt", "brustschmerz", "schlaganfall", "krampfanfall", "bewusstlos", "ohnmacht", "ohnmachtig",
      "crise cardiaque", "infarctus", "douleur thoracique", "accident vasculaire", "inconscient", "evanoui",
      "attacco cardiaco", "dolore al petto", "ictus", "epiless", "svenut", "privo di sensi",
      "инфаркт", "сердечный приступ", "сердечном приступе", "сердечного приступа", "боль в груди", "инсульт", "судорог", "эпилеп", "без сознания", "потерял сознание", "потеряла сознание", "обморок",
      "kalp krizi", "gogus agrisi", "felc", "beyin kanamasi", "sara nobeti", "bilincsiz", "bayil",
      "serangan jantung", "nyeri dada", "kena stroke", "terkena stroke", "kejang", "pingsan", "tidak sadar",
      "दिल का दौरा", "हार्ट अटैक", "सीने में दर्द", "स्ट्रोक", "लकवा", "मिर्गी", "बेहोश",
      "心脏病发作", "心梗", "心肌梗", "胸痛", "中风", "脑卒中", "癫痫", "抽搐", "昏迷", "晕倒", "失去知觉",
      "心筋梗塞", "心臓発作", "胸の痛み", "脳卒中", "脳梗塞", "てんかん", "けいれん", "痙攣", "意識がない", "気絶", "失神",
      "심장마비", "심근경색", "가슴 통증", "뇌졸중", "중풍", "발작", "뇌전증", "의식이 없", "기절", "실신",
      "نوبة قلبية", "ألم في الصدر", "سكتة دماغية", "جلطة", "صرع", "تشنج", "فاقد الوعي", "فقد الوعي", "إغماء",
      "התקף לב", "כאב בחזה", "שבץ", "אירוע מוחי", "פרכוס", "אפילפסיה", "מחוסר הכרה", "איבד הכרה", "התעלף",
    ],
  },
  {
    id: "allergy",
    search: "anaphylaxis allergic reaction adrenaline epinephrine auto-injector anafilaxia reaccion alergica adrenalina autoinyector",
    triggers: [
      "anaphyla", "allergic reaction", "epipen", "epinephrine", "auto-injector", "autoinjector", "throat swelling",
      "anafila", "reaccion alergica", "autoinyector",
      "reacao alergica", "choque anafilatico",
      "allergische reaktion", "allergischer schock",
      "reaction allergique", "choc allergique", "choc anaphylactique",
      "reazione allergica", "shock anafilattico",
      "анафила", "аллергическая реакция", "аллергической реакции", "отек квинке",
      "alerjik reaksiyon", "alerjik sok",
      "reaksi alergi", "syok anafilaksis",
      "एनाफिलेक्सिस", "एलर्जी की प्रतिक्रिया", "गंभीर एलर्जी",
      "过敏性休克", "严重过敏", "过敏反应",
      "アナフィラキシー", "アレルギー反応", "エピペン",
      "아나필락시스", "알레르기 반응", "에피펜",
      "الحساسية المفرطة", "تأق", "رد فعل تحسسي", "حساسية شديدة",
      "אנפילקסיס", "תגובה אלרגית", "אפיפן",
    ],
  },
  {
    id: "fracture",
    search: "fracture broken bone sprain splint immobilize fractura esguince hueso inmovilizar entablillar",
    triggers: [
      "fracture", "broken bone", "broken arm", "broken leg", "broken wrist", "sprain", "dislocat",
      "fractura", "hueso roto", "esguince", "luxacion", "torcedura",
      "fratura", "osso quebrado", "entorse", "luxacao",
      "knochenbruch", "fraktur", "verstauchung",
      "os casse", "luxation",
      "frattura", "osso rotto", "distorsione", "slogatura", "lussazione",
      "перелом", "вывих", "растяжение связок",
      "kemik kirig", "kirik kemik", "burkulma", "cikik",
      "patah tulang", "keseleo", "terkilir", "dislokasi",
      "हड्डी टूट", "फ्रैक्चर", "मोच",
      "骨折", "扭伤", "脱臼",
      "捻挫",
      "골절", "뼈가 부러", "염좌", "탈구",
      "كسر في", "عظم مكسور", "التواء", "خلع في",
      "עצם שבורה", "שבר ביד", "שבר ברגל", "נקע",
    ],
  },
  {
    id: "dehydration",
    search: "dehydration diarrhoea diarrhea oral rehydration solution cholera deshidratacion diarrea suero rehidratacion colera",
    triggers: [
      "dehydrat", "diarrh", "oral rehydration", "rehydration salts", "cholera",
      "deshidrat", "diarrea", "suero oral", "suero casero", "sales de rehidratacion", "rehidratacion", "colera",
      "desidrata", "diarreia", "soro caseiro", "reidratacao",
      "austrocknung", "durchfall", "elektrolytlosung", "rehydrat",
      "deshydrat", "diarrhee", "rehydratation",
      "disidrata", "reidratazione",
      "обезвожив", "диаре", "понос", "холер", "регидрат",
      "susuz kal", "dehidrat", "ishal", "kolera",
      "dehidrasi", "diare", "mencret", "oralit",
      "निर्जलीकरण", "डिहाइड्रेशन", "दस्त लग", "दस्त हो", "डायरिया", "हैजा",
      "脱水", "腹泻", "拉肚子", "霍乱", "口服补液",
      "下痢", "コレラ", "経口補水",
      "탈수", "설사", "콜레라", "경구 수분", "경구수액",
      "إسهال", "كوليرا", "محلول معالجة الجفاف", "جفاف الجسم",
      "התייבשות", "שלשול", "כולרה",
    ],
  },
  {
    id: "earthquake",
    search: "earthquake drop cover hold on aftershock terremoto sismo agacharse cubrirse sujetarse replica",
    triggers: [
      "earthquake", "aftershock", "tremor",
      "terremoto", "sismo", "temblor", "replica sismica",
      "abalo sismico",
      "erdbeben", "nachbeben",
      "tremblement de terre", "seisme",
      "scossa di terremoto", "sisma",
      "землетрясен", "афтершок",
      "deprem", "artci deprem",
      "gempa",
      "भूकंप",
      "地震", "余震",
      "지진", "여진",
      "زلزال", "هزة أرضية",
      "רעידת אדמה", "רעש אדמה",
    ],
  },
  {
    id: "flood",
    search: "flood floodwater flash flood turn around evacuate inundacion crecida agua de inundacion evacuar sudestada",
    triggers: [
      "flooding", "flooded", "flood water", "floodwater", "flash flood", "a flood", "the flood", "flood warning", "after a flood",
      "inundacion", "inundad", "crecida", "sudestada", "aluvion", "huaico",
      "enchente", "alagamento", "inundacao",
      "hochwasser", "uberschwemmung", "sturzflut",
      "inondation", "inonde", "la crue", "en crue",
      "alluvione", "inondazione", "allagament",
      "наводнен", "паводок", "подтоплен",
      "taskin", "su baskini",
      "banjir",
      "बाढ़", "बाढ",
      "洪水", "洪灾", "水灾", "内涝",
      "浸水", "冠水",
      "홍수", "침수",
      "فيضان", "سيول",
      "שיטפון", "הצפה",
    ],
  },
  {
    id: "storm",
    search: "hurricane tornado thunderstorm lightning storm shelter winter storm huracan tornado tormenta rayo refugio",
    triggers: [
      "hurricane", "cyclone", "typhoon", "tropical storm", "tornado warning", "tornado watch", "a tornado", "tornado shelter", "thunderstorm", "lightning strike", "struck by lightning", "lightning storm", "blizzard warning", "winter storm", "ice storm",
      "huracan", "ciclon", "tifon", "tormenta", "cayo un rayo", "caida de rayo", "rayos y truenos", "granizo",
      "furacao", "tempestade", "atingido por um raio",
      "orkan", "wirbelsturm", "gewitter", "blitzschlag", "schneesturm",
      "ouragan", "tempete", "orage", "foudre",
      "uragano", "temporale", "fulmine", "bufera",
      "ураган", "смерч", "гроза", "молни", "буран", "метель",
      "kasirga", "hortum", "firtina", "yildirim", "kar firtinasi",
      "badai", "angin topan", "petir", "puting beliung",
      "तूफान", "चक्रवात", "बिजली गिर", "आंधी",
      "台风", "飓风", "龙卷风", "雷暴", "雷击", "暴风雪",
      "台風", "竜巻", "雷雨", "落雷", "暴風雪",
      "태풍", "허리케인", "토네이도", "뇌우", "벼락", "낙뢰", "눈보라",
      "إعصار", "عاصفة", "برق", "صاعقة",
      "הוריקן", "סופה", "טורנדו", "פגיעת ברק", "סערה",
    ],
  },
  {
    id: "fire",
    search: "wildfire smoke evacuate fire escape incendio forestal humo evacuar fuego",
    triggers: [
      "wildfire", "bushfire", "forest fire", "wildfire smoke", "house fire", "fire escape", "smoke inhalation",
      "incendio", "fuego en", "humo",
      "queimada", "incendio florestal",
      "waldbrand", "flachenbrand", "hausbrand", "brand im",
      "feu de foret", "incendie",
      "incendio boschivo",
      "лесной пожар", "пожар",
      "orman yangini", "yangin",
      "kebakaran",
      "जंगल की आग", "आग लग",
      "火灾", "山火", "森林火灾", "着火",
      "火事", "山火事", "森林火災",
      "산불", "화재", "불이 났",
      "حريق",
      "שריפה", "שרפה",
    ],
  },
  {
    id: "volcano",
    search: "volcanic ash eruption tsunami landslide mudslide ceniza volcanica erupcion tsunami deslizamiento alud",
    triggers: [
      "volcan", "ash fall", "ashfall", "eruption", "tsunami", "landslide", "mudslide", "debris flow",
      "ceniza volcanica", "erupcion", "deslizamiento", "alud", "maremoto",
      "erupcao", "deslizamento",
      "vulkanausbruch", "vulkanasche", "erdrutsch", "murgang",
      "cendres volcaniques", "glissement de terrain",
      "vulcano", "eruzione", "frana",
      "вулкан", "извержен", "цунами", "оползень",
      "volkanik", "yanardag", "heyelan",
      "gunung meletus", "abu vulkanik", "erupsi", "tanah longsor",
      "ज्वालामुखी", "सुनामी", "भूस्खलन",
      "火山", "海啸", "滑坡", "泥石流", "山体滑坡",
      "噴火", "津波", "土砂崩れ", "土石流",
      "화산", "쓰나미", "해일", "산사태",
      "بركان", "تسونامي", "انهيار أرضي",
      "הר געש", "צונאמי", "מפולת",
    ],
  },
  {
    id: "outage",
    search: "power outage blackout food fridge freezer generator corte de luz apagon alimentos heladera generador",
    triggers: [
      "power outage", "power cut", "blackout", "no electricity", "without power", "lost power",
      "corte de luz", "apagon", "sin luz", "sin electricidad",
      "falta de energia", "queda de energia", "apagao", "sem luz",
      "stromausfall", "kein strom",
      "panne de courant", "coupure de courant", "panne d'electricite",
      "blackout elettrico", "interruzione di corrente", "senza corrente",
      "отключение электричества", "отключили электричество", "отключили свет", "нет света",
      "elektrik kesintisi", "elektrikler kesildi",
      "mati listrik", "pemadaman listrik",
      "बिजली कटौती", "बिजली चली गई", "बिजली नहीं",
      "停电", "断电",
      "停電",
      "정전",
      "انقطاع الكهرباء", "انقطاع التيار",
      "הפסקת חשמל", "אין חשמל",
    ],
  },
  {
    id: "hazmat",
    search: "nuclear radiation emergency potassium iodide chemical shelter in place decontamination nuclear radiacion yoduro de potasio quimico refugiarse",
    triggers: [
      "nuclear emergency", "nuclear accident", "nuclear power plant", "radiation emergency", "radioactive", "nuclear fallout", "radioactive fallout", "potassium iodide", "chemical spill", "chemical leak", "toxic cloud", "shelter in place", "decontaminat",
      "emergencia nuclear", "accidente nuclear", "radiactiv", "yoduro de potasio", "derrame quimico", "fuga quimica", "nube toxica",
      "iodeto de potassio", "vazamento quimico",
      "atomunfall", "radioaktiv", "kaliumiodid", "jodtabletten", "chemieunfall",
      "accident nucleaire", "radioactiv", "iodure de potassium", "nuage toxique",
      "incidente nucleare", "ioduro di potassio", "nube tossica",
      "радиац", "радиоактивн", "йодид калия", "химическая авария", "ядерная авария", "ядерной аварии",
      "nukleer kaza", "radyasyon", "potasyum iyodur", "kimyasal sizinti",
      "kecelakaan nuklir", "radiasi", "kalium iodida", "kebocoran kimia",
      "परमाणु दुर्घटना", "विकिरण", "पोटेशियम आयोडाइड", "रासायनिक रिसाव",
      "核事故", "核泄漏", "辐射", "碘化钾", "化学品泄漏",
      "原発事故", "放射線", "放射能", "ヨウ化カリウム", "化学物質の漏",
      "원전 사고", "방사능", "방사선", "요오드화칼륨", "화학물질 누출",
      "حادث نووي", "إشعاع", "يوديد البوتاسيوم", "تسرب كيميائي",
      "תאונה גרעינית", "קרינה", "יודיד אשלגן", "דליפה כימית",
    ],
  },
  {
    id: "outbreak",
    search: "pandemic outbreak dengue hantavirus leptospirosis chagas mosquito hand washing dengue hantavirus leptospirosis mosquito lavado de manos",
    triggers: [
      "pandemic", "epidemic", "outbreak", "dengue", "zika", "chikungunya", "hantavirus", "leptospirosis", "chagas", "vinchuca", "mosquito bite",
      "pandemia", "epidemia", "brote", "mosquito",
      "surto",
      "pandemie", "epidemie", "ausbruch",
      "epidemie", "flambee",
      "focolaio",
      "пандеми", "эпидеми", "вспышка", "денге", "хантавирус", "лептоспироз",
      "salgin",
      "wabah", "demam berdarah",
      "महामारी", "डेंगू",
      "大流行", "疫情", "登革热", "汉坦",
      "パンデミック", "感染症の流行", "デング熱",
      "팬데믹", "유행병", "뎅기열", "한타바이러스",
      "جائحة", "وباء", "حمى الضنك",
      "מגפה", "דנגי",
    ],
  },
  {
    // "What is the emergency number here?": the user's local numbers are given to the model
    // (emergencyLine in emergency.ts) and the country's row in the numbers tables is the source.
    id: "numbers",
    search: "emergency numbers police ambulance fire call numeros de emergencia policia ambulancia bomberos",
    triggers: [
      "emergency number", "emergency phone", "emergency hotline", "number for emergencies", "what number do i call", "which number do i call", "what number should i call", "number to call in an emergency", "call in an emergency", "call in case of emergency", "ambulance number", "police number", "fire department number", "fire brigade number", "number for the ambulance", "number for the police",
      "numero de emergencia", "numeros de emergencia", "a que numero llamo", "que numero llamo", "que numero marco", "a que numero llamar", "numero de la policia", "numero de policia", "numero de ambulancia", "numero de la ambulancia", "numero de bomberos", "numero de los bomberos", "llamo en una emergencia", "llamar en una emergencia", "telefono de emergencia",
      "para qual numero ligo", "qual numero ligar", "numero da policia", "numero da ambulancia", "numero dos bombeiros", "telefone de emergencia", "ligar em uma emergencia", "ligar numa emergencia",
      "notrufnummer", "notruf", "welche nummer wahle ich", "welche nummer rufe ich", "nummer der polizei", "polizeinummer", "nummer des rettungsdienstes", "feuerwehrnummer",
      "numero d'urgence", "numeros d'urgence", "quel numero appeler", "quel numero composer", "numero de la police", "numero des pompiers", "numero du samu", "appeler en cas d'urgence",
      "numero di emergenza", "numeri di emergenza", "che numero chiamare", "quale numero chiamare", "numero della polizia", "numero dell'ambulanza", "numero dei vigili del fuoco", "chiamare in caso di emergenza",
      "номер экстренн", "номер скорой", "номер полиции", "номер пожарн", "куда звонить", "на какой номер", "какой номер звонить", "телефон экстренн", "телефон скорой", "экстренный номер", "экстренной службы",
      "acil durum numara", "acil numara", "acil telefon", "hangi numarayi arayayim", "hangi numarayi aramaliyim", "ambulans numara", "polis numara", "itfaiye numara", "acil durumda kimi ara",
      "nomor darurat", "nomor telepon darurat", "nomor ambulans", "nomor polisi", "nomor pemadam", "telepon darurat",
      "आपातकालीन नंबर", "इमरजेंसी नंबर", "एम्बुलेंस का नंबर", "पुलिस का नंबर", "दमकल का नंबर", "किस नंबर पर फोन", "आपातकाल में किसे फोन",
      "急救电话", "紧急电话", "报警电话", "火警电话", "打什么电话", "拨打哪个号码", "紧急号码", "救护车电话",
      "緊急番号", "緊急通報", "救急車の番号", "警察の番号", "消防の番号", "何番に電話", "何番にかけ", "緊急時の電話",
      "긴급 전화", "응급 번호", "긴급 번호", "구급차 번호", "경찰 번호", "소방서 번호", "몇 번으로 전화", "몇 번에 전화", "비상 연락",
      "رقم الطوارئ", "أرقام الطوارئ", "رقم الإسعاف", "رقم الشرطة", "رقم الدفاع المدني", "رقم المطافئ", "بأي رقم أتصل",
      "מספר חירום", "מספרי חירום", "מספר המשטרה", "מספר מכבי אש", "לאיזה מספר להתקשר", "מספר החירום", "מספר של מד\"א",
    ],
  },
  {
    id: "prepare",
    search: "emergency kit first aid emergency number call emergency services prepare plan kit de emergencia primeros auxilios numero de emergencia",
    triggers: [
      "first aid", "first-aid", "emergency kit", "go bag", "go-bag", "bug out bag", "survival kit", "emergency number", "call 911", "call 112", "ambulance", "evacuat", "disaster", "emergency plan", "emergency radio", "emergency supplies", "emergency water",
      "primeros auxilios", "botiquin", "kit de emergencia", "mochila de emergencia", "numero de emergencia", "ambulancia", "evacua", "desastre", "catastrofe", "plan de emergencia",
      "primeiros socorros", "kit de emergencia", "numero de emergencia", "evacua",
      "erste hilfe", "notfallset", "notfallrucksack", "notruf", "krankenwagen", "rettungswagen", "evakuier", "katastrophe", "notvorrat",
      "premiers secours", "premiers soins", "trousse d'urgence", "kit d'urgence", "numero d'urgence", "evacu", "catastrophe",
      "primo soccorso", "kit di emergenza", "numero di emergenza", "ambulanza", "evacua", "disastro", "catastrofe",
      "первая помощь", "первую помощь", "первой помощи", "тревожный чемодан", "номер экстренн", "скорая помощь", "скорую", "эвакуац", "катастроф", "стихийн",
      "ilk yardim", "acil durum cantasi", "acil durum numara", "ambulans", "tahliye", "dogal afet",
      "pertolongan pertama", "p3k", "tas siaga", "nomor darurat", "evakuasi", "bencana",
      "प्राथमिक चिकित्सा", "आपातकालीन किट", "आपातकालीन नंबर", "एम्बुलेंस", "आपदा",
      "急救", "应急包", "急救包", "紧急电话", "急救电话", "救护车", "疏散", "自然灾害",
      "応急手当", "応急処置", "防災", "非常用持ち出し", "救急車", "避難", "災害",
      "응급처치", "비상용품", "생존배낭", "응급 번호", "구급차", "대피", "재난", "재해",
      "إسعافات أولية", "الإسعافات الأولية", "حقيبة طوارئ", "رقم الطوارئ", "سيارة إسعاف", "إخلاء", "كارثة",
      "עזרה ראשונה", "תיק חירום", "מספר חירום", "אמבולנס", "פינוי תושבים", "אסון",
    ],
  },
  {
    id: "lost",
    search: "lost signal for help whistle mirror ground to air symbols navigation compass perdido senales silbato espejo brujula",
    triggers: [
      "lost in the woods", "lost in the forest", "lost in the mountains", "lost while hiking", "got lost", "signal for help", "distress signal", "mayday", "sos signal", "ground-to-air", "find north without",
      "perdido en el bosque", "perdido en la montana", "me perdi", "pedir ayuda con senales", "senal de socorro", "senales de auxilio",
      "perdido na floresta", "sinal de socorro",
      "im wald verirrt", "habe mich verlaufen", "notsignal",
      "perdu en foret", "perdu en montagne", "signal de detresse",
      "perso nel bosco", "segnale di soccorso",
      "заблудил", "сигнал бедствия",
      "kayboldum", "imdat sinyali",
      "tersesat", "sinyal darurat",
      "रास्ता भटक", "खो गया",
      "迷路", "求救信号",
      "遭難", "救難信号",
      "길을 잃", "조난", "구조 신호",
      "ضائع في", "إشارة استغاثة",
      "הלכתי לאיבוד", "אות מצוקה",
    ],
  },
];

// Phrases that use a trigger word in an unrelated sense (mostly computing): the topic is dropped.
const UNLESS: Record<string, string[]> = {
  poisoning: ["cache poison", "dns poison", "data poison", "model poison", "arp poison", "poison pill"],
  bleeding: ["bleeding edge", "bleeding-edge", "print bleed"],
  snake: ["snake game", "snake_case", "snake case", "snakecase"],
  burns: ["calorie", "burn out", "burned out", "burnt out", "burnout", "burn rate", "burn a cd", "burned a cd", "burn an iso", "burn the iso", "burn a dvd"],
  flood: ["syn flood", "flood fill", "ping flood", "flood-fill"],
  volcano: ["landslide victory", "landslide win"],
  prepare: ["disaster recovery"],
};

// Lowercase, without accents; Turkish dotless i folds to i.
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").normalize("NFC");
// Latin and Cyrillic triggers match at a word start; others (Han, kana, Hangul, Devanagari,
// Arabic, Hebrew) anywhere in the text.
const WORD_SCRIPT = /^[\p{Script=Latin}\p{Script=Cyrillic}\d\s'.,-]+$/u;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Compiled = { id: string; search: string; re: RegExp | null; subs: string[] };
let compiled: Compiled[] | null = null;
function compile(): Compiled[] {
  if (compiled) return compiled;
  compiled = TOPICS.map((t) => {
    const words: string[] = [];
    const subs: string[] = [];
    for (const raw of t.triggers) {
      const trig = fold(raw);
      if (WORD_SCRIPT.test(trig)) words.push(escape(trig));
      else subs.push(trig);
    }
    return { id: t.id, search: t.search, re: words.length ? new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${words.join("|")})`, "u") : null, subs };
  });
  return compiled;
}

/** The emergency topics a message is about (ids), in any of the interface languages. */
export function emergencyTopics(message: string): string[] {
  const text = fold(message);
  return compile()
    .filter((t) => t.re?.test(text) || t.subs.some((s) => text.includes(s)))
    .filter((t) => !(UNLESS[t.id] || []).some((u) => text.includes(u)) || hasOtherTrigger(t, text))
    .map((t) => t.id);
}

/** Whether the text still has a trigger of the topic once the excluded phrases are removed. */
function hasOtherTrigger(t: Compiled, text: string): boolean {
  let rest = text;
  for (const u of UNLESS[t.id] || []) rest = rest.split(u).join(" ");
  return !!t.re?.test(rest) || t.subs.some((s) => rest.includes(s));
}

/** English and Spanish search words for the given topics (to search the emergency packs). */
export function emergencySearchText(topicIds: string[]): string {
  return compile()
    .filter((t) => topicIds.includes(t.id))
    .map((t) => t.search)
    .join(" ");
}
