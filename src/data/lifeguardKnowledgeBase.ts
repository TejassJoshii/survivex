import type { EmergencyCategory, LanguageCode } from '../shared/contracts';

export type LocalizedText = Record<LanguageCode, string>;

export interface TriageQuestion {
  id: string;
  prompt: LocalizedText;
  yesWeight: number;
  yesIndicator: string;
  yesEquipment?: string;
}

export interface GuidanceStep {
  instruction: LocalizedText;
  warning?: LocalizedText;
  onlyIfQuestionYes?: string;
}

export interface EmergencyProtocol {
  id: string;
  mappedCategory: EmergencyCategory;
  title: LocalizedText;
  baseSeverityScore: number;
  keywords: string[];
  questions: TriageQuestion[];
  steps: GuidanceStep[];
}

export const LIFEGUARD_PROTOCOLS: EmergencyProtocol[] = [
  {
    id: 'severe_bleeding',
    mappedCategory: 'medical',
    title: {
      en: 'Severe Bleeding & Trauma',
      hi: 'गंभीर रक्तस्राव और चोट',
      mr: 'तीव्र रक्तस्त्राव आणि जखम'
    },
    baseSeverityScore: 6,
    keywords: [
      'bleed', 'bleeding', 'blood', 'hemorrhage', 'cut', 'wound', 'gash', 'arterial',
      'खून', 'रक्त', 'रक्तस्राव', 'चोट', 'कट', 'khun', 'khoon', 'jakhm',
      'रक्तस्त्राव', 'रक्त', 'जखम', 'कापले', 'raktasrav', 'zakhmi'
    ],
    questions: [
      {
        id: 'spurting_blood',
        prompt: {
          en: 'Is blood spurting or soaking through cloth within seconds?',
          hi: 'क्या खून तेजी से बह रहा है या कपड़े को तुरंत भिगो रहा है?',
          mr: 'रक्त जोरात उसळत आहे किंवा कापड लगेच भिजत आहे का?'
        },
        yesWeight: 3,
        yesIndicator: 'arterial_bleeding',
        yesEquipment: 'tourniquet_and_hemostatic_gauze'
      },
      {
        id: 'dizziness_shock',
        prompt: {
          en: 'Is the person pale, dizzy, cold, or confused?',
          hi: 'क्या घायल व्यक्ति पीला पड़ रहा है, चक्कर आ रहे हैं या बेसुध हो रहा है?',
          mr: 'जखमी व्यक्ती फिकट पडली आहे, चक्कर येत आहेत किंवा गोंधळलेली आहे का?'
        },
        yesWeight: 2,
        yesIndicator: 'hemorrhagic_shock',
        yesEquipment: 'iv_fluid_resuscitation'
      },
      {
        id: 'embedded_object',
        prompt: {
          en: 'Is glass, metal, or wood stuck inside the wound?',
          hi: 'क्या घाव के अंदर कांच, लोहा या लकड़ी फंसी हुई है?',
          mr: 'जखमेत काच, लोखंड किंवा लाकूड अडकलेले आहे का?'
        },
        yesWeight: 1,
        yesIndicator: 'impaled_object',
        yesEquipment: 'trauma_stabilization_kit'
      }
    ],
    steps: [
      {
        instruction: {
          en: 'Apply firm, continuous direct pressure on the wound using clean cloth or gauze.',
          hi: 'साफ कपड़े या पट्टी से घाव पर लगातार सीधा और मजबूत दबाव डालें।',
          mr: 'स्वच्छ कापड किंवा पट्टीने जखमेवर सतत आणि घट्ट दाब द्या.'
        },
        warning: {
          en: 'Do NOT remove soaked cloth; add another layer on top and keep pressing.',
          hi: 'भीगा कपड़ा न हटाएं; ऊपर से दूसरा कपड़ा रखकर दबाव बनाए रखें।',
          mr: 'रक्ताने भिजलेले कापड काढू नका; त्यावर दुसरे कापड ठेवून दाब कायम ठेवा.'
        }
      },
      {
        instruction: {
          en: 'If bleeding is on an arm/leg and does not stop, tie a wide cloth 5 cm above the wound and tighten.',
          hi: 'अगर हाथ या पैर से खून न रुके, तो घाव से 5 सेमी ऊपर चौड़ा कपड़ा कसकर बांधें (टूर्निकेट)।',
          mr: 'हात किंवा पायातील रक्त न थांबल्यास जखमेपासून 5 सेमी वर रुंद कापड घट्ट बांधा.'
        },
        onlyIfQuestionYes: 'spurting_blood',
        warning: {
          en: 'Note the exact time tied. Never use thin wire or rope.',
          hi: 'बांधने का समय नोट करें। पतली तार या रस्सी का उपयोग न करें।',
          mr: 'बांधण्याची वेळ नोंदवा. पातळ तार किंवा दोरी वापरू नका.'
        }
      },
      {
        instruction: {
          en: 'Do NOT pull out embedded objects; pad around the object to stabilize it.',
          hi: 'घाव में फंसी वस्तु को बाहर न खींचें; उसके चारों ओर कपड़ा रखकर स्थिर करें।',
          mr: 'जखमेत अडकलेली वस्तू बाहेर ओढू नका; आजूबाजूला कापड लावून ती स्थिर करा.'
        },
        onlyIfQuestionYes: 'embedded_object'
      },
      {
        instruction: {
          en: 'Lay the person flat, keep them warm with a jacket/blanket, and monitor breathing.',
          hi: 'व्यक्ति को सीधा लिटाएं, कंबल/कपड़े से गर्म रखें और सांस पर नजर रखें।',
          mr: 'व्यक्तीला सपाट झोपवा, चादर/कपड्याने उबदार ठेवा आणि श्वासावर लक्ष ठेवा.'
        }
      }
    ]
  },
  {
    id: 'unconscious_breathing',
    mappedCategory: 'medical',
    title: {
      en: 'Unconscious / Breathing Emergency',
      hi: 'बेहोशी / सांस लेने में गंभीर समस्या',
      mr: 'बेशुद्ध अवस्था / श्वास घेण्यास अडचण'
    },
    baseSeverityScore: 7,
    keywords: [
      'unconscious', 'not breathing', 'fainted', 'cpr', 'choking', 'collapsed', 'pulse',
      'बेहोश', 'सांस', 'दम', 'दिल', 'behosh', 'saans', 'chakkar',
      'बेशुद्ध', 'श्वास', 'दम', 'मूर्च्छा', 'beshuddh', 'shwas'
    ],
    questions: [
      {
        id: 'not_responding',
        prompt: {
          en: 'Does the person fail to respond when you tap their shoulders and shout?',
          hi: 'क्या कंधे थपथपाने और जोर से बोलने पर भी व्यक्ति कोई प्रतिक्रिया नहीं दे रहा?',
          mr: 'खांद्यावर थोपटून मोठ्याने हाक मारल्यावरही व्यक्ती प्रतिसाद देत नाही का?'
        },
        yesWeight: 2,
        yesIndicator: 'unresponsive_patient',
        yesEquipment: 'aed_defibrillator'
      },
      {
        id: 'no_normal_breathing',
        prompt: {
          en: 'Is the chest NOT rising normally (no breathing or only gasping)?',
          hi: 'क्या सीना सामान्य रूप से ऊपर-नीचे नहीं हो रहा (सांस बंद या केवल हांफना)?',
          mr: 'छाती सामान्यपणे वर-खाली होत नाही का (श्वास बंद किंवा फक्त घरघर)?'
        },
        yesWeight: 3,
        yesIndicator: 'airway_or_cardiac_arrest',
        yesEquipment: 'bag_valve_mask_oxygen'
      },
      {
        id: 'suspected_neck_injury',
        prompt: {
          en: 'Did they fall from height or get hit on the head/neck?',
          hi: 'क्या वे ऊंचाई से गिरे हैं या सिर/गर्दन में चोट लगी है?',
          mr: 'ते उंचावरून पडले आहेत किंवा डोके/मानेला मार बसला आहे का?'
        },
        yesWeight: 1,
        yesIndicator: 'spinal_precaution_required',
        yesEquipment: 'cervical_collar_spine_board'
      }
    ],
    steps: [
      {
        instruction: {
          en: 'Check scene safety first. Look for chest rise for up to 10 seconds.',
          hi: 'पहले आसपास की सुरक्षा जांचें। 10 सेकंड तक सीने की हरकत देखें।',
          mr: 'प्रथम आजूबाजूची सुरक्षितता तपासा. 10 सेकंद छातीची हालचाल पहा.'
        }
      },
      {
        instruction: {
          en: 'Start Chest Compressions: push hard and fast in the center of the chest (100-120/min, 5 cm deep).',
          hi: 'CPR शुरू करें: छाती के बीच में तेजी और मजबूती से दबाएं (100-120 प्रति मिनट, 5 सेमी गहरा)।',
          mr: 'CPR सुरू करा: छातीच्या मध्यभागी वेगाने आणि जोरदार दाब द्या (100-120 प्रति मिनिट, 5 सेमी खोल).'
        },
        onlyIfQuestionYes: 'no_normal_breathing',
        warning: {
          en: 'Do NOT stop compressions until trained help arrives or the person clearly breathes.',
          hi: 'मदद आने या स्पष्ट सांस शुरू होने तक सीने को दबाना न रोकें।',
          mr: 'मदत येईपर्यंत किंवा स्पष्ट श्वास सुरू होईपर्यंत दाबणे थांबवू नका.'
        }
      },
      {
        instruction: {
          en: 'If breathing normally but unconscious and no neck injury, place on their side (recovery position).',
          hi: 'यदि सांस सामान्य है और गर्दन में चोट नहीं है, तो करवट (रिकवरी पोजिशन) में लिटाएं।',
          mr: 'जर श्वास सामान्य असेल आणि मानेला दुखापत नसेल, तर कुशीवर (रिकव्हरी पोझिशन) झोपवा.'
        },
        warning: {
          en: 'Never give water or food to an unconscious or drowsy person.',
          hi: 'बेहोश या अर्ध-बेहोश व्यक्ति को कभी पानी या खाना न दें।',
          mr: 'बेशुद्ध किंवा गुंगीत असलेल्या व्यक्तीला कधीही पाणी किंवा अन्न देऊ नका.'
        }
      }
    ]
  },
  {
    id: 'trapped_debris',
    mappedCategory: 'trapped',
    title: {
      en: 'Trapped Under Debris / Collapse',
      hi: 'मलबे में दबना / इमारत गिरना',
      mr: 'ढिगाऱ्याखाली अडकणे / इमारत कोसळणे'
    },
    baseSeverityScore: 7,
    keywords: [
      'trapped', 'rubble', 'debris', 'collapsed', 'stuck', 'pinned', 'crush', 'building',
      'फंसा', 'मलबा', 'दबा', 'इमारत', 'fasa', 'malba', 'daba',
      'अडकलो', 'अडकले', 'ढिगारा', 'कोसळली', 'adaklo', 'dhigara'
    ],
    questions: [
      {
        id: 'limb_pinned',
        prompt: {
          en: 'Is a limb or chest pinned under heavy concrete/beams for more than 15 minutes?',
          hi: 'क्या हाथ, पैर या सीना 15 मिनट से अधिक समय से भारी मलबे के नीचे दबा है?',
          mr: 'हात, पाय किंवा छाती 15 मिनिटांपेक्षा जास्त काळ जड ढिगाऱ्याखाली दाबली गेली आहे का?'
        },
        yesWeight: 2,
        yesIndicator: 'crush_syndrome_risk',
        yesEquipment: 'heavy_urban_search_rescue_jacks'
      },
      {
        id: 'dust_breathing_hard',
        prompt: {
          en: 'Is thick dust or smoke making it hard to breathe?',
          hi: 'क्या घनी धूल या धुएं के कारण सांस लेने में कठिनाई हो रही है?',
          mr: 'दाट धूळ किंवा धुरामुळे श्वास घेणे कठीण होत आहे का?'
        },
        yesWeight: 1,
        yesIndicator: 'respiratory_dust_hazard',
        yesEquipment: 'oxygen_and_respirators'
      },
      {
        id: 'gas_smell',
        prompt: {
          en: 'Do you smell cooking gas, fuel, or see sparking wires nearby?',
          hi: 'क्या आसपास गैस की गंध आ रही है या बिजली के तारों से चिंगारी निकल रही है?',
          mr: 'जवळपास गॅसचा वास येत आहे किंवा विजेच्या तारांमधून ठिणग्या पडत आहेत का?'
        },
        yesWeight: 2,
        yesIndicator: 'secondary_explosion_hazard',
        yesEquipment: 'gas_detector_hazmat_team'
      }
    ],
    steps: [
      {
        instruction: {
          en: 'Cover nose and mouth with a damp cloth or shirt to filter dust.',
          hi: 'धूल से बचने के लिए नाक और मुंह को गीले कपड़े या शर्ट से ढकें।',
          mr: 'धुळीपासून वाचण्यासाठी नाक व तोंड ओल्या कपड्याने किंवा शर्टने झाका.'
        }
      },
      {
        instruction: {
          en: 'Tap rhythmically on metal pipes or walls (3 taps, pause) instead of shouting continuously to save oxygen.',
          hi: 'ऑक्सीजन बचाने के लिए लगातार चिल्लाने के बजाय पाइप या दीवार पर लय में 3 बार खटखटाएं।',
          mr: 'ऑक्सिजन वाचवण्यासाठी सतत ओरडण्याऐवजी पाईप किंवा भिंतीवर तालबद्ध 3 वेळा ठोका.'
        },
        warning: {
          en: 'Do NOT light matches or lighters if you smell gas — use your phone screen for light.',
          hi: 'गैस की गंध होने पर माचिस या लाइटर बिल्कुल न जलाएं — फोन की स्क्रीन से रोशनी करें।',
          mr: 'गॅसचा वास येत असल्यास काडीपेटी किंवा लायटर अजिबात पेटवू नका.'
        }
      },
      {
        instruction: {
          en: 'If a heavy object has pinned a limb for >15 mins, wait for paramedics before lifting suddenly to prevent crush shock.',
          hi: 'यदि भारी मलबा >15 मिनट से अंग पर है, तो बचाव दल के बिना अचानक न हटाएं (क्रश शॉक का खतरा)।',
          mr: 'जड वस्तू >15 मिनिटे अंगावर असल्यास वैद्यकीय मदतीशिवाय अचानक उचलू नका.'
        },
        onlyIfQuestionYes: 'limb_pinned'
      }
    ]
  },
  {
    id: 'flood_water',
    mappedCategory: 'flood',
    title: {
      en: 'Flood / Rising Water / Drowning',
      hi: 'बाढ़ / बढ़ता पानी / डूबना',
      mr: 'पूर / वाढणारे पाणी / बुडणे'
    },
    baseSeverityScore: 6,
    keywords: [
      'flood', 'water', 'drown', 'drowning', 'river', 'rain', 'submerged', 'current',
      'बाढ़', 'पानी', 'डूब', 'बारिश', 'baadh', 'paani', 'pani', 'doob',
      'पूर', 'पाणी', 'बुडणे', 'पाऊस', 'pur', 'poor', 'panyat'
    ],
    questions: [
      {
        id: 'water_rising_indoors',
        prompt: {
          en: 'Is water actively rising above waist level or trapping people on a roof/car?',
          hi: 'क्या पानी कमर से ऊपर बढ़ रहा है या लोग छत/गाड़ी पर फंसे हैं?',
          mr: 'पाणी कमरेपेक्षा वर वाढत आहे किंवा लोक छतावर/गाडीत अडकले आहेत का?'
        },
        yesWeight: 3,
        yesIndicator: 'rising_water_entrapment',
        yesEquipment: 'swift_water_rescue_boat'
      },
      {
        id: 'live_wires_water',
        prompt: {
          en: 'Are fallen power lines or submerged electrical panels nearby?',
          hi: 'क्या आसपास बिजली के गिरे हुए तार या पानी में डूबे स्विच बोर्ड हैं?',
          mr: 'जवळपास तुटलेल्या विजेच्या तारा किंवा पाण्यात बुडालेले वीज बोर्ड आहेत का?'
        },
        yesWeight: 2,
        yesIndicator: 'electrocution_risk',
        yesEquipment: 'insulated_rescue_gear'
      },
      {
        id: 'shivering_cold',
        prompt: {
          en: 'Is anyone shivering uncontrollably or submerged for a long time?',
          hi: 'क्या कोई ठंड से कांप रहा है या काफी समय से पानी में भीगा हुआ है?',
          mr: 'कोणी थंडीने थरथर कापत आहे किंवा बराच वेळ पाण्यात आहे का?'
        },
        yesWeight: 1,
        yesIndicator: 'hypothermia_risk',
        yesEquipment: 'thermal_foil_blankets'
      }
    ],
    steps: [
      {
        instruction: {
          en: 'Move immediately to the highest floor or elevated solid ground; never enter fast-moving floodwater.',
          hi: 'तुरंत सबसे ऊपरी मंजिल या ऊंचे सुरक्षित स्थान पर जाएं; बहते पानी में बिल्कुल न उतरें।',
          mr: 'तात्काळ सर्वात वरच्या मजल्यावर किंवा उंच जागेवर जा; वाहत्या पाण्यात अजिबात उतरू नका.'
        },
        warning: {
          en: 'Just 15 cm of moving water can knock down an adult; 60 cm can sweep away vehicles.',
          hi: 'सिर्फ 15 सेमी तेज पानी इंसान को बहा सकता है; कार में न रुकें, बाहर निकलकर ऊंचाई पर जाएं।',
          mr: 'फक्त 15 सेमी वाहते पाणी माणसाला पाडू शकते; गाडीत अडकून राहू नका.'
        }
      },
      {
        instruction: {
          en: 'Turn off main electricity/gas if safe and dry; stay far away from submerged poles or wires.',
          hi: 'यदि सूखा और सुरक्षित हो तो मुख्य बिजली बंद करें; पानी में गिरे तारों से दूर रहें।',
          mr: 'कोरडे व सुरक्षित असल्यास मुख्य वीजपुरवठा बंद करा; पाण्यातील तारांपासून दूर रहा.'
        },
        onlyIfQuestionYes: 'live_wires_water'
      },
      {
        instruction: {
          en: 'Remove wet outer layers if possible and share body warmth or dry blankets.',
          hi: 'संभव हो तो गीले कपड़े हटाएं और सूखे कपड़े या कंबल से शरीर को गर्म रखें।',
          mr: 'शक्य असल्यास ओले कपडे काढा आणि कोरड्या चादरीने शरीर उबदार ठेवा.'
        },
        onlyIfQuestionYes: 'shivering_cold'
      }
    ]
  },
  {
    id: 'fire_smoke',
    mappedCategory: 'fire',
    title: {
      en: 'Fire / Smoke Inhalation / Burns',
      hi: 'आग / धुआं / जलना',
      mr: 'आग / धूर / भाजणे'
    },
    baseSeverityScore: 7,
    keywords: [
      'fire', 'smoke', 'burn', 'burns', 'flame', 'choking', 'explosion', 'blast',
      'आग', 'धुआं', 'जलना', 'जला', 'aag', 'dhua', 'jalna',
      'आग', 'धूर', 'भाजले', 'जळणे', 'dhur', 'bhajle'
    ],
    questions: [
      {
        id: 'exit_blocked',
        prompt: {
          en: 'Is smoke or fire blocking all exits from the room/building?',
          hi: 'क्या धुएं या आग ने बाहर निकलने के सभी रास्ते बंद कर दिए हैं?',
          mr: 'धूर किंवा आगीमुळे बाहेर पडण्याचे सर्व मार्ग बंद झाले आहेत का?'
        },
        yesWeight: 3,
        yesIndicator: 'fire_entrapment',
        yesEquipment: 'aerial_ladder_and_scba'
      },
      {
        id: 'airway_burn',
        prompt: {
          en: 'Are there burns on the face, nose hair singed, or coughing soot?',
          hi: 'क्या चेहरे पर जलने के निशान हैं या सांस में कालिख/खांसी आ रही है?',
          mr: 'चेहऱ्यावर भाजल्याच्या खुणा आहेत किंवा खोकल्यातून काजळी येत आहे का?'
        },
        yesWeight: 2,
        yesIndicator: 'inhalation_airway_burn',
        yesEquipment: 'burn_airway_oxygen_kit'
      },
      {
        id: 'large_burn',
        prompt: {
          en: 'Does the burn cover an area larger than the person’s palm?',
          hi: 'क्या जला हुआ हिस्सा हथेली से बड़े आकार का है?',
          mr: 'भाजलेला भाग हाताच्या तळव्यापेक्षा मोठा आहे का?'
        },
        yesWeight: 1,
        yesIndicator: 'major_thermal_burn',
        yesEquipment: 'sterile_burn_dressings'
      }
    ],
    steps: [
      {
        instruction: {
          en: 'Stay low to the floor where air is clearer; crawl below smoke and cover mouth with a wet cloth.',
          hi: 'फर्श के पास झुककर या रेंगकर निकलें जहां धुआं कम होता है; मुंह पर गीला कपड़ा रखें।',
          mr: 'जमिनीलगत वाकून किंवा सरपटत बाहेर पडा जिथे धूर कमी असतो; तोंडावर ओले कापड धरा.'
        },
        warning: {
          en: 'Touch closed doors with the back of your hand first. Never open a hot door or use elevators.',
          hi: 'बंद दरवाजे को हाथ के पिछले हिस्से से छूकर जांचें। गर्म दरवाजा या लिफ्ट का उपयोग न करें।',
          mr: 'बंद दरवाजा हाताच्या मागच्या बाजूने तपासा. गरम दरवाजा उघडू नका आणि लिफ्ट वापरू नका.'
        }
      },
      {
        instruction: {
          en: 'If trapped in a room, seal door gaps with wet towels/clothes and signal from a window.',
          hi: 'कमरे में फंसने पर दरवाजे के नीचे की दरार को गीले कपड़े से बंद करें और खिड़की से संकेत दें।',
          mr: 'खोलीत अडकल्यास दरवाजाखालची फट ओल्या कपड्याने बंद करा आणि खिडकीतून संकेत द्या.'
        },
        onlyIfQuestionYes: 'exit_blocked'
      },
      {
        instruction: {
          en: 'Cool thermal burns with clean cool (not ice) water for 20 minutes; cover loosely with clean cloth.',
          hi: 'जली जगह पर 20 मिनट तक सामान्य ठंडा पानी डालें (बर्फ नहीं); साफ कपड़े से हल्के ढकें।',
          mr: 'भाजलेल्या जागेवर 20 मिनिटे स्वच्छ थंड पाणी टाका (बर्फ नाही); स्वच्छ कापडाने हलके झाका.'
        },
        warning: {
          en: 'Do NOT apply butter, oil, toothpaste, or pop blisters.',
          hi: 'घी, तेल, टूथपेस्ट न लगाएं और छाले न फोड़ें।',
          mr: 'तूप, तेल, टूथपेस्ट लावू नका आणि फोड फोडू नका.'
        }
      }
    ]
  },
  {
    id: 'earthquake_collapse',
    mappedCategory: 'earthquake',
    title: {
      en: 'Earthquake & Aftershock Safety',
      hi: 'भूकंप और आफ्टरशॉक सुरक्षा',
      mr: 'भूकंप आणि आफ्टरशॉक सुरक्षा'
    },
    baseSeverityScore: 5,
    keywords: [
      'earthquake', 'quake', 'tremor', 'aftershock', 'shaking', 'cracks', 'wall',
      'भूकंप', 'झटके', 'दरार', 'bhukamp', 'jhatke', 'hila',
      'भूकंप', 'धक्के', 'तडे', 'bhukamp', 'dhakke'
    ],
    questions: [
      {
        id: 'structure_cracked',
        prompt: {
          en: 'Are walls cracked, tilting, or debris falling inside the building?',
          hi: 'क्या दीवारों में गहरी दरारें हैं, इमारत झुकी है या मलबा गिर रहा है?',
          mr: 'भिंतींना मोठ्या भेगा पडल्या आहेत, इमारत झुकली आहे किंवा मलबा पडत आहे का?'
        },
        yesWeight: 2,
        yesIndicator: 'structural_collapse_risk',
        yesEquipment: 'structural_assessment_team'
      },
      {
        id: 'people_injured_quake',
        prompt: {
          en: 'Is anyone injured, bleeding, or unable to evacuate on their own?',
          hi: 'क्या कोई घायल है या खुद बाहर निकलने में असमर्थ है?',
          mr: 'कोणी जखमी आहे किंवा स्वतःहून बाहेर पडण्यास असमर्थ आहे का?'
        },
        yesWeight: 2,
        yesIndicator: 'non_ambulatory_casualty',
        yesEquipment: 'stretcher_and_trauma_kit'
      },
      {
        id: 'utility_leak',
        prompt: {
          en: 'Do you hear hissing gas pipes or see damaged electrical lines?',
          hi: 'क्या गैस पाइप से आवाज आ रही है या बिजली के तार टूटे हैं?',
          mr: 'गॅस पाईपमधून आवाज येत आहे किंवा विजेच्या तारा तुटल्या आहेत का?'
        },
        yesWeight: 2,
        yesIndicator: 'utility_fire_hazard',
        yesEquipment: 'utility_shutoff_fire_crew'
      }
    ],
    steps: [
      {
        instruction: {
          en: 'During shaking: DROP to hands/knees, COVER head and neck under a sturdy table or interior wall, HOLD ON.',
          hi: 'झटकों के दौरान: झुकें (DROP), मजबूत मेज के नीचे सिर ढकें (COVER), और पकड़े रहें (HOLD ON)।',
          mr: 'धक्के बसत असताना: खाली बसा (DROP), मजबूत टेबलाखाली डोके झाका (COVER), घट्ट धरून ठेवा.'
        }
      },
      {
        instruction: {
          en: 'Once shaking stops, evacuate via stairs (never elevators) to an open area away from buildings and poles.',
          hi: 'कंपन रुकने पर सीढ़ियों से खुली जगह पर जाएं (लिफ्ट न लें); इमारतों और खंभों से दूर रहें।',
          mr: 'धक्के थांबल्यावर पायऱ्यांनी मोकळ्या जागेत या (लिफ्ट वापरू नका); इमारती व खांबांपासून दूर रहा.'
        },
        warning: {
          en: 'Expect strong aftershocks; do not re-enter cracked buildings.',
          hi: 'आफ्टरशॉक के लिए तैयार रहें; दरार वाली इमारतों में वापस न जाएं।',
          mr: 'पुन्हा धक्के बसू शकतात; तडे गेलेल्या इमारतींमध्ये परत जाऊ नका.'
        }
      }
    ]
  },
  {
    id: 'medical_shock',
    mappedCategory: 'medical',
    title: {
      en: 'Chest Pain / Medical Emergency',
      hi: 'सीने में दर्द / गंभीर चिकित्सा आपातकाल',
      mr: 'छातीत दुखणे / वैद्यकीय आणीबाणी'
    },
    baseSeverityScore: 6,
    keywords: [
      'chest pain', 'heart', 'stroke', 'seizure', 'asthma', 'pregnant', 'labor', 'fever', 'pain',
      'सीने में दर्द', 'दिल', 'दौरा', 'दमा', 'दर्द', 'sine', 'dard', 'heart',
      'छातीत दुखणे', 'हृदय', 'झटका', 'दमा', 'dukhne', 'chatit'
    ],
    questions: [
      {
        id: 'chest_pressure_sweat',
        prompt: {
          en: 'Is there crushing chest pain spreading to arm/jaw, sweating, or shortness of breath?',
          hi: 'क्या सीने में दबाव, हाथ/जबड़े तक दर्द, पसीना या सांस फूलने की समस्या है?',
          mr: 'छातीत दाब, हात/जबड्याकडे वेदना, घाम येणे किंवा धाप लागणे अशी लक्षणे आहेत का?'
        },
        yesWeight: 3,
        yesIndicator: 'suspected_cardiac_event',
        yesEquipment: 'ecg_cardiac_ambulance'
      },
      {
        id: 'stroke_signs',
        prompt: {
          en: 'Is one side of the face drooping, arm weak, or speech slurred?',
          hi: 'क्या चेहरे का एक हिस्सा लटका है, हाथ कमजोर है या बोलने में लड़खड़ाहट है?',
          mr: 'चेहऱ्याची एक बाजू वाकडी झाली आहे, हात कमजोर आहे किंवा बोलणे अस्पष्ट आहे का?'
        },
        yesWeight: 3,
        yesIndicator: 'acute_stroke_alert',
        yesEquipment: 'stroke_priority_ambulance'
      },
      {
        id: 'seizure_active',
        prompt: {
          en: 'Is the person having convulsions or a seizure right now?',
          hi: 'क्या व्यक्ति को अभी मिर्गी या दौरे पड़ रहे हैं?',
          mr: 'व्यक्तीला सध्या आकडी किंवा झटके येत आहेत का?'
        },
        yesWeight: 2,
        yesIndicator: 'active_seizure',
        yesEquipment: 'airway_suction_benzodiazepine'
      }
    ],
    steps: [
      {
        instruction: {
          en: 'Keep the person resting in a half-sitting position and loosen tight collars/belts.',
          hi: 'व्यक्ति को आराम से आधा बैठाकर रखें और तंग कपड़े/बेल्ट ढीले करें।',
          mr: 'व्यक्तीला अर्धवट बसलेल्या स्थितीत आराम द्या आणि घट्ट कपडे/पट्टा सैल करा.'
        }
      },
      {
        instruction: {
          en: 'If having a seizure, cushion their head, clear sharp objects nearby, and turn onto their side once jerking stops.',
          hi: 'दौरे में सिर के नीचे नरम कपड़ा रखें, नुकीली चीजें हटाएं; दौरा रुकने पर करवट लिटाएं।',
          mr: 'झटके येत असल्यास डोक्याखाली मऊ कापड ठेवा, टोकदार वस्तू बाजूला करा.'
        },
        onlyIfQuestionYes: 'seizure_active',
        warning: {
          en: 'Do NOT force anything into the mouth or hold the person down.',
          hi: 'मुंह में कुछ भी जबरदस्ती न डालें और व्यक्ति को दबाकर न पकड़ें।',
          mr: 'तोंडात काहीही जबरदस्तीने घालू नका आणि व्यक्तीला दाबून धरू नका.'
        }
      },
      {
        instruction: {
          en: 'Note exact symptom onset time for responders (critical for cardiac and stroke care).',
          hi: 'लक्षण शुरू होने का सही समय नोट करें (दिल और स्ट्रोक के इलाज के लिए महत्वपूर्ण)।',
          mr: 'लक्षणे सुरू झाल्याची नेमकी वेळ नोंदवा (हृदय व स्ट्रोक उपचारांसाठी अत्यंत महत्त्वाचे).'
        }
      }
    ]
  }
];
