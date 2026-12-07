(function () {
  const form = document.getElementById("auth-login");
  if (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const msg = document.getElementById("auth-msg");
      const data = new FormData(form);
      const mode = form.dataset.mode;
      const url = mode === "apply" ? "/api/apply/login" : "/api/staff/login";
      const body = mode === "apply"
        ? { code: data.get("code") }
        : { username: data.get("username"), password: data.get("password") };
      msg.textContent = "Checking…";
      let response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(body)
        });
      } catch (error) {
        msg.textContent = "The office server is not available. Call (678) 290-0070.";
        return;
      }
      if (response.ok) {
        const payload = await response.json().catch(function () { return {}; });
        if (form.dataset.next === "role") {
          location.href = payload.role === "admin" ? "/admin.html" : "/assessment.html";
          return;
        }
        location.reload();
        return;
      }
      const payload = await response.json().catch(function () { return {}; });
      msg.textContent = payload.error || "That sign-in was not accepted.";
    });
  }

  document.querySelectorAll("[data-sign-out]").forEach(function (button) {
    button.addEventListener("click", async function () {
      await fetch("/api/staff/logout", { method: "POST", credentials: "same-origin" });
      location.reload();
    });
  });
})();
