(function () {
  const userForm = document.getElementById("new-user");
  const userList = document.getElementById("user-list");
  const userMsg = document.getElementById("user-msg");
  const codeForm = document.getElementById("new-code");
  const codeList = document.getElementById("code-list");
  const codeMsg = document.getElementById("code-msg");
  const codeResult = document.getElementById("new-code-result");

  function line(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  async function api(path, body) {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      credentials: "same-origin",
      body: body ? JSON.stringify(body) : undefined
    });
    const payload = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(payload.error || "That request was not accepted.");
    return payload;
  }

  function renderUsers(users) {
    userList.replaceChildren();
    users.forEach(function (user) {
      const card = document.createElement("article");
      card.className = "panel";
      card.append(line("h3", user.name));
      card.append(line("p", user.username + " · " + (user.role === "admin" ? "Administrator" : "Staff") + (user.disabled ? " · Disabled" : "")));
      const password = document.createElement("label");
      password.textContent = "New password";
      const input = document.createElement("input");
      input.type = "password";
      input.autocomplete = "new-password";
      input.minLength = 10;
      password.append(input);
      const save = document.createElement("button");
      save.type = "button";
      save.className = "btn btn-sm";
      save.textContent = "Save password";
      save.addEventListener("click", async function () {
        userMsg.textContent = "";
        try {
          await api("/api/admin/password", { id: user.id, password: input.value });
          input.value = "";
          userMsg.textContent = "Password updated for " + user.username + ".";
        } catch (error) {
          userMsg.textContent = error.message;
        }
      });
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "btn btn-ghost btn-sm";
      toggle.textContent = user.disabled ? "Enable account" : "Disable account";
      toggle.addEventListener("click", async function () {
        userMsg.textContent = "";
        try {
          await api("/api/admin/disabled", { id: user.id, disabled: !user.disabled });
          await loadUsers();
        } catch (error) {
          userMsg.textContent = error.message;
        }
      });
      const actions = document.createElement("div");
      actions.className = "hero-actions";
      actions.append(save, toggle);
      card.append(password, actions);
      userList.append(card);
    });
  }

  function renderCodes(codes) {
    codeList.replaceChildren();
    if (!codes.length) {
      codeList.append(line("p", "No employment codes yet."));
      return;
    }
    codes.forEach(function (item) {
      const card = document.createElement("article");
      card.className = "panel";
      const state = item.usedAt ? "Used" : (Date.parse(item.expiresAt) <= Date.now() ? "Expired" : "Waiting");
      card.append(line("h3", item.label));
      card.append(line("p", state + " · expires " + new Date(item.expiresAt).toLocaleDateString()));
      codeList.append(card);
    });
  }

  async function loadUsers() {
    renderUsers(await api("/api/admin/users"));
  }

  async function loadCodes() {
    renderCodes(await api("/api/admin/codes"));
  }

  userForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    userMsg.textContent = "Creating…";
    const data = new FormData(userForm);
    try {
      await api("/api/admin/users", {
        name: data.get("name"),
        username: data.get("username"),
        password: data.get("password"),
        role: data.get("role")
      });
      userForm.reset();
      userMsg.textContent = "Account created. Give that person the username and password.";
      await loadUsers();
    } catch (error) {
      userMsg.textContent = error.message;
    }
  });

  codeForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    codeMsg.textContent = "Creating…";
    codeResult.hidden = true;
    const data = new FormData(codeForm);
    try {
      const created = await api("/api/admin/codes", { label: data.get("label"), days: Number(data.get("days")) });
      codeForm.reset();
      codeForm.querySelector('[name="days"]').value = "14";
      codeResult.replaceChildren(
        line("strong", "Copy this code now. It will not be shown again."),
        line("p", created.code)
      );
      codeResult.lastElementChild.className = "code-once";
      codeResult.hidden = false;
      codeMsg.textContent = "";
      await loadCodes();
    } catch (error) {
      codeMsg.textContent = error.message;
    }
  });

  loadUsers().catch(function (error) { userMsg.textContent = error.message; });
  loadCodes().catch(function (error) { codeMsg.textContent = error.message; });
})();
