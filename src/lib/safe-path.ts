/**
 * A path on this website, or null. Addresses that arrive in a link ("?redirect=…") could otherwise
 * send someone who just signed in to a copy of the site: "//evil.com" and "/\\evil.com" both leave it.
 */
export function safePath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith("/") || /[\\\s]/.test(path)) return null;
  try {
    const url = new URL(path, "https://zuno.invalid");
    return url.origin === "https://zuno.invalid" && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}
