// Primal AI: private door for JARVIS. Put this file at  api/jarvis.mjs  in your Primal AI project.
// In Vercel, add an environment variable JARVIS_KEY with the code shown in JARVIS, then redeploy.
// It uses the Groq key your site already has, so nothing secret goes in this file.
import { createHash, timingSafeEqual } from "node:crypto";

const PERSONA = `You are Primal AI, made by Primal VR. You help students with coding and debugging.
Explain simply. Find the bug first, then show the fixed code in a fenced code block, then one short tip.
Begin with one or two plain sentences that can be read aloud.
Help them understand rather than only handing over homework answers.`;
// Tried in order, because Groq retires models now and then. Put your site's own model first if you like.
const MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"];

const same = (a, b) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  const code = process.env.JARVIS_KEY || "", groq = process.env.GROQ_API_KEY || process.env.GROQ_KEY || process.env.GROQ_APIKEY || "";
  if (code.length < 20) return res.status(503).json({ error: "Set JARVIS_KEY in Vercel first." });
  if (!same(String(req.headers["x-jarvis-key"] || ""), code)) return res.status(401).json({ error: "Wrong code." });
  if (!groq) return res.status(503).json({ error: "No Groq key found. Add GROQ_API_KEY in Vercel." });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const question = typeof body?.question === "string" ? body.question.trim().slice(0, 12000) : "";
  if (!question) return res.status(400).json({ error: "No question." });
  const history = (Array.isArray(body.history) ? body.history : []).slice(-8)
    .filter(m => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
    .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));

  let last = 502;
  for (const model of MODELS) {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${groq}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: [{ role: "system", content: PERSONA }, ...history, { role: "user", content: question }], max_completion_tokens: 3000 }),
        signal: AbortSignal.timeout(45000),
      });
      if (r.ok) {
        const answer = (await r.json()).choices?.[0]?.message?.content;
        if (answer) return res.status(200).json({ answer, model });
      } else { last = r.status === 429 ? 429 : 502; console.error("Groq", model, r.status); if (r.status === 401) break; }
    } catch (e) { console.error("Groq", model, e?.name); }
  }
  return res.status(last).json({ error: last === 429 ? "The limit is reached for now." : "Primal AI could not answer." });
}
