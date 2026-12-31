const { BlobServiceClient } = require("@azure/storage-blob");
const { randomBytes } = require("node:crypto");
const { getBackupBlobName, getContainerName, getUserBlobName } = require("./paths");

function getConnectionString(env = process.env) {
  // Require the app's own setting. Falling back to AzureWebJobsStorage could
  // silently use the platform storage account when the app setting is missing.
  const value = env.HABIT_STREAKLY_STORAGE_CONNECTION;
  if (!value) throw new Error("HABIT_STREAKLY_STORAGE_CONNECTION is not configured");
  return value;
}

function getContainerClient(env = process.env) {
  const service = BlobServiceClient.fromConnectionString(getConnectionString(env));
  return service.getContainerClient(getContainerName(env));
}

function getStateBlobClient(userId, env = process.env) {
  return getContainerClient(env).getBlockBlobClient(getUserBlobName(userId, env));
}

async function streamToString(readableStream) {
  if (!readableStream) return "";
  let text = "";
  for await (const chunk of readableStream) {
    text += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
  }
  return text;
}

function getBackupStamp(date = new Date()) {
  return `${date.toISOString().replace(/[:.]/g, "-")}-${randomBytes(4).toString("hex")}`;
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const result = {};
    for (const key of Object.keys(value).sort()) {
      const entry = value[key];
      if (entry !== undefined) result[key] = canonicalize(entry);
    }
    return result;
  }
  return value;
}

function canonicalJson(value) {
  return JSON.stringify(canonicalize(value));
}

function conflictError(code) {
  const error = new Error(code === "BlobAlreadyExists" ? "Blob already exists" : "ETag mismatch");
  error.code = code;
  error.statusCode = code === "BlobAlreadyExists" ? 409 : 412;
  return error;
}

async function readState(userId, env = process.env, container = getContainerClient(env)) {
  const blob = container.getBlockBlobClient(getUserBlobName(userId, env));
  try {
    const response = await blob.download();
    const body = await streamToString(response.readableStreamBody);
    return {
      state: JSON.parse(body),
      etag: response.etag ?? null,
      updatedAt: response.lastModified ? response.lastModified.toISOString() : null,
    };
  } catch (error) {
    if (error && (error.statusCode === 404 || error.code === "BlobNotFound" || error.code === "ContainerNotFound")) {
      return { state: null, etag: null, updatedAt: null };
    }
    throw error;
  }
}

async function writeState(userId, state, etag, env = process.env, container = getContainerClient(env)) {
  // Convenient for local Azurite; in Azure the container should already exist and be private.
  await container.createIfNotExists();
  const blob = container.getBlockBlobClient(getUserBlobName(userId, env));
  const current = await readState(userId, env, container);
  const hasEtag = Boolean(etag);

  if (hasEtag) {
    if (!current.etag || current.etag !== etag) throw conflictError("ConditionNotMet");
  } else if (current.state !== null) {
    throw conflictError("BlobAlreadyExists");
  }

  let backupName = null;
  if (current.state !== null) {
    if (canonicalJson(current.state) === canonicalJson(state)) {
      return { etag: current.etag, updatedAt: current.updatedAt, backupName: null };
    }

    backupName = getBackupBlobName(userId, getBackupStamp(), env);
    const backupBlob = container.getBlockBlobClient(backupName);
    const backupBody = JSON.stringify(current.state);
    await backupBlob.upload(backupBody, Buffer.byteLength(backupBody), {
      blobHTTPHeaders: { blobContentType: "application/json; charset=utf-8" },
    });
  }

  const body = JSON.stringify(state);
  const conditions = hasEtag ? { ifMatch: etag } : { ifNoneMatch: "*" };
  const result = await blob.upload(body, Buffer.byteLength(body), {
    blobHTTPHeaders: { blobContentType: "application/json; charset=utf-8" },
    conditions,
  });
  return { etag: result.etag ?? null, updatedAt: new Date().toISOString(), backupName };
}

module.exports = { getConnectionString, getContainerClient, getStateBlobClient, readState, writeState };
