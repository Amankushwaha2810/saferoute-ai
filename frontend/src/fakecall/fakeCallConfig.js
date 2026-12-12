export const CALLER_PROFILES = {
  Papa: {
    name: 'Papa',
    gender: 'male',
    scriptPreset: 'Papa (Hindi)',
    script:
      'हैलो बेटा, कहाँ हो अभी? ठीक है, घबराना मत, मैं अभी आ रहा हूँ तुम्हें लेने। तुम वहीं मेन रोड पर रुको, मैं बस पाँच मिनट में पहुँच रहा हूँ।',
  },
  Mummy: {
    name: 'Mummy',
    gender: 'female',
    scriptPreset: 'Mummy (Hindi)',
    script:
      'हैलो बेटा, तुम कहाँ पहुँचे? अच्छा सुनो, फ़ोन मत काटना, मैं अभी निकल रही हूँ तुम्हें लेने। तुम वहीं उजाले में रुको, मैं पाँच मिनट में आ रही हूँ।',
  },
  Bhaiya: {
    name: 'Bhaiya',
    gender: 'male',
    scriptPreset: 'Bhaiya (Hindi)',
    script:
      'अरे कहाँ है अभी? ठीक है, तू वहीं मेन गेट के पास रुक, मैं बस दो मिनट में बाइक लेकर आ रहा हूँ। कॉल पर बना रह।',
  },
  Didi: {
    name: 'Didi',
    gender: 'female',
    scriptPreset: 'Didi (Hindi)',
    script:
      'हैलो, कहाँ हो अभी? अच्छा सुनो, किसी से बात करते हुए आगे चलो और मेन गेट की तरफ़ आ जाओ, मैं बस पाँच मिनट में आ रही हूँ।',
  },
  Office: {
    name: 'Office',
    gender: 'female',
    scriptPreset: 'Office / Cab (Hindi)',
    script:
      'नमस्ते, आपकी कैब और राइड बाहर मेन गेट पर पहुँच गई है। कृपया कॉल पर बने रहें और सुरक्षित बाहर आ जाएँ।',
  },
};

export const CALLER_PRESETS = Object.keys(CALLER_PROFILES);

export const RINGTONE_OPTIONS = [
  { id: 'classic', label: 'Classic Ring' },
  { id: 'chime', label: 'Modern Chime' },
  { id: 'pulse', label: 'Soft Pulse' },
];

export const VOICE_SCRIPTS = {
  'Papa (Hindi)': CALLER_PROFILES.Papa.script,
  'Mummy (Hindi)': CALLER_PROFILES.Mummy.script,
  'Bhaiya (Hindi)': CALLER_PROFILES.Bhaiya.script,
  'Didi (Hindi)': CALLER_PROFILES.Didi.script,
  'Friend (Hindi)':
    'अरे हाँ, मैं बस दो गली दूर ही हूँ अभी। तू फ़ोन पर बात करता रह जब तक मैं तेरे पास पहुँचता हूँ।',
  'Office / Cab (Hindi)': CALLER_PROFILES.Office.script,
};

export function inferGenderForCaller(callerName, explicitGender = 'auto') {
  if (explicitGender === 'male' || explicitGender === 'female') return explicitGender;
  const profile = CALLER_PROFILES[String(callerName || '').trim()];
  if (profile) return profile.gender;
  const lower = String(callerName || '').toLowerCase();
  if (/(papa|dad|father|bhaiya|bro|brother|uncle|sir|cab|driver)/.test(lower)) return 'male';
  return 'female';
}

export const DEFAULT_FAKECALL_CONFIG = {
  callerName: 'Papa',
  voiceGender: 'male', // 'auto' | 'male' | 'female'
  ringtone: 'classic',
  scriptPreset: 'Papa (Hindi)',
  customScript: CALLER_PROFILES.Papa.script,
  autoPlayVoiceOnAccept: true,
};

const STORAGE_KEY = 'saferoute_fakecall_config_v2';

export function loadFakeCallConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_FAKECALL_CONFIG, ...JSON.parse(raw) } : DEFAULT_FAKECALL_CONFIG;
  } catch {
    return DEFAULT_FAKECALL_CONFIG;
  }
}

export function saveFakeCallConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}
