const DEV_PRINCIPAL = Object.freeze({
  identityProvider: "dev",
  userId: "local-dev-user",
  userDetails: "local-dev@example.invalid",
  userRoles: Object.freeze(["anonymous", "authenticated", "owner"]),
});

/**
 * Azure Static Web Apps sends x-ms-client-principal as base64-encoded JSON.
 * Returns the normalized principal or null when the header is missing/invalid.
 */
function parsePrincipal(encoded) {
  if (typeof encoded !== "string" || !encoded) return null;
  try {
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    const raw = JSON.parse(decoded);
    if (!raw || typeof raw !== "object") return null;
    return {
      identityProvider: typeof raw.identityProvider === "string" ? raw.identityProvider : undefined,
      userId: typeof raw.userId === "string" ? raw.userId : undefined,
      userDetails: typeof raw.userDetails === "string" ? raw.userDetails : undefined,
      userRoles: Array.isArray(raw.userRoles) ? raw.userRoles.filter((role) => typeof role === "string") : [],
    };
  } catch {
    return null;
  }
}

function isOwner(principal) {
  return Boolean(principal && Array.isArray(principal.userRoles) && principal.userRoles.includes("owner"));
}

/**
 * Azure Functions / Static Web Apps sets WEBSITE_INSTANCE_ID and
 * WEBSITE_SITE_NAME, and runs with AZURE_FUNCTIONS_ENVIRONMENT=Production.
 * Core Tools sets AZURE_FUNCTIONS_ENVIRONMENT=Development or leaves it unset.
 */
function isLocalDevEnvironment(env) {
  return !env.WEBSITE_INSTANCE_ID && !env.WEBSITE_SITE_NAME && env.AZURE_FUNCTIONS_ENVIRONMENT !== "Production";
}

/**
 * Reads the SWA principal from the request. For local development only, a
 * gitignored local.settings.json can set HABIT_STREAKLY_DEV_AUTH_BYPASS=true;
 * the bypass is ignored on Azure.
 */
function getPrincipal(request, env = process.env) {
  let header;
  try {
    header = request?.headers?.get?.("x-ms-client-principal");
  } catch {
    header = undefined;
  }
  const principal = parsePrincipal(header);
  if (principal) return principal;
  if (env.HABIT_STREAKLY_DEV_AUTH_BYPASS === "true" && isLocalDevEnvironment(env)) {
    return { ...DEV_PRINCIPAL, userRoles: [...DEV_PRINCIPAL.userRoles] };
  }
  return null;
}

module.exports = { parsePrincipal, isOwner, getPrincipal };
