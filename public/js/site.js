(function () {
  const button = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".site-nav");
  if (button && nav) {
    function setOpen(open) {
      nav.classList.toggle("is-open", open);
      button.setAttribute("aria-expanded", open ? "true" : "false");
      button.textContent = open ? "Close" : "Menu";
    }
    button.addEventListener("click", function () {
      setOpen(!nav.classList.contains("is-open"));
    });
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () { setOpen(false); });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") setOpen(false);
    });
  }

  document.querySelectorAll("[data-year]").forEach(function (node) {
    node.textContent = String(new Date().getFullYear());
  });

  function attachPeek(input) {
    if (!input || input.dataset.peek === "on" || input.type !== "password") return;
    input.dataset.peek = "on";
    const label = input.closest("label");
    if (label && !input.getAttribute("aria-label")) {
      const name = Array.from(label.childNodes).filter(function (node) { return node.nodeType === 3; }).map(function (node) { return node.textContent; }).join(" ").replace(/\s+/g, " ").trim();
      if (name) input.setAttribute("aria-label", name);
    }
    const wrap = document.createElement("span");
    wrap.className = "password-field";
    input.before(wrap);
    wrap.append(input);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "password-peek";
    button.textContent = "Show";
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", "Show password");
    button.addEventListener("click", function () {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-pressed", show ? "true" : "false");
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
    wrap.append(button);
  }

  function scanPasswords(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('input[type="password"]').forEach(attachPeek);
  }

  scanPasswords(document);
  new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(function (node) {
        if (node.nodeType !== 1) return;
        if (node.matches && node.matches('input[type="password"]')) attachPeek(node);
        scanPasswords(node);
      });
    });
  }).observe(document.body, { childList: true, subtree: true });

  const signIn = document.querySelector('#site-nav a[href="/login.html"]');
  if (signIn) {
    fetch("/api/staff/session", { credentials: "same-origin" }).then(async function (response) {
      if (!response.ok) return;
      const session = await response.json();
      signIn.textContent = session.name || "Signed in";
      signIn.href = session.role === "admin" ? "/admin.html" : "/assessment.html";
      const out = document.createElement("button");
      out.type = "button";
      out.className = "nav-sign-out";
      out.textContent = "Sign out";
      out.addEventListener("click", async function () {
        await fetch("/api/staff/logout", { method: "POST", credentials: "same-origin" });
        location.href = "/";
      });
      signIn.after(out);
    }).catch(function () {});
  }
})();
