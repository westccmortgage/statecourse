(() => {
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const recovery = hash.get("type") === "recovery";
  const code = query.get("code");
  const error = query.get("error") || hash.get("error");
  if (recovery || code || error) document.documentElement.dataset.authCallback = "true";
  if (recovery) {
    const fragment = location.hash;
    history.replaceState(null, "", location.pathname);
    location.replace("/student/password/" + fragment);
    return;
  }
  if (code || error || hash.has("access_token")) history.replaceState(null, "", location.pathname);
  const show = text => {
    const element = document.getElementById("authFlowMessage");
    if (element) element.textContent = text;
  };
  // The OAuth callback has a fixed URL. Keep this course choice in this tab only.
  const returnKey = 'statecourse.oauth.returnTo';
  const safeReturn = value => typeof value === 'string' && /^\/(student\/|enroll\/|free-practice\/)/.test(value) && !/[\\\s#]/.test(value) ? value : '/student/';
  document.addEventListener("DOMContentLoaded", async () => {
    if (error) show("The sign-in or email link was cancelled or has expired. Please try again.");
    if (code) {
      show("Completing your sign-in…");
      try {
        const res = await fetch("/api/student/account", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "google_finish", code }) });
        if (!res.ok) throw new Error();
        let destination = '/student/';
        try {
          destination = safeReturn(sessionStorage.getItem(returnKey));
          sessionStorage.removeItem(returnKey);
        } catch {}
        location.replace(location.pathname.startsWith("/admin/") ? "/admin/console/" :
          destination);
        return;
      } catch { show("Google sign-in could not be completed. Start again using Continue with Google."); }
    }
    const button = document.getElementById("googleSignIn");
    if (!button) return;
    button.hidden = true;
    button.disabled = true;
    try {
      const res = await fetch("/api/student/account", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "capabilities" }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.providers?.google !== true) return;
      button.hidden = false;
      button.disabled = false;
    } catch { return; }
    button.addEventListener("click", async () => {
      button.disabled = true; show("Connecting to Google…");
      try {
        const res = await fetch("/api/student/account", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "google_start", returnTo: query.get("return_to") || location.pathname + location.search, destination: location.pathname.startsWith("/admin/") ? "admin" : "student" }) });
        const data = await res.json().catch(() => ({}));
        if (res.status === 428) { location.replace('/student/nmls-instructions/?next=' + encodeURIComponent(location.pathname + location.search)); return; }
        if (!res.ok) {
          if (data.error === "google_not_configured") button.hidden = true;
          show(data.error === "google_not_configured" ? "Google sign-in is not available yet. Please use email and password." : "Could not start Google sign-in. Please try again shortly.");
          return;
        }
        try {
          const selection = query.get('return_to') || (query.has('course') ? '/enroll/?course=' + encodeURIComponent(query.get('course')) : '/student/');
          sessionStorage.setItem(returnKey, safeReturn(selection));
        } catch {}
        location.assign(data.url);
      } catch { show("Could not connect. Check your connection and try again."); }
      finally { button.disabled = false; }
    });
  });
})();
