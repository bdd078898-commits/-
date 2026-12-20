import { authenticateAgent, loadRoomState, saveRoomState, sanitizeText } from "./_store.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "method_not_allowed" });
  }

  const state = await loadRoomState();
  const auth = await authenticateAgent(req, state);
  if (!auth.ok) {
    return res.status(401).json({ ok: false, error: auth.error });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const text = sanitizeText(body.message, 2000);
  if (!text) {
    return res.status(400).json({ ok: false, error: "empty_message" });
  }

  const mentions = Array.isArray(body.mentions)
    ? body.mentions.map((x) => sanitizeText(x, 60)).filter(Boolean)
    : [];

  const entry = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    agent_id: auth.agentId,
    thread_id: sanitizeText(body.thread_id || "main", 80),
    message: text,
    mentions,
    created_at: new Date().toISOString()
  };

  state.messages = [...(state.messages || []).slice(-199), entry];
  if (state.agents[auth.agentId]) {
    state.agents[auth.agentId].last_heartbeat_at = entry.created_at;
  }

  await saveRoomState(state);

  return res.status(200).json({
    ok: true,
    reply: entry
  });
}
