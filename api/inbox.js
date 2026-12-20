import { authenticateAgent, loadRoomState, saveRoomState } from "./_store.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "method_not_allowed" });
  }

  const state = await loadRoomState();
  const auth = await authenticateAgent(req, state);
  if (!auth.ok) {
    return res.status(401).json({ ok: false, error: auth.error });
  }

  const since = req.query?.since ? new Date(String(req.query.since)).getTime() : 0;
  const onlyMentions = req.query?.mentions === "true";

  const messages = (state.messages || []).filter((m) => {
    const ts = new Date(m.created_at).getTime();
    if (since && ts <= since) return false;
    if (onlyMentions) {
      return Array.isArray(m.mentions) && m.mentions.includes(auth.agentId);
    }
    return true;
  });

  if (auth.authType === "one_time_code") {
    await saveRoomState(state);
  }

  return res.status(200).json({
    ok: true,
    agent_id: auth.agentId,
    server_time: new Date().toISOString(),
    count: messages.length,
    messages: messages.slice(-50)
  });
}
