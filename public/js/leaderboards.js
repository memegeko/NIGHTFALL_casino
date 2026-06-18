document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Loading Nightfall leaderboards."
  });

  if (!user) {
    return;
  }

  const tabs = document.querySelector("[data-leaderboard-tabs]");
  const list = document.querySelector("[data-leaderboard-list]");
  const title = document.querySelector("[data-leaderboard-title]");
  const copy = document.querySelector("[data-leaderboard-copy]");
  const activityContainer = document.querySelector("[data-leaderboard-activity]");
  const eventTitle = document.querySelector("[data-leaderboard-event-title]");
  const eventCopy = document.querySelector("[data-leaderboard-event-copy]");
  const eventBadge = document.querySelector("[data-leaderboard-event-badge]");
  const eventGame = document.querySelector("[data-leaderboard-event-game]");

  let categories = [];
  let activeCategory = Nightfall.query("category") || "richest_players";
  let activity = [];
  let events = [];

  function formatValue(entry) {
    if (entry.valueType === "credits") {
      return Nightfall.formatCredits(entry.value);
    }

    if (entry.valueType === "days") {
      return `${entry.value}d`;
    }

    if (entry.valueType === "rank") {
      return `${entry.rank?.label || "Rank"} · ${entry.value.toLocaleString()}`;
    }

    return entry.value.toLocaleString();
  }

  function renderEventBanner() {
    const primary = events[0];

    if (!primary) {
      return;
    }

    eventTitle.textContent = primary.title;
    eventCopy.textContent = primary.description;
    eventBadge.textContent = primary.badge || "Featured";
    eventGame.textContent = `Featured Game · ${Nightfall.gameLabel(primary.featuredGame || "blackjack")}`;
  }

  function renderTabs() {
    tabs.innerHTML = "";

    categories.forEach((category) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `filter-button${category.id === activeCategory ? " is-active" : ""}`;
      button.textContent = category.title;
      button.addEventListener("click", () => {
        Nightfall.playUiCue("ui-click");
        activeCategory = category.id;
        loadCategory();
      });
      tabs.appendChild(button);
    });
  }

  function renderLeaderboard(payload) {
    const section = payload.leaderboard;
    title.textContent = section.category.title;
    copy.textContent = section.category.description;
    list.innerHTML = "";

    if (!section.entries.length) {
      list.innerHTML = '<p class="empty-state">No leaderboard entries available yet.</p>';
      return;
    }

    section.entries.forEach((entry) => {
      const row = document.createElement("article");
      row.className = `leaderboard-row${entry.isCurrentUser ? " is-current-user" : ""}`;

      const left = document.createElement("div");
      left.className = "leaderboard-row-left";

      const position = document.createElement("span");
      position.className = `leaderboard-position is-top-${Math.min(entry.position, 3)}`;
      position.textContent = `#${entry.position}`;
      left.append(position);
      left.appendChild(Nightfall.createIdentityBlock(entry, {
        className: "is-leaderboard-identity",
        showTitle: true,
        showRank: true
      }));

      const right = document.createElement("div");
      right.className = "leaderboard-row-right";
      right.innerHTML = `
        <span>${section.category.statLabel}</span>
        <strong class="leaderboard-value">${formatValue(entry)}</strong>
      `;

      row.append(left, right);
      list.appendChild(row);
    });
  }

  async function loadOverview() {
    const payload = await Nightfall.api("/api/leaderboards/overview");
    categories = payload.categories || [];
    activity = payload.activity || [];
    events = payload.events || [];
    Nightfall.renderCasinoFeed(activityContainer, activity, "No floor activity is available yet.");
    renderEventBanner();
    renderTabs();
  }

  async function loadCategory() {
    const payload = await Nightfall.api(`/api/leaderboards?category=${encodeURIComponent(activeCategory)}`);
    categories = payload.categories || categories;
    activeCategory = payload.activeCategory || activeCategory;
    events = payload.events || events;
    renderEventBanner();
    renderTabs();
    renderLeaderboard(payload);
    const url = new URL(window.location.href);
    url.searchParams.set("category", activeCategory);
    window.history.replaceState({}, "", url);
  }

  try {
    await loadOverview();
    await loadCategory();
  } catch (error) {
    Nightfall.showToast(error.message, "error");
  }
});
