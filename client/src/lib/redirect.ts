export const DEFAULT_AUTH_REDIRECT = "/dashboard";

const AUTH_ROUTE_PREFIXES = [
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
] as const;

const INTERNAL_ORIGIN = "http://syncsphere.local";

function hasControlOrBackslash(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) {
      return true;
    }
  }
  return false;
}

export interface RedirectLocationLike {
  search?: string;
  state?: unknown;
}

/**
 * Validates and normalizes an internal redirect target.
 * Rejects external URLs, protocol-relative paths, schemes, backslashes,
 * control characters, and authentication routes to prevent open redirects
 * and redirect loops.
 */
export function getSafeReturnTo(
  candidate: unknown,
  fallback: string = DEFAULT_AUTH_REDIRECT
): string {
  if (typeof candidate !== "string") {
    return fallback;
  }

  const trimmed = candidate.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    hasControlOrBackslash(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, INTERNAL_ORIGIN);

    if (
      parsed.origin !== INTERNAL_ORIGIN ||
      parsed.username !== "" ||
      parsed.password !== "" ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return fallback;
    }

    const isAuthRoute = AUTH_ROUTE_PREFIXES.some(
      (prefix) =>
        parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`)
    );

    if (isAuthRoute) {
      return fallback;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Reads and validates a returnTo path from router state or query parameters.
 */
export function readReturnToFromLocation(
  location: RedirectLocationLike,
  fallback: string = DEFAULT_AUTH_REDIRECT
): string {
  if (
    location.state &&
    typeof location.state === "object" &&
    "returnTo" in location.state
  ) {
    const stateCandidate = (location.state as { returnTo?: unknown }).returnTo;
    const safeStateReturnTo = getSafeReturnTo(stateCandidate, "");
    if (safeStateReturnTo) {
      return safeStateReturnTo;
    }
  }

  const searchParams = new URLSearchParams(location.search || "");
  const queryCandidate = searchParams.get("returnTo");
  return getSafeReturnTo(queryCandidate, fallback);
}

/**
 * Appends a validated returnTo query parameter to an internal auth path
 * when the target differs from the default dashboard redirect.
 */
export function buildAuthPathWithReturnTo(
  basePath: string,
  returnTo?: unknown
): string {
  const safeReturnTo = getSafeReturnTo(returnTo, "");
  if (!safeReturnTo || safeReturnTo === DEFAULT_AUTH_REDIRECT) {
    return basePath;
  }

  const separator = basePath.includes("?") ? "&" : "?";
  return `${basePath}${separator}returnTo=${encodeURIComponent(safeReturnTo)}`;
}
