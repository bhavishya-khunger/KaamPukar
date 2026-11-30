// Number parsing utility for Kaam Pukar
// Converts spoken Hindi/Hinglish/English amounts to integers

const DEVANAGARI_DIGITS = {
  '०': 0, '१': 1, '२': 2, '३': 3, '४': 4,
  '५': 5, '६': 6, '७': 7, '८': 8, '९': 9,
};

const ONES = {
  'ek': 1, 'ek': 1, 'do': 2, 'teen': 3, 'char': 4, 'paanch': 5, 'chhe': 6,
  'saat': 7, 'sat': 7, 'aath': 8, 'nau': 9, 'das': 10, 'gyarah': 11,
  'barah': 12, 'terah': 13, 'chaudah': 14, 'pandrah': 15, 'solah': 16,
  'satrah': 17, 'atharah': 18, 'unnees': 19, 'bees': 20,
  'ikkees': 21, 'baaees': 22, 'tees': 30, 'chaalis': 40,
  'pachaas': 50, 'saath': 60, 'sattar': 70, 'assi': 80, 'nabbe': 90,
  'ek': 1, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5,
  'छह': 6, 'छ': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15,
  'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19, 'बीस': 20,
  'इक्कीस': 21, 'बाईस': 22, 'तीस': 30, 'चालीस': 40,
  'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
  'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6,
  'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12,
  'thirteen': 13, 'fourteen': 14, 'fifteen': 15, 'sixteen': 16,
  'seventeen': 17, 'eighteen': 18, 'nineteen': 19, 'twenty': 20,
  'thirty': 30, 'forty': 40, 'fifty': 50, 'sixty': 60,
  'seventy': 70, 'eighty': 80, 'ninety': 90,
};

const MULTIPLIERS = {
  'sau': 100, 'सौ': 100, 'hundred': 100,
  'hazaar': 1000, 'hajar': 1000, 'हज़ार': 1000, 'हजार': 1000, 'thousand': 1000,
  'lakh': 100000, 'लाख': 100000,
};

const SPECIAL = {
  'dedh': 1.5, 'dedha': 1.5, 'डेढ़': 1.5, 'डेढ': 1.5,
  'dhai': 2.5, 'dhaai': 2.5, 'ढाई': 2.5,
  'saade teen': 3.5, 'साढ़े तीन': 3.5,
  'saade chaar': 4.5, 'साढ़े चार': 4.5,
  'saade paanch': 5.5, 'साढ़े पाँच': 5.5,
};

function normalizeScript(text) {
  // Convert Devanagari digits to Roman
  let result = text;
  for (const [dev, num] of Object.entries(DEVANAGARI_DIGITS)) {
    result = result.replaceAll(dev, String(num));
  }
  return result;
}

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[.,!?।]/g, ' ')
    .replace(/rupay[ea]?|rupaiye|रुपये|रुपए|रुपया|rs\.?|₹/gi, '')
    .trim()
    .split(/\s+/)
    .filter(t => t.length > 0);
}

export function parseHindiNumber(input) {
  if (!input || typeof input !== 'string') return null;

  let text = normalizeScript(input.trim());

  // Try plain integer first (including devanagari-converted)
  const plainInt = parseInt(text.replace(/[^0-9]/g, ''), 10);
  if (!isNaN(plainInt) && text.replace(/[^0-9]/g, '') === text.replace(/\s+/g, '')) {
    return plainInt;
  }

  // Try pure digit extraction if text is mostly digits
  const digitsOnly = text.replace(/[^0-9]/g, '');
  if (digitsOnly.length > 0 && digitsOnly.length >= text.replace(/\s+/g, '').length * 0.6) {
    const n = parseInt(digitsOnly, 10);
    if (!isNaN(n)) return n;
  }

  const lowerText = text.toLowerCase();

  // Check special fractions first (dedh, dhai, saade X)
  for (const [key, multiplier] of Object.entries(SPECIAL)) {
    if (lowerText.includes(key)) {
      // Look for what comes after saade/dedh/dhai
      const afterSpecial = lowerText.replace(key, '').trim();
      const tokens = tokenize(afterSpecial);
      let base = 1;
      for (const token of tokens) {
        if (MULTIPLIERS[token]) {
          base = multiplier * MULTIPLIERS[token];
          break;
        }
      }
      if (base !== 1) return Math.round(base);
      // dedh sau = 150, dhai sau = 250 etc
      return null;
    }
  }

  // General parsing: accumulate tokens
  const tokens = tokenize(text);
  if (tokens.length === 0) return null;

  let total = 0;
  let current = 0;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    // Plain integer token
    const intVal = parseInt(token, 10);
    if (!isNaN(intVal)) {
      current += intVal;
      continue;
    }

    // Word-to-number lookup
    if (ONES[token] !== undefined) {
      current += ONES[token];
      continue;
    }

    if (MULTIPLIERS[token] !== undefined) {
      const mult = MULTIPLIERS[token];
      if (current === 0) current = 1;
      if (mult >= 1000) {
        total += current * mult;
        current = 0;
      } else {
        // sau (100): current * 100
        current = current * mult;
      }
      continue;
    }

    // "saade" prefix — look ahead
    if (token === 'saade' || token === 'साढ़े') {
      let baseWord = tokens[i + 1] || '';
      let multWord = tokens[i + 2] || '';
      let baseVal = ONES[baseWord] || 0;
      let multVal = MULTIPLIERS[multWord] || 0;
      if (baseVal && multVal) {
        current = (baseVal + 0.5) * multVal;
        i += 2;
      }
      continue;
    }
  }

  total += current;

  if (total <= 0) return null;
  return Math.round(total);
}

export const VALID_RATE_MIN = 200;
export const VALID_RATE_MAX = 3000;

export function isValidDailyRate(amount) {
  return amount >= VALID_RATE_MIN && amount <= VALID_RATE_MAX;
}

export function formatAmountHindi(amount) {
  if (amount >= 1000) {
    const thousands = Math.floor(amount / 1000);
    const remainder = amount % 1000;
    if (remainder === 0) return `${formatThousands(thousands)} हज़ार`;
    return `${formatThousands(thousands)} हज़ार ${formatHundreds(remainder)}`;
  }
  return formatHundreds(amount);
}

function formatThousands(n) {
  const words = ['', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'];
  return words[n] || String(n);
}

function formatHundreds(n) {
  if (n === 100) return 'सौ';
  if (n === 150) return 'डेढ़ सौ';
  if (n === 200) return 'दो सौ';
  if (n === 250) return 'ढाई सौ';
  const hundreds = Math.floor(n / 100);
  const tens = n % 100;
  const hundredWords = ['', 'एक सौ', 'दो सौ', 'तीन सौ', 'चार सौ', 'पाँच सौ', 'छह सौ', 'सात सौ', 'आठ सौ', 'नौ सौ'];
  const tensWords = {
    10: 'दस', 11: 'ग्यारह', 12: 'बारह', 13: 'तेरह', 14: 'चौदह', 15: 'पंद्रह',
    16: 'सोलह', 17: 'सत्रह', 18: 'अठारह', 19: 'उन्नीस', 20: 'बीस',
    25: 'पच्चीस', 30: 'तीस', 40: 'चालीस', 50: 'पचास',
    60: 'साठ', 70: 'सत्तर', 80: 'अस्सी', 90: 'नब्बे',
  };
  let result = hundredWords[hundreds] || '';
  if (tens > 0) {
    result += (result ? ' ' : '') + (tensWords[tens] || String(tens));
  }
  return result || String(n);
}

// Tests (run in browser console: testNumberParser())
export function testNumberParser() {
  const cases = [
    ['सात सौ', 700], ['saat sau', 700], ['700', 700], ['700 rupaye', 700],
    ['सौ रुपये', 100], ['एक हज़ार', 1000], ['बारह सौ', 1200],
    ['आठ सौ पचास', 850], ['seven hundred', 700], ['700 rupees', 700],
    ['650', 650], ['ek hazaar', 1000],
  ];
  let passed = 0;
  for (const [input, expected] of cases) {
    const result = parseHindiNumber(input);
    const ok = result === expected;
    if (ok) passed++;
    console.log(`${ok ? '✓' : '✗'} "${input}" => ${result} (expected ${expected})`);
  }
  console.log(`${passed}/${cases.length} tests passed`);
}
