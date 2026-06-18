document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Lighting the Nightfall lobby."
  });

  if (!user) {
    return;
  }

  const dashboardTitle = document.querySelector("[data-dashboard-title]");
  const dashboardCopy = document.querySelector("[data-dashboard-copy]");
  const filtersContainer = document.querySelector("[data-dashboard-filters]");
  const sortSelect = document.querySelector("[data-dashboard-sort]");
  const resultCountNode = document.querySelector("[data-dashboard-result-count]");
  const resultCopyNode = document.querySelector("[data-dashboard-result-copy]");
  const summaryTags = document.querySelector("[data-dashboard-summary-tags]");
  const featuredStrip = document.querySelector("[data-dashboard-featured-strip]");
  const gridContainer = document.querySelector("[data-dashboard-game-grid]");

  const directSoloRoutes = {
    slots: "/slots.html",
    plinko: "/plinko.html",
    "video-poker": "/video-poker.html",
    keno: "/keno.html",
    mines: "/mines.html",
    dice: "/dice.html",
    crash: "/crash.html",
    chicken: "/chicken.html"
  };

  const filters = [
    { id: "all", label: "All Games" },
    { id: "table", label: "Table Games" },
    { id: "originals", label: "Originals" },
    { id: "slots", label: "Slots" },
    { id: "live", label: "Live" },
    { id: "favorites", label: "Favorites" }
  ];

  let dashboardData = null;
  let browserEntries = [];
  let currentFilter = "all";
  let currentSort = "recommended";
  let isBusy = false;

  function actionHref(action = {}) {
    if (action.href) {
      return action.href;
    }

    if (action.roomId && action.gameType) {
      const pathByGame = {
        roulette: "/roulette.html",
        baccarat: "/baccarat.html",
        craps: "/craps.html"
      };
      const pathname = pathByGame[action.gameType] || "/blackjack.html";
      return `${pathname}?roomId=${encodeURIComponent(action.roomId)}`;
    }

    if (action.gameType && directSoloRoutes[action.gameType]) {
      return directSoloRoutes[action.gameType];
    }

    if (action.gameType) {
      return `/lobby.html?gameType=${encodeURIComponent(action.gameType)}`;
    }

    return "/lobby.html";
  }

  function roomTotalsByGame() {
    const rooms = dashboardData?.publicRooms || [];
    return rooms.reduce((accumulator, room) => {
      if (!accumulator[room.gameType]) {
        accumulator[room.gameType] = {
          rooms: 0,
          players: 0,
          spectators: 0,
          hot: false,
          featured: false,
          lowStakes: false
        };
      }

      const target = accumulator[room.gameType];
      target.rooms += 1;
      target.players += room.playerCount || 0;
      target.spectators += room.spectatorCount || 0;
      target.hot = target.hot || Boolean(room.presenceLabels?.includes("Hot Room"));
      target.featured = target.featured || dashboardData?.featuredRoom?.id === room.id;
      target.lowStakes = target.lowStakes || Boolean(room.tierName === "Low Stakes");
      return accumulator;
    }, {});
  }

  function categoryForGame(gameId) {
    if (["blackjack", "roulette", "baccarat", "craps"].includes(gameId)) {
      return "table";
    }

    if (["slots", "video-poker"].includes(gameId)) {
      return "slots";
    }

    return "originals";
  }

  function buildEntries() {
    const totals = roomTotalsByGame();
    const featuredGameId = dashboardData?.featuredRoom?.gameType || dashboardData?.featuredGame || "blackjack";
    const favoriteGameId = dashboardData?.playerSnapshot?.favoriteGame || null;
    const lastPlayedGameId = dashboardData?.playerSnapshot?.lastPlayedGame || null;

    browserEntries = Nightfall.getGameCatalog().map((game) => {
      const roomStats = totals[game.id] || {
        rooms: 0,
        players: 0,
        spectators: 0,
        hot: false,
        featured: false,
        lowStakes: false
      };
      const isSolo = Boolean(directSoloRoutes[game.id]);
      const isFavorite = game.id === favoriteGameId;
      const isRecent = game.id === lastPlayedGameId;
      const isFeatured = game.id === featuredGameId;
      const tags = [];

      if (isFeatured) {
        tags.push("Featured");
      }

      if (isFavorite) {
        tags.push("Favorite");
      }

      if (roomStats.hot) {
        tags.push("Hot");
      } else if (roomStats.rooms > 0 && roomStats.players > 0) {
        tags.push("Live");
      }

      if (!tags.length && isRecent) {
        tags.push("Recent");
      }

      if (!tags.length && isSolo) {
        tags.push("Instant");
      }

      if (tags.length < 2 && roomStats.lowStakes) {
        tags.push("Low Stakes");
      }

      const recommendedScore = [
        isFeatured ? 42 : 0,
        isFavorite ? 28 : 0,
        isRecent ? 22 : 0,
        roomStats.hot ? 14 : 0,
        roomStats.rooms * 6,
        roomStats.players * 2,
        isSolo ? 4 : 0
      ].reduce((sum, value) => sum + value, 0);

      return {
        ...game,
        category: categoryForGame(game.id),
        isSolo,
        isFavorite,
        isRecent,
        isFeatured,
        activeRooms: roomStats.rooms,
        livePlayers: roomStats.players,
        railCount: roomStats.spectators,
        tags: tags.slice(0, 2),
        recommendedScore,
        featuredLabel: isSolo ? "Instant Room" : roomStats.rooms > 0 ? "Live Floor" : "Lobby Ready"
      };
    });
  }

  function matchesFilter(entry) {
    if (currentFilter === "all") {
      return true;
    }

    if (currentFilter === "favorites") {
      return entry.isFavorite || entry.isRecent;
    }

    if (currentFilter === "live") {
      return entry.activeRooms > 0;
    }

    return entry.category === currentFilter;
  }

  function sortEntries(entries) {
    const sorted = [...entries];

    sorted.sort((left, right) => {
      switch (currentSort) {
        case "alphabetical":
          return left.name.localeCompare(right.name);
        case "popular":
          if (right.activeRooms !== left.activeRooms) {
            return right.activeRooms - left.activeRooms;
          }
          return right.recommendedScore - left.recommendedScore;
        case "players":
          if (right.livePlayers !== left.livePlayers) {
            return right.livePlayers - left.livePlayers;
          }
          return right.recommendedScore - left.recommendedScore;
        case "recent":
          if (left.isRecent !== right.isRecent) {
            return Number(right.isRecent) - Number(left.isRecent);
          }
          if (left.isFavorite !== right.isFavorite) {
            return Number(right.isFavorite) - Number(left.isFavorite);
          }
          return right.recommendedScore - left.recommendedScore;
        case "recommended":
        default:
          if (right.recommendedScore !== left.recommendedScore) {
            return right.recommendedScore - left.recommendedScore;
          }
          return left.name.localeCompare(right.name);
      }
    });

    return sorted;
  }

  function filteredEntries() {
    return sortEntries(browserEntries.filter((entry) => matchesFilter(entry)));
  }

  function browserSummary(entries) {
    const filterLabel = filters.find((filter) => filter.id === currentFilter)?.label || "All Games";
    const pieces = [];

    if (currentFilter !== "all") {
      pieces.push(filterLabel);
    }

    pieces.push(`Sorted by ${sortSelect.options[sortSelect.selectedIndex].text}`);

    return {
      count: `${entries.length} game${entries.length === 1 ? "" : "s"}`,
      copy: pieces.join(" · ")
    };
  }

  function updateSummary(entries) {
    const summary = browserSummary(entries);
    resultCountNode.textContent = summary.count;
    resultCopyNode.textContent = summary.copy;
    summaryTags.innerHTML = "";

    const activeTags = [];

    if (dashboardData?.featuredRoom?.name) {
      activeTags.push(`Featured room: ${dashboardData.featuredRoom.name}`);
    } else if (dashboardData?.featuredGame) {
      activeTags.push(`Featured game: ${Nightfall.gameLabel(dashboardData.featuredGame)}`);
    }

    if (dashboardData?.playerSnapshot?.favoriteGame) {
      activeTags.push(`Favorite: ${Nightfall.gameLabel(dashboardData.playerSnapshot.favoriteGame)}`);
    }

    activeTags.slice(0, 2).forEach((label) => {
      const tag = document.createElement("span");
      tag.className = "dashboard-summary-tag";
      tag.textContent = label;
      summaryTags.appendChild(tag);
    });
  }

  function renderFilters() {
    filtersContainer.innerHTML = "";

    filters.forEach((filter) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `dashboard-filter-chip${filter.id === currentFilter ? " is-active" : ""}`;
      button.textContent = filter.label;
      button.addEventListener("click", () => {
        currentFilter = filter.id;
        Nightfall.playUiCue("ui-click");
        renderBrowser();
      });
      filtersContainer.appendChild(button);
    });
  }

  function renderFeaturedActions() {
    const cards = [];
    const continueContext = dashboardData?.continueContext;
    const featuredRoom = dashboardData?.featuredRoom;
    const featuredGame = dashboardData?.featuredGame || "blackjack";
    const fallbackGame = dashboardData?.playerSnapshot?.lastPlayedGame
      || dashboardData?.playerSnapshot?.favoriteGame
      || featuredGame;

    if (continueContext) {
      cards.push({
        eyebrow: "Continue Playing",
        title: continueContext.title,
        copy: continueContext.meta || "Pick up exactly where you left the fake-credit floor.",
        label: continueContext.roomId ? "Return to room" : "Resume game",
        href: actionHref(continueContext),
        accent: "continue"
      });
    } else {
      cards.push({
        eyebrow: "Recommended Next",
        title: Nightfall.gameLabel(fallbackGame),
        copy: "No recent table is pinned yet, so the floor is pointing you toward the strongest next fit.",
        label: directSoloRoutes[fallbackGame] ? "Open Game" : "Open Lobby",
        href: actionHref({ gameType: fallbackGame }),
        accent: "continue"
      });
    }

    cards.push({
      eyebrow: "Featured Tonight",
      title: featuredRoom ? featuredRoom.name : Nightfall.gameLabel(featuredGame),
      copy: featuredRoom
        ? `${Nightfall.gameLabel(featuredRoom.gameType)} · ${featuredRoom.playerCount || 0} players · ${featuredRoom.tierName || "Public room"}`
        : `${Nightfall.gameLabel(featuredGame)} is highlighted on the Nightfall floor tonight.`,
      label: featuredRoom ? "Play Now" : "Open Game",
      href: featuredRoom
        ? actionHref({ roomId: featuredRoom.id, gameType: featuredRoom.gameType })
        : actionHref({ gameType: featuredGame }),
      accent: "featured"
    });

    cards.push({
      eyebrow: "Daily Reward",
      title: dashboardData?.dailyRewardAvailable
        ? `${Nightfall.formatCredits(dashboardData.dailyRewardAmount)} ready`
        : "Already claimed",
      copy: dashboardData?.dailyRewardAvailable
        ? "Claim tonight's fake-credit drop in House Rewards."
        : "Your reward cycle has been settled for today.",
      label: "Rewards Hub",
      href: "/house-rewards.html",
      accent: "reward"
    });

    featuredStrip.innerHTML = "";

    cards.forEach((card) => {
      const link = document.createElement("a");
      link.className = `panel dashboard-featured-card accent-${card.accent}`;
      link.href = card.href;
      link.innerHTML = `
        <div class="dashboard-featured-card-head">
          <span class="eyebrow">${card.eyebrow}</span>
          <span class="dashboard-featured-card-cta">${card.label}</span>
        </div>
        <strong>${card.title}</strong>
        <p>${card.copy}</p>
      `;
      featuredStrip.appendChild(link);
    });
  }

  function categoryLabel(entry) {
    if (entry.category === "table") {
      return "Table Game";
    }

    if (entry.category === "slots") {
      return entry.id === "video-poker" ? "Card Machine" : "Machine";
    }

    return "Original";
  }

  function roomLabel(entry) {
    if (entry.isSolo) {
      return "Fast play";
    }

    return `${entry.activeRooms} room${entry.activeRooms === 1 ? "" : "s"}`;
  }

  function playerLabel(entry) {
    if (entry.isSolo) {
      return entry.stakesText.replace(/^Fake stakes /i, "");
    }

    return `${entry.livePlayers} playing`;
  }

  function accessLabel(entry) {
    if (entry.isSolo) {
      return "Instant entry";
    }

    if (entry.isFeatured) {
      return "Featured";
    }

    if (entry.tags.includes("Low Stakes")) {
      return "Low stakes";
    }

    return entry.activeRooms > 0 ? "Public" : "Lobby ready";
  }

  function renderGrid(entries) {
    gridContainer.innerHTML = "";

    entries.forEach((entry) => {
      const card = document.createElement("article");
      card.className = `dashboard-game-card ${entry.previewClass}`;
      card.tabIndex = 0;
      card.setAttribute("role", "link");
      card.setAttribute("aria-label", `${entry.name} ${entry.isSolo ? "Open game" : "Play now"}`);
      card.dataset.gameId = entry.id;

      card.innerHTML = `
        <div class="dashboard-game-card-art ${entry.previewClass}">
          <div class="dashboard-game-card-art-overlay">
            <span class="eyebrow dashboard-game-card-kicker">${entry.featuredLabel}</span>
            <span class="dashboard-game-card-subtitle">${entry.subtitle}</span>
          </div>
        </div>
        <div class="dashboard-game-card-body">
          <div class="dashboard-game-card-head">
            <span class="dashboard-game-card-badge">${categoryLabel(entry)}</span>
            <div class="dashboard-game-card-copy">
              <h3 class="dashboard-game-card-title">${entry.name}</h3>
              <p class="dashboard-game-card-description">${entry.description}</p>
            </div>
          </div>
          <div class="dashboard-game-card-meta">
            <span>${roomLabel(entry)} • ${playerLabel(entry)} • ${accessLabel(entry)}</span>
          </div>
          <div class="dashboard-game-card-tags">
            ${entry.tags.map((tag) => `<span>${tag}</span>`).join("")}
          </div>
          <div class="dashboard-game-card-cta">
            <span>${entry.isSolo ? "Open Game" : "Play Now"}</span>
            <small>${entry.isSolo ? "Instant room" : "Open lobby"}</small>
          </div>
        </div>
      `;

      card.addEventListener("click", (event) => {
        if (event.target.closest("[data-card-action]")) {
          return;
        }

        openPrimary(entry.id);
      });

      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openPrimary(entry.id);
        }
      });

      gridContainer.appendChild(card);
    });

  }

  async function quickPlay(gameId) {
    if (isBusy) {
      return;
    }

    isBusy = true;
    Nightfall.setLoading(true, `Finding a ${Nightfall.gameLabel(gameId).toLowerCase()} table...`);

    try {
      const payload = await Nightfall.api("/api/rooms/play-now", {
        method: "POST",
        body: { gameType: gameId }
      });

      if (payload.redirectUrl) {
        Nightfall.playUiCue("lobby-join");
        window.location.href = payload.redirectUrl;
        return;
      }

      if (!payload.room) {
        throw new Error("Quick play did not return a room.");
      }

      Nightfall.playUiCue("lobby-join");
      window.location.href = Nightfall.roomUrl(payload.room);
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    } finally {
      Nightfall.setLoading(false);
      isBusy = false;
    }
  }

  function openPrimary(gameId) {
    const entry = browserEntries.find((item) => item.id === gameId);

    if (!entry || isBusy) {
      return;
    }

    Nightfall.playUiCue("ui-click");

    if (entry.isSolo) {
      window.location.href = directSoloRoutes[entry.id];
      return;
    }

    quickPlay(entry.id);
  }

  function renderBrowser() {
    renderFilters();
    const entries = filteredEntries();
    updateSummary(entries);
    renderGrid(entries);
  }

  if (sortSelect) {
    sortSelect.addEventListener("change", () => {
      currentSort = sortSelect.value;
      Nightfall.playUiCue("ui-click");
      renderBrowser();
    });
  }

  try {
    dashboardData = await Nightfall.api("/api/dashboard");
    Nightfall.renderCurrentUser(dashboardData.user);

    const highlightedGame = dashboardData.featuredRoom?.gameType || dashboardData.featuredGame || "blackjack";

    dashboardTitle.textContent = `${dashboardData.user.username}, browse the floor`;
    dashboardCopy.textContent = `Jump from ${Nightfall.gameLabel(highlightedGame)} into any live or solo fake-credit room, then use the tighter floor filters to zero in on the right Nightfall game.`;

    buildEntries();
    renderFeaturedActions();
    renderBrowser();
  } catch (error) {
    Nightfall.showToast(error.message, "error");
  }
});
