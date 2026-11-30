// Groq Conversational AI Engine for Kaam Pukar
// Uses backend /api/ai/chat if available, or direct Groq API if user provides a Groq key in browser.
// Gracefully returns null if no key is configured so the deterministic state machine handles the call.

const GROQ_KEY_STORAGE = 'kaampukar_groq_key';

export function getGroqApiKey() {
  try {
    return localStorage.getItem(GROQ_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setGroqApiKey(key) {
  try {
    if (key && key.trim()) localStorage.setItem(GROQ_KEY_STORAGE, key.trim());
    else localStorage.removeItem(GROQ_KEY_STORAGE);
  } catch {}
}

function buildSystemPrompt({ role, language, callState, draft }) {
  const langRule =
    language === 'en'
      ? 'Respond ONLY in simple, warm English. Do NOT use any Hindi words.'
      : language === 'hinglish'
      ? 'Respond in simple, warm Hinglish (Roman script, e.g., "Theek hai ji, aapka rate 700 rupaye hai.").'
      : 'Respond in simple, warm, polite Hindi (Devanagari script, "aap" form).';

  const roleGoal =
    role === 'worker'
      ? `You are Kaam Pukar calling a daily-wage worker to build their profile.
Required fields: name, trade (one of: Painter, Plumber, Mason, Electrician, Helper, Domestic Worker, Driver), city (e.g. Chandigarh, Jodhpur, Jaipur, Delhi, Lucknow, Patna), daily_rate (number between 200 and 3000).
States: W0 (ask name) -> W1 (ask trade) -> W2 (ask city) -> W3 (ask daily_rate) -> W4 (read back all 4 fields & ask yes/no confirmation).`
      : `You are Kaam Pukar helping an employer/customer post a job.
Required fields: trade (one of: Painter, Plumber, Mason, Electrician, Helper, Domestic Worker, Driver), city/place, pay (daily budget number).
States: E0 (initial greeting) -> E1 (ask ONLY missing fields, one at a time) -> E2 (read back trade, place, pay & ask yes/no confirmation).`;

  return `${roleGoal}
Current callState: ${callState}
Already collected context (DO NOT ask again for fields already filled here): ${JSON.stringify(draft || {})}
${langRule}
Keep your reply under 15 words, natural like a friendly phone call.
Return STRICT JSON only:
{
  "reply": "<spoken reply to user>",
  "extracted": { "name": null, "trade": null, "city": null, "daily_rate": null, "pay": null, "place": null, "yesNo": null },
  "nextState": "<state code>"
}`;
}

export async function callGroqAssistant({ role, language, callState, draft, history = [], userText }) {
  const apiKey = getGroqApiKey();
  const systemPrompt = buildSystemPrompt({ role, language, callState, draft });
  const messages = [
    ...history.slice(-6),
    { role: 'user', content: userText },
  ];

  // 1. Try backend proxy first (works if GROQ_API_KEY is set on server OR apiKey is passed)
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemPrompt, messages, apiKey: apiKey || undefined }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.reply) return data;
    }
  } catch {
    // Backend not running; fall through to direct browser call if user provided a key
  }

  // 2. Direct browser call to Groq if user provided their Groq API key
  if (!apiKey) return null;

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: systemPrompt }, ...messages],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    return JSON.parse(content);
  } catch {
    return null;
  }
}
