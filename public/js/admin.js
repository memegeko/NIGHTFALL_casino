const AdminPanel = (() => {
  const elements = {
    loginSection: document.querySelector("[data-admin-login]"),
    loginForm: document.querySelector("[data-admin-login-form]"),
    dashboard: document.querySelector("[data-admin-dashboard]"),
    logoutButton: document.querySelector("[data-admin-logout]"),
    navButtons: Array.from(document.querySelectorAll("[data-admin-section]")),
    panels: Array.from(document.querySelectorAll("[data-admin-panel]")),
    statsGrid: document.querySelector("[data-admin-stats]"),
    statsPanel: document.querySelector("[data-admin-stats-panel]"),
    searchInput: document.querySelector("[data-admin-search]"),
    searchButton: document.querySelector("[data-admin-search-btn]"),
    results: document.querySelector("[data-admin-results]"),
    detail: document.querySelector("[data-admin-detail]"),
    moderation: document.querySelector("[data-admin-moderation]"),
    ipInput: document.querySelector("[data-admin-ip]"),
    ipReason: document.querySelector("[data-admin-ip-reason]"),
    ipAddButton: document.querySelector("[data-admin-ip-ban]"),
    ipList: document.querySelector("[data-admin-ip-list]"),
    logsList: document.querySelector("[data-admin-logs]")
  };

  let selectedUser = null;

  function setActivePanel(panelId) {
    elements.navButtons.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.adminSection === panelId);
    });
    elements.panels.forEach((panel) => {
      panel.classList.toggle("is-active", panel.dataset.adminPanel === panelId);
    });
  }

  function showLogin() {
    document.body.classList.add("admin-locked");
    elements.loginSection.hidden = false;
    elements.dashboard.hidden = true;
    if (elements.logoutButton) {
      elements.logoutButton.hidden = true;
      elements.logoutButton.disabled = true;
    }
  }

  function showDashboard() {
    document.body.classList.remove("admin-locked");
    elements.loginSection.hidden = true;
    elements.dashboard.hidden = false;
    if (elements.logoutButton) {
      elements.logoutButton.hidden = false;
      elements.logoutButton.disabled = false;
    }
  }

  async function api(path, options = {}) {
    if (!window.Nightfall) {
      const response = await fetch(path, {
        method: options.method || "GET",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json"
        },
        body: options.body ? JSON.stringify(options.body) : undefined
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || response.statusText);
      }
      return response.json();
    }

    return window.Nightfall.api(path, options);
  }

  function notify(message, type = "info") {
    if (window.Nightfall && window.Nightfall.showToast) {
      window.Nightfall.showToast(message, type);
      return;
    }

    alert(message);
  }

  function renderStats(stats) {
    if (!elements.statsGrid) {
      return;
    }

    elements.statsGrid.innerHTML = "";

    const cards = [
      { label: "Total users", value: stats.totalUsers },
      { label: "Banned users", value: stats.totalBanned },
      { label: "Total credits", value: stats.totalCredits.toLocaleString() + " cr" },
      { label: "Total rooms", value: stats.totalRooms },
      { label: "Active rooms", value: stats.activeRooms },
      { label: "Players in rooms", value: stats.activePlayers }
    ];

    cards.forEach((card) => {
      const node = document.createElement("div");
      node.className = "admin-stat-card";
      node.innerHTML = `<span>${card.label}</span><strong>${card.value}</strong>`;
      elements.statsGrid.appendChild(node);
    });

    if (elements.statsPanel) {
      elements.statsPanel.innerHTML = cards.map((card) => (
        `<div class="admin-stat-card"><span>${card.label}</span><strong>${card.value}</strong></div>`
      )).join("");
    }
  }

  function renderLogs(logs) {
    if (!elements.logsList) {
      return;
    }

    elements.logsList.innerHTML = "";

    if (!logs.length) {
      elements.logsList.innerHTML = '<p class="muted-copy">No admin logs yet.</p>';
      return;
    }

    logs.forEach((log) => {
      const row = document.createElement("div");
      row.className = "admin-log-row";
      const target = log.targetUsername || log.targetIp || (log.targetUserId ? `User #${log.targetUserId}` : "System");
      const amount = log.amount ? ` · ${log.amount} cr` : "";
      row.innerHTML = `
        <strong>${log.actionType.replace(/_/g, " ")}</strong>
        <span>${target}${amount}</span>
        <small>${new Date(log.createdAt).toLocaleString()}${log.reason ? " · " + log.reason : ""}</small>
      `;
      elements.logsList.appendChild(row);
    });
  }

  function renderIpBans(bans) {
    if (!elements.ipList) {
      return;
    }

    elements.ipList.innerHTML = "";

    if (!bans.length) {
      elements.ipList.innerHTML = '<p class="muted-copy">No IP bans set.</p>';
      return;
    }

    bans.forEach((ban) => {
      const row = document.createElement("div");
      row.className = "admin-list-item";
      row.innerHTML = `
        <strong>${ban.ipAddress}</strong>
        <span>${ban.reason || "No reason"}</span>
        <small>${new Date(ban.createdAt).toLocaleString()}</small>
        <button class="button-secondary" data-admin-ip-remove="${ban.id}">Remove</button>
      `;
      elements.ipList.appendChild(row);
    });
  }

  function renderUsers(users) {
    if (!elements.results) {
      return;
    }

    elements.results.innerHTML = "";

    if (!users.length) {
      elements.results.innerHTML = '<p class="muted-copy">No users found.</p>';
      return;
    }

    users.forEach((user) => {
      const row = document.createElement("div");
      row.className = "admin-list-item";
      row.innerHTML = `
        <strong>${user.username}</strong>
        <span>ID ${user.id} · ${user.credits.toLocaleString()} cr</span>
        <span>${user.isBanned ? "Banned" : "Active"}</span>
        <button class="button-secondary" data-admin-user="${user.id}">View</button>
      `;
      elements.results.appendChild(row);
    });
  }

  function renderUserDetail(user, stats) {
    selectedUser = user;
    if (!elements.detail) {
      return;
    }

    const banState = user.isBanned ? "Banned" : "Active";

    elements.detail.innerHTML = `
      <h3>${user.username}</h3>
      <div class="admin-detail-grid">
        <div class="admin-detail-card"><span>User ID</span><strong>${user.id}</strong></div>
        <div class="admin-detail-card"><span>Status</span><strong>${banState}</strong></div>
        <div class="admin-detail-card"><span>Credits</span><strong>${user.credits.toLocaleString()} cr</strong></div>
        <div class="admin-detail-card"><span>Last IP</span><strong>${user.lastIp || "N/A"}</strong></div>
        <div class="admin-detail-card"><span>Last Login</span><strong>${user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "N/A"}</strong></div>
        <div class="admin-detail-card"><span>Joined</span><strong>${user.createdAt ? new Date(user.createdAt).toLocaleString() : "N/A"}</strong></div>
      </div>
      <div class="admin-actions-grid">
        <label>
          <span>Add credits</span>
          <input type="number" min="1" data-admin-credit-add>
        </label>
        <label>
          <span>Remove credits</span>
          <input type="number" min="1" data-admin-credit-remove>
        </label>
        <label>
          <span>Reason</span>
          <input type="text" data-admin-credit-reason placeholder="Optional note">
        </label>
        <div class="admin-actions-inline">
          <button class="button-primary" data-admin-credit-add-btn>Add</button>
          <button class="button-secondary" data-admin-credit-remove-btn>Remove</button>
        </div>
      </div>
      <div class="admin-actions-grid">
        <label>
          <span>Ban reason</span>
          <input type="text" data-admin-ban-reason placeholder="Optional ban reason">
        </label>
        <div class="admin-actions-inline">
          <button class="button-primary" data-admin-ban>${user.isBanned ? "Update Ban" : "Ban"}</button>
          <button class="button-secondary" data-admin-unban ${user.isBanned ? "" : "disabled"}>Unban</button>
        </div>
      </div>
      <div class="admin-detail-card">
        <span>Recent Bets</span>
        <strong>${stats.totalBets} total · ${stats.totalWins} wins · ${stats.netResult.toLocaleString()} cr net</strong>
      </div>
    `;
  }

  async function loadStats() {
    const payload = await api("/api/admin/stats");
    renderStats(payload.stats);
  }

  async function loadLogs() {
    const payload = await api("/api/admin/logs?limit=60");
    renderLogs(payload.logs);
  }

  async function loadIpBans() {
    const payload = await api("/api/admin/ip-bans");
    renderIpBans(payload.bans);
  }

  async function searchUsers() {
    const query = elements.searchInput.value.trim();
    if (!query) {
      notify("Enter a username, user id, or IP.", "error");
      return;
    }

    const payload = await api(`/api/admin/users/search?q=${encodeURIComponent(query)}`);
    renderUsers(payload.users);
  }

  async function loadUser(userId) {
    const payload = await api(`/api/admin/users/${userId}`);
    renderUserDetail(payload.user, payload.stats);
  }

  async function adjustCredits(mode) {
    if (!selectedUser) {
      notify("Select a user first.", "error");
      return;
    }

    const amountInput = elements.detail.querySelector(mode === "add" ? "[data-admin-credit-add]" : "[data-admin-credit-remove]");
    const reasonInput = elements.detail.querySelector("[data-admin-credit-reason]");
    const amount = Number(amountInput.value || 0);

    if (!amount || amount <= 0) {
      notify("Enter a valid amount.", "error");
      return;
    }

    const payload = await api(`/api/admin/users/${selectedUser.id}/credits`, {
      method: "POST",
      body: {
        mode,
        amount,
        reason: reasonInput.value.trim()
      }
    });

    notify(payload.message || "Credits updated.");
    await loadUser(selectedUser.id);
    await loadStats();
    await loadLogs();
  }

  async function banUser() {
    if (!selectedUser) {
      notify("Select a user first.", "error");
      return;
    }

    const reasonInput = elements.detail.querySelector("[data-admin-ban-reason]");
    const payload = await api(`/api/admin/users/${selectedUser.id}/ban`, {
      method: "POST",
      body: {
        reason: reasonInput.value.trim()
      }
    });

    notify(payload.message || "User banned.");
    await loadUser(selectedUser.id);
    await loadStats();
    await loadLogs();
  }

  async function unbanUser() {
    if (!selectedUser) {
      notify("Select a user first.", "error");
      return;
    }

    const payload = await api(`/api/admin/users/${selectedUser.id}/unban`, {
      method: "POST"
    });

    notify(payload.message || "User unbanned.");
    await loadUser(selectedUser.id);
    await loadStats();
    await loadLogs();
  }

  async function addIpBan() {
    const ip = elements.ipInput.value.trim();
    if (!ip) {
      notify("Enter a valid IP address.", "error");
      return;
    }

    const payload = await api("/api/admin/ip-bans", {
      method: "POST",
      body: {
        ip,
        reason: elements.ipReason.value.trim()
      }
    });

    notify(payload.message || "IP banned.");
    elements.ipInput.value = "";
    elements.ipReason.value = "";
    renderIpBans(payload.bans || []);
    await loadLogs();
  }

  async function removeIpBan(banId) {
    const payload = await api(`/api/admin/ip-bans/${banId}`, {
      method: "DELETE"
    });

    notify(payload.message || "IP unbanned.");
    renderIpBans(payload.bans || []);
    await loadLogs();
  }

  async function initAdmin() {
    const session = await api("/api/admin/session");
    if (!session.isAdmin) {
      showLogin();
      return;
    }

    showDashboard();
    setActivePanel("dashboard");
    await loadStats();
    await loadLogs();
    await loadIpBans();
  }

  if (elements.loginForm) {
    elements.loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const formData = new FormData(elements.loginForm);
      const password = formData.get("password");

      try {
        await api("/api/admin/login", {
          method: "POST",
          body: { password }
        });
        showDashboard();
        setActivePanel("dashboard");
        await loadStats();
        await loadLogs();
        await loadIpBans();
      } catch (error) {
        notify(error.message || "Admin login failed.", "error");
      }
    });
  }

  if (elements.logoutButton) {
    elements.logoutButton.addEventListener("click", async () => {
      try {
        await api("/api/admin/logout", { method: "POST" });
        showLogin();
      } catch (error) {
        notify(error.message || "Logout failed.", "error");
      }
    });
  }

  elements.navButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setActivePanel(button.dataset.adminSection);
    });
  });

  if (elements.searchButton) {
    elements.searchButton.addEventListener("click", searchUsers);
  }

  if (elements.searchInput) {
    elements.searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        searchUsers();
      }
    });
  }

  if (elements.results) {
    elements.results.addEventListener("click", (event) => {
      const button = event.target.closest("[data-admin-user]");
      if (!button) {
        return;
      }

      loadUser(button.dataset.adminUser);
      setActivePanel("players");
    });
  }

  if (elements.detail) {
    elements.detail.addEventListener("click", (event) => {
      if (event.target.matches("[data-admin-credit-add-btn]")) {
        adjustCredits("add");
      }

      if (event.target.matches("[data-admin-credit-remove-btn]")) {
        adjustCredits("remove");
      }

      if (event.target.matches("[data-admin-ban]")) {
        banUser();
      }

      if (event.target.matches("[data-admin-unban]")) {
        unbanUser();
      }
    });
  }

  if (elements.ipAddButton) {
    elements.ipAddButton.addEventListener("click", addIpBan);
  }

  if (elements.ipList) {
    elements.ipList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-admin-ip-remove]");
      if (!button) {
        return;
      }

      removeIpBan(button.dataset.adminIpRemove);
    });
  }

  initAdmin().catch((error) => {
    notify(error.message || "Admin panel failed to load.", "error");
  });
})();
