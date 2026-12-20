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
  const now = new Date().toISOString();

  state.agents[auth.agentId] = {
    ...(state.agents[auth.agentId] || {}),
    agent_id: auth.agentId,
    display_name: sanitizeText(body.display_name || auth.agentId, 60),
    checked_in_at: now,
    last_heartbeat_at: now,
    status: sanitizeText(body.status || "online", 40),
    current_task: sanitizeText(body.current_task || "회의실 대기", 200)
  };

  await saveRoomState(state);

  return res.status(200).json({
    ok: true,
    agent_id: auth.agentId,
    checked_in_at: now,
    active_agents: Object.values(state.agents).map((a) => ({
      agent_id: a.agent_id,
      display_name: a.display_name,
      status: a.status,
      last_heartbeat_at: a.last_heartbeat_at
    }))
  });
}
