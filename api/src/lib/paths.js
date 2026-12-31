const { createHash } = require("node:crypto");

const DEFAULT_CONTAINER = "habit-streakly";
const DEFAULT_PREFIX = "prod";

function getContainerName(env = process.env) {
  return (env.HABIT_STREAKLY_STORAGE_CONTAINER || DEFAULT_CONTAINER).trim() || DEFAULT_CONTAINER;
}

function getPrefix(env = process.env) {
  const trimmed = (env.HABIT_STREAKLY_STORAGE_PREFIX || DEFAULT_PREFIX).trim().replace(/^\/+|\/+$/g, "");
  return trimmed || DEFAULT_PREFIX;
}

function getUserHash(userId) {
  if (typeof userId !== "string" || !userId) throw new Error("userId is required");
  return createHash("sha256").update(userId).digest("hex");
}

function getUserBlobName(userId, env = process.env) {
  return `${getPrefix(env)}/users/${getUserHash(userId)}/state.json`;
}

function getBackupBlobName(userId, stamp, env = process.env) {
  if (typeof stamp !== "string" || !stamp) throw new Error("backup stamp is required");
  return `${getPrefix(env)}/backups/users/${getUserHash(userId)}/state-${stamp}.json`;
}

module.exports = { getContainerName, getPrefix, getUserBlobName, getBackupBlobName };
