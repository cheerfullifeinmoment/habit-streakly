const { app } = require("@azure/functions");
const { getPrincipal, isOwner } = require("../lib/auth");
const { readState, writeState } = require("../lib/store");
const { validateState } = require("../lib/validate");

const MAX_STATE_BYTES = 1024 * 1024;

function jsonResponse(status, body) {
  return {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

function isConflictError(error) {
  if (!error) return false;
  return (
    error.statusCode === 409 ||
    error.statusCode === 412 ||
    error.code === "ConditionNotMet" ||
    error.code === "BlobAlreadyExists"
  );
}

/**
 * Safe, non-secret diagnostic code for a 500 response. It lets the owner tell
 * a missing/malformed app setting apart from a Storage authorization/network error.
 */
function describeFailure(error) {
  const message = error && typeof error.message === "string" ? error.message : "";
  if (message.includes("HABIT_STREAKLY_STORAGE_CONNECTION is not configured")) {
    return "storage_not_configured";
  }
  if (/connection string/i.test(message)) return "invalid_storage_connection";
  if (error && error.code) return `storage_${String(error.code)}`;
  if (error && error.statusCode) return `http_${error.statusCode}`;
  return "server_error";
}

async function stateHandler(request, context) {
  const principal = getPrincipal(request);
  if (!principal) return jsonResponse(401, { error: "unauthorized" });
  if (!isOwner(principal)) return jsonResponse(403, { error: "forbidden" });
  if (!principal.userId) return jsonResponse(401, { error: "unauthorized" });
  const userId = principal.userId;

  try {
    if (request.method === "GET") {
      const current = await readState(userId);
      return jsonResponse(200, { state: current.state, etag: current.etag, updatedAt: current.updatedAt });
    }

    if (request.method === "PUT") {
      let payload;
      try {
        payload = await request.json();
      } catch {
        return jsonResponse(400, { error: "invalid_json" });
      }
      if (!payload || typeof payload !== "object") return jsonResponse(400, { error: "invalid_payload" });
      const etag = payload.etag ?? null;
      if (etag !== null && typeof etag !== "string") return jsonResponse(400, { error: "invalid_etag" });
      if (!validateState(payload.state)) return jsonResponse(400, { error: "invalid_state" });
      if (Buffer.byteLength(JSON.stringify(payload.state), "utf8") > MAX_STATE_BYTES) {
        return jsonResponse(413, { error: "state_too_large" });
      }

      try {
        const saved = await writeState(userId, payload.state, etag);
        if (!saved.etag) return jsonResponse(500, { error: "missing_etag" });
        return jsonResponse(200, { etag: saved.etag, updatedAt: saved.updatedAt });
      } catch (error) {
        if (isConflictError(error)) {
          const current = await readState(userId);
          return jsonResponse(409, {
            error: "conflict",
            state: current.state,
            etag: current.etag,
            updatedAt: current.updatedAt,
          });
        }
        throw error;
      }
    }

    return jsonResponse(405, { error: "method_not_allowed" });
  } catch (error) {
    context?.error?.("Streakly state function failed", error);
    return jsonResponse(500, { error: "server_error", reason: describeFailure(error) });
  }
}

app.http("state", {
  methods: ["GET", "PUT"],
  authLevel: "anonymous",
  route: "state",
  handler: stateHandler,
});

module.exports = { stateHandler };
