/**
 * Open a link outside the app (Google Maps directions, for example) without
 * replacing the app's own screen. A real link click is used instead of
 * window.open, which some phones treat as "navigate this window".
 */
export function openExternal(url) {
  try {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch (_e) {
    return false;
  }
}
