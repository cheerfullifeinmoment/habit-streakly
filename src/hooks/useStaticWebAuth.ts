import { useEffect, useState } from "react";

export interface StaticWebAuthUser {
  identityProvider?: string;
  userId?: string;
  userDetails?: string;
  userRoles?: string[];
}

interface MeResponse {
  clientPrincipal?: StaticWebAuthUser | null;
}

/**
 * Returns the Azure Static Web Apps client principal when the app is served
 * behind SWA authentication. Local Vite dev, tests and plain static hosts get
 * null silently.
 */
export function useStaticWebAuthUser(): StaticWebAuthUser | null {
  const [user, setUser] = useState<StaticWebAuthUser | null>(null);

  useEffect(() => {
    // Only a production build served by Static Web Apps exposes /.auth/me.
    // Skipping this in dev/test keeps local development free of auth.
    if (!import.meta.env.PROD || typeof fetch !== "function") return;

    let cancelled = false;
    fetch("/.auth/me", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: MeResponse | null) => {
        if (cancelled) return;
        const principal = data?.clientPrincipal;
        if (principal && typeof principal === "object") setUser(principal);
      })
      .catch(() => {
        // Hosts without SWA auth (e.g. a plain static server) return no session.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return user;
}
