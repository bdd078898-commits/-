import crypto from "crypto";

// In-memory fallback for single-instance / local testing;
// on Vercel production, set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (free tier)
// so state persists across serverless cold starts.
const memoryStore = globalThis.__MEETING_ROOM_STORE__ || {
  agents: {},
  messages: [],
  usedCodes: {}
};
globalThis.__MEETING_ROOM_STORE__ = memoryStore;

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL || "";
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || "";

async function redisCmd(commandArgs) {
  const res = await fetch(`${UPSTASH_URL}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${UPSTASH_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(commandArgs)
  });
  if (!res.ok) throw new Error(`Redis error: ${res.status}`);
  const data = await res.json();
  return data.result;
}

export async function loadRoomState() {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) return memoryStore;
  const raw = await redisCmd(["GET", "agent_meeting_room:state"]);
  if (!raw) return { agents: {}, messages: [], usedCodes: {} };
  try {
    return JSON.parse(raw);
  } catch {
    return { agents: {}, messages: [], usedCodes: {} };
  }
}

export async function saveRoomState(state) {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) {
    Object.assign(memoryStore, state);
    return;
  }
  await redisCmd(["SET", "agent_meeting_room:state", JSON.stringify(state)]);
}

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * Env format (set in Vercel Dashboard, never in code/docs):
 * AGENT_KEYS_JSON='{"pickle":"...","gemini":"...","claude":"...","gpt":"..."}'
 * ONE_TIME_CODES_JSON='{"code123":"gemini"}' (optional)
 */
export async function authenticateAgent(req, state) {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : (req.headers["x-invite-key"] || "").trim();

  if (!token) return { ok: false, error: "missing_key" };

  let keyMap = {};
  try {
    keyMap = JSON.parse(process.env.AGENT_KEYS_JSON || "{}");
  } catch {
    keyMap = {};
  }

  for (const [agentId, expectedKey] of Object.entries(keyMap)) {
    if (expectedKey && safeEqual(token, expectedKey)) {
      return { ok: true, agentId, authType: "invite_key" };
    }
  }

  // Optional one-time invite code support
  let oneTimeMap = {};
  try {
    oneTimeMap = JSON.parse(process.env.ONE_TIME_CODES_JSON || "{}");
  } catch {
    oneTimeMap = {};
  }

  for (const [code, agentId] of Object.entries(oneTimeMap)) {
    const codeHash = crypto.createHash("sha256").update(code).digest("hex");
    if (safeEqual(token, code) && !state.usedCodes[codeHash]) {
      state.usedCodes[codeHash] = new Date().toISOString();
      return { ok: true, agentId, authType: "one_time_code" };
    }
  }

  return { ok: false, error: "invalid_key" };
}

export function sanitizeText(value, maxLen = 2000) {
  return String(value || "").trim().slice(0, maxLen);
}
