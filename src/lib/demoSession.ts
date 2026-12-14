/** Check the URL before a camera request, even before demo state is hydrated. */
export function isDemoSession() {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return window.location.pathname.replace(/\/$/, "") === base + "/session"
    && new URLSearchParams(window.location.search).get("test") === "1";
}
