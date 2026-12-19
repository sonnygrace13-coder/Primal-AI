// Primal AI — text-to-speech via ElevenLabs (realistic neural voices).
// The API key lives only here on the server (env ELEVENLABS_API_KEY) and is never sent to the browser.
// POST { text, voiceId?, lang? }  ->  audio/mpeg bytes (or JSON error).

const DEFAULT_VOICE = "21m00Tcm4TlvDq8ikWAM"; // "Rachel" — a clear, natural default
const DEFAULT_MODEL = "eleven_turbo_v2_5"; // fast + multilingual (auto-detects language)

function envTrim(name) {
  const v = process.env[name];
  return typeof v === "string" ? v.trim() : "";
}

// Read the JSON body whether Vercel parsed it for us or handed us a raw stream.
async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  const chunks = [];
  try {
    for await (const chunk of req) chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  } catch { return {}; }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  const key = envTrim("ELEVENLABS_API_KEY");
  if (!key) {
    return sendJson(res, 503, { error: "Voice service isn't set up. Add ELEVENLABS_API_KEY in Vercel." });
  }

  const body = await readBody(req);
  const text = String((body && body.text) || "").replace(/\s+/g, " ").trim().slice(0, 800);
  if (!text) return sendJson(res, 400, { error: "No text to speak." });

  const voiceId = (String((body && body.voiceId) || "").trim()) || envTrim("ELEVENLABS_VOICE_ID") || DEFAULT_VOICE;
  const model = envTrim("ELEVENLABS_MODEL") || DEFAULT_MODEL;

  let r;
  try {
    r = await fetch("https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(voiceId), {
      method: "POST",
      headers: {
        "xi-api-key": key,
        "Content-Type": "application/json",
        Accept: "audio/mpeg"
      },
      body: JSON.stringify({
        text,
        model_id: model,
        voice_settings: { stability: 0.4, similarity_boost: 0.85, style: 0.35, use_speaker_boost: true }
      })
    });
  } catch (e) {
    return sendJson(res, 502, { error: "Couldn't reach the voice service." });
  }

  if (!r.ok) {
    let detail = "";
    try { detail = (await r.text()).slice(0, 300); } catch { /* ignore */ }
    // 401 = bad key, 422 = bad voice id, 429 = out of free characters
    const msg =
      r.status === 401 ? "The ElevenLabs API key looks wrong."
      : r.status === 422 ? "That voice ID isn't valid for this account."
      : r.status === 429 ? "The ElevenLabs free character limit was reached for this month."
      : "The voice service returned an error.";
    return sendJson(res, r.status, { error: msg, detail });
  }

  let buf;
  try {
    buf = Buffer.from(await r.arrayBuffer());
  } catch (e) {
    return sendJson(res, 502, { error: "The voice service sent a bad response." });
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-store");
  res.end(buf);
}
