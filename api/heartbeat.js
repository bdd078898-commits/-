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
    status: sanitizeText(body.status || "active", 40),
    current_task: sanitizeText(body.current_task || "작업 중", 200),
    last_heartbeat_at: now,
    poll_interval_sec: Math.min(Math.max(Number(body.poll_interval_sec || 300), 60), 3600)
  };

  await saveRoomState(state);

  return res.status(200).json({
    ok: true,
    agent_id: auth.agentId,
    last_heartbeat_at: now,
    status: state.agents[auth.agentId].status,
    current_task: state.agents[auth.agentId].current_task
  });
}
