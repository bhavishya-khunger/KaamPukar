// Voice Engine — wraps Web Speech API
// Handles SpeechSynthesis and SpeechRecognition with hi-IN

export const CONFIDENCE_OK = 0.75;
export const CONFIDENCE_NOISE = 0.5;
export const SILENCE_TIMEOUT_MS = 10000;

let currentUtterance = null;
let preferredVoice = null;

// Pre-load the best hi-IN voice
export function initVoices() {
  return new Promise((resolve) => {
    const load = () => {
      const voices = window.speechSynthesis?.getVoices() || [];
      preferredVoice =
        voices.find(v => v.lang === 'hi-IN' && v.localService) ||
        voices.find(v => v.lang === 'hi-IN') ||
        voices.find(v => v.lang.startsWith('hi')) ||
        null;
      resolve(preferredVoice);
    };
    if (window.speechSynthesis) {
      if (window.speechSynthesis.getVoices().length > 0) {
        load();
      } else {
        window.speechSynthesis.onvoiceschanged = load;
        // Fallback timeout
        setTimeout(load, 1000);
      }
    } else {
      resolve(null);
    }
  });
}

export function speak(text, options = {}) {
  return new Promise((resolve, reject) => {
    if (!window.speechSynthesis) {
      resolve();
      return;
    }
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const targetLang = options.lang || 'hi-IN';
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = targetLang;
    utterance.rate = options.rate || 0.9;
    utterance.pitch = options.pitch || 1.0;
    utterance.volume = options.volume || 1.0;

    const voices = window.speechSynthesis.getVoices() || [];
    const matchedVoice =
      voices.find(v => v.lang === targetLang && v.localService) ||
      voices.find(v => v.lang === targetLang) ||
      voices.find(v => v.lang.startsWith(targetLang.split('-')[0])) ||
      (targetLang === 'hi-IN' ? preferredVoice : null);

    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onend = () => resolve();
    utterance.onerror = (e) => {
      if (e.error !== 'interrupted') reject(e);
      else resolve();
    };

    currentUtterance = utterance;
    window.speechSynthesis.speak(utterance);
  });
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel();
  currentUtterance = null;
}

export function isSpeechSynthesisSupported() {
  return 'speechSynthesis' in window;
}

export function isSpeechRecognitionSupported() {
  return 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window;
}

export function createRecognizer(onResult, onError, onSilence, lang = 'hi-IN') {
  if (!isSpeechRecognitionSupported()) {
    return null;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new SpeechRecognition();
  rec.lang = lang;
  rec.interimResults = true;
  rec.maxAlternatives = 3;
  rec.continuous = false;

  let silenceTimer = null;
  let finalResult = null;
  let userHasSpoken = false;
  let deliveredFinal = false;

  const resetSilenceTimer = () => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      try { rec.stop(); } catch {}
      onSilence && onSilence();
    }, SILENCE_TIMEOUT_MS);
  };

  rec.onstart = () => {
    // Grace period before firing silence if no sound is detected at all
    silenceTimer = setTimeout(() => {
      if (!userHasSpoken && !deliveredFinal) {
        try { rec.stop(); } catch {}
        onSilence && onSilence();
      }
    }, SILENCE_TIMEOUT_MS + 4000);
  };

  rec.onsoundstart = () => {
    userHasSpoken = true;
    resetSilenceTimer();
  };

  rec.onresult = (event) => {
    resetSilenceTimer();
    const results = event.results;
    for (let i = event.resultIndex; i < results.length; i++) {
      const result = results[i];
      if (result.isFinal) {
        finalResult = {
          transcript: result[0].transcript,
          confidence: result[0].confidence,
          alternatives: Array.from(result).map(alt => ({
            transcript: alt.transcript,
            confidence: alt.confidence,
          })),
        };
      }
    }
    const last = results[results.length - 1];
    if (last && !deliveredFinal) {
      const interim = last[0];
      if (last.isFinal) {
        deliveredFinal = true;
        clearTimeout(silenceTimer);
      }
      onResult({
        transcript: interim.transcript,
        confidence: interim.confidence,
        isFinal: last.isFinal,
      });
    }
  };

  rec.onerror = (event) => {
    clearTimeout(silenceTimer);
    if (event.error === 'no-speech') {
      onSilence && onSilence();
    } else {
      onError && onError(event.error);
    }
  };

  rec.onend = () => {
    clearTimeout(silenceTimer);
    if (finalResult && !deliveredFinal) {
      deliveredFinal = true;
      onResult({ ...finalResult, isFinal: true });
    }
  };

  return rec;
}

// Intent detection helpers
const YES_WORDS = ['हाँ', 'हां', 'ha', 'haan', 'hanji', 'haanji', 'ji', 'theek hai',
  'theek', 'sahi', 'bilkul', 'zaroor', 'ok', 'okay', 'yes', 'correct', 'हाँ जी',
  'ठीक है', 'सही है', 'बिल्कुल', 'ज़रूर'];

const NO_WORDS = ['ना', 'नहीं', 'nahi', 'nahin', 'na', 'naa', 'no', 'mat',
  'galat', 'गलत', 'नहीं', 'मत', 'ना'];

export function detectYesNo(transcript) {
  if (!transcript) return null;
  const t = transcript.toLowerCase().trim();

  // Check for contradiction
  const hasYes = YES_WORDS.some(w => t.includes(w.toLowerCase()));
  const hasNo = NO_WORDS.some(w => t.includes(w.toLowerCase()));

  if (hasYes && hasNo) return 'contradiction';
  if (hasYes) return 'yes';
  if (hasNo) return 'no';
  return null;
}

export function detectHelp(transcript) {
  if (!transcript) return false;
  const t = transcript.toLowerCase();
  return t.includes('madad') || t.includes('help') || t.includes('मदद') ||
    t.includes('samajh nahi') || t.includes('समझ नहीं');
}

// Levenshtein distance for fuzzy matching
export function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0)
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

// Trade detection with synonyms
const TRADE_SYNONYMS = {
  Painter: ['painter', 'paint', 'painting', 'rangsaaz', 'rang saaz', 'paint wala', 'paintar',
    'पेंटर', 'रंगसाज', 'पेंट', 'रंग करना'],
  Plumber: ['plumber', 'nalsaaz', 'nal saaz', 'pipe wala', 'paani wala', 'plumbar',
    'प्लंबर', 'नलसाज', 'नल'],
  Mason: ['mason', 'mistri', 'raj mistri', 'rajmistri', 'mistry', 'construction',
    'मिस्त्री', 'राज मिस्त्री', 'मेसन'],
  Electrician: ['electrician', 'bijli wala', 'electric', 'wiring', 'bijliwala', 'bijli',
    'इलेक्ट्रीशियन', 'बिजली वाला', 'बिजली'],
  Helper: ['helper', 'mazdoor', 'labour', 'labor', 'majdoor', 'help',
    'मजदूर', 'हेल्पर', 'लेबर'],
  'Domestic Worker': ['maid', 'kaam wali', 'bai', 'cleaning', 'jhadu', 'bartan',
    'घरेलू', 'काम वाली', 'बाई', 'मेड'],
  Driver: ['driver', 'gaadi', 'gaadi chalana', 'drive', 'car wala',
    'ड्राइवर', 'गाड़ी', 'वाहन'],
};

export function detectTrade(transcript) {
  if (!transcript) return null;
  const t = transcript.toLowerCase().trim();

  for (const [trade, synonyms] of Object.entries(TRADE_SYNONYMS)) {
    for (const syn of synonyms) {
      if (t.includes(syn.toLowerCase())) return trade;
      // Fuzzy match (distance ≤ 2) on individual words
      const words = t.split(/\s+/);
      for (const word of words) {
        if (word.length > 3 && levenshtein(word, syn.toLowerCase()) <= 2) {
          return trade;
        }
      }
    }
  }
  return null;
}

const CITY_LIST = ['chandigarh', 'jodhpur', 'jaipur', 'delhi', 'lucknow', 'patna',
  'चंडीगढ़', 'जोधपुर', 'जयपुर', 'दिल्ली', 'लखनऊ', 'पटना'];

const CITY_MAP = {
  'chandigarh': 'Chandigarh', 'चंडीगढ़': 'Chandigarh', 'chandigadh': 'Chandigarh',
  'jodhpur': 'Jodhpur', 'जोधपुर': 'Jodhpur',
  'jaipur': 'Jaipur', 'जयपुर': 'Jaipur',
  'delhi': 'Delhi', 'new delhi': 'Delhi', 'दिल्ली': 'Delhi',
  'lucknow': 'Lucknow', 'लखनऊ': 'Lucknow',
  'patna': 'Patna', 'पटना': 'Patna',
};

export function detectCity(transcript) {
  if (!transcript) return null;
  const t = transcript.toLowerCase().trim();

  for (const [key, city] of Object.entries(CITY_MAP)) {
    if (t.includes(key)) return city;
  }

  // Fuzzy
  const words = t.split(/\s+/);
  for (const word of words) {
    for (const cityKey of Object.keys(CITY_MAP)) {
      if (cityKey.length > 4 && levenshtein(word, cityKey) <= 2) {
        return CITY_MAP[cityKey];
      }
    }
  }

  return null;
}

export function normalizeText(text) {
  if (!text) return '';
  // Basic normalization: trim, collapse spaces
  return text.trim().replace(/\s+/g, ' ');
}
