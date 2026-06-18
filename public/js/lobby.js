document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Fetching live room activity."
  });

  if (!user) {
    return;
  }

  const roomList = document.querySelector("[data-public-rooms]");
  const createForm = document.querySelector("[data-create-room-form]");
  const joinForm = document.querySelector("[data-join-room-form]");
  const createSelect = document.querySelector("[data-create-game-select]");
  const createTierSelect = document.querySelector("[data-create-tier-select]");
  const quickPlayButton = document.querySelector("[data-quick-play]");
  const headerQuickPlayButton = document.querySelector("[data-header-quick-play]");
  const filterButtons = Array.from(document.querySelectorAll("[data-filter]"));
  const roomTypeButtons = Array.from(document.querySelectorAll("[data-room-type]"));
  const tierFilterRow = document.querySelector("[data-tier-filters]");
  const tierSummary = document.querySelector("[data-tier-summary]");
  const sortSelect = document.querySelector("[data-room-sort]");
  const createdRoomCode = document.querySelector("[data-created-room-code]");
  const copyRoomCode = document.getElementById("copy-room-code");
  const enterCreatedRoom = document.getElementById("enter-created-room");
  const lobbyTitle = document.querySelector("[data-lobby-title]");
  const lobbyCopy = document.querySelector("[data-lobby-copy]");
  const publicRoomHeading = document.querySelector("[data-public-room-heading]");
  const publicRoomMeta = document.querySelector("[data-public-room-meta]");
  const publicRoomCount = document.querySelector("[data-public-room-count]");
  const activeFilterSummary = document.querySelector("[data-active-filter-summary]");
  const privateTitle = document.querySelector("[data-private-title]");
  const codeTitle = document.querySelector("[data-code-title]");
  const codeCopy = document.querySelector("[data-code-copy]");
  const privateToolsCard = document.querySelector("[data-private-tools-card]");
  const joinToolsCard = document.querySelector("[data-join-tools-card]");

  const queryFilter = Nightfall.query("gameType");
  const queryTier = Nightfall.query("stakeTierId");
  const queryRoomType = Nightfall.query("roomType");
  const querySort = Nightfall.query("sort");

  const allowedFilters = new Set([
    "all",
    "blackjack",
    "roulette",
    "baccarat",
    "craps",
    "plinko",
    "slots",
    "video-poker",
    "keno",
    "mines",
    "dice",
    "crash",
    "chicken"
  ]);
  const allowedRoomTypes = new Set(["all", "public", "solo", "featured"]);
  const allowedSorts = new Set(["recommended", "most-active", "lowest-stakes", "high-limit"]);
  const directGameModes = new Set(["slots", "plinko", "video-poker", "keno", "mines", "dice", "crash", "chicken"]);
  const multiplayerGameModes = new Set(["blackjack", "roulette", "baccarat", "craps"]);

  const directRoutes = {
    slots: "/slots.html",
    plinko: "/plinko.html",
    "video-poker": "/video-poker.html",
    keno: "/keno.html",
    mines: "/mines.html",
    dice: "/dice.html",
    crash: "/crash.html",
    chicken: "/chicken.html"
  };

  const roomTypeLabels = {
    all: "All room types",
    public: "Public tables",
    solo: "Solo / instant",
    featured: "Featured floor"
  };

  let currentFilter = allowedFilters.has(queryFilter) ? queryFilter : "all";
  let currentTier = queryTier || "all";
  let currentRoomType = allowedRoomTypes.has(queryRoomType) ? queryRoomType : "all";
  let currentSort = allowedSorts.has(querySort) ? querySort : "recommended";
  let rooms = [];
  let stakeTiers = [];
  let newestPrivateRoom = null;
  let featuredRoom = null;
  let matchmakingRule = null;

  if (directGameModes.has(currentFilter)) {
    currentTier = "all";
  }

  function syncFilterUrl() {
    const url = new URL(window.location.href);

    if (currentFilter === "all") {
      url.searchParams.delete("gameType");
    } else {
      url.searchParams.set("gameType", currentFilter);
    }

    if (currentTier === "all") {
      url.searchParams.delete("stakeTierId");
    } else {
      url.searchParams.set("stakeTierId", currentTier);
    }

    if (currentRoomType === "all") {
      url.searchParams.delete("roomType");
    } else {
      url.searchParams.set("roomType", currentRoomType);
    }

    if (currentSort === "recommended") {
      url.searchParams.delete("sort");
    } else {
      url.searchParams.set("sort", currentSort);
    }

    window.history.replaceState({}, "", url);
  }

  function currentTierObject() {
    return stakeTiers.find((tier) => tier.id === currentTier) || null;
  }

  function currentGameConfig() {
    return currentFilter === "all" ? null : Nightfall.getGameConfig(currentFilter);
  }

  function gameLabel(gameType) {
    return Nightfall.gameLabel(gameType);
  }

  function renderTierFilters() {
    if (!tierFilterRow) {
      return;
    }

    tierFilterRow.innerHTML = "";

    const allButton = document.createElement("button");
    allButton.type = "button";
    allButton.className = `tier-filter-button${currentTier === "all" ? " is-active" : ""}`;
    allButton.textContent = "All tiers";
    allButton.addEventListener("click", () => {
      Nightfall.playUiCue("ui-click");
      currentTier = "all";
      renderRooms();
    });
    tierFilterRow.appendChild(allButton);

    stakeTiers.forEach((tier) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `tier-filter-button ${tier.badgeClass || ""}${currentTier === tier.id ? " is-active" : ""}`.trim();
      button.textContent = tier.name;
      button.addEventListener("click", () => {
        Nightfall.playUiCue("ui-click");
        currentTier = tier.id;
        renderRooms();
      });
      tierFilterRow.appendChild(button);
    });
  }

  function directModeRoom(gameId) {
    const game = Nightfall.getGameConfig(gameId);
    const roomNameMap = {
      slots: "Basement Reel Lounge",
      plinko: "Needle Rain Plinko",
      "video-poker": "Velvet Draw Lounge",
      keno: "Night Board Keno",
      mines: "Emberfield Mines",
      dice: "Emberline Dice",
      crash: "Nightfall Crash",
      chicken: "Midnight Crossing"
    };
    const actionMap = {
      slots: "Open Machine",
      plinko: "Open Board",
      "video-poker": "Open Video Poker",
      keno: "Open Keno",
      mines: "Open Mines",
      dice: "Open Dice",
      crash: "Open Crash",
      chicken: "Open Chicken"
    };

    return {
      id: `${gameId}-solo`,
      name: roomNameMap[gameId] || game.title || game.name,
      gameType: gameId,
      roomKind: "solo",
      subtitle: "Instant room",
      tierId: "solo-direct",
      tierName: "Direct Play",
      badgeClass: "tier-direct-play",
      tierAccent: "Solo fake-credit mode",
      roomTypeLabel: "Solo / Instant",
      accessLabel: "Instant entry",
      recommendedBalance: 0,
      isPrivate: false,
      playerCountLabel: "Solo direct-play mode",
      tableTypeLabel: "Instant entry",
      minBet: gameId === "plinko" ? 10 : 25,
      maxBet: gameId === "plinko" ? 250 : 500,
      stakesText: game.stakesText,
      dashboardSubtitle: game.subtitle,
      accentText: game.accentText,
      description: game.description,
      previewClass: game.previewClass,
      actionLabel: actionMap[gameId] || "Open Room",
      disclaimer: "Fake credits only.",
      url: directRoutes[gameId] || "/dashboard.html",
      spectatorCount: 0,
      seatedCount: 0,
      presenceLabels: ["Instant"]
    };
  }

  function buildBaseRooms() {
    const publicRooms = rooms.map((room) => ({
      ...room,
      roomKind: "public",
      isFeatured: Boolean(featuredRoom && room.id === featuredRoom.id),
      accessLabel: room.isPrivate ? "Invite only" : "Open floor",
      roomTypeLabel: room.isPrivate ? "Private" : "Public table",
      description: Nightfall.getGameConfig(room.gameType)?.description || room.dashboardSubtitle || room.accentText || "Fake credits only.",
      previewClass: room.previewClass || Nightfall.getGameConfig(room.gameType)?.previewClass
    }));

    const directRooms = currentTier === "all"
      ? Array.from(directGameModes).map((gameId) => directModeRoom(gameId))
      : [];

    return [...publicRooms, ...directRooms];
  }

  function visibleRooms() {
    return buildBaseRooms().filter((room) => {
      if (currentFilter !== "all" && room.gameType !== currentFilter) {
        return false;
      }

      if (currentTier !== "all" && room.roomKind === "public" && room.tierId !== currentTier) {
        return false;
      }

      if (currentTier !== "all" && room.roomKind === "solo") {
        return false;
      }

      if (currentRoomType === "public" && room.roomKind !== "public") {
        return false;
      }

      if (currentRoomType === "solo" && room.roomKind !== "solo") {
        return false;
      }

      if (currentRoomType === "featured" && !room.isFeatured) {
        return false;
      }

      return true;
    });
  }

  function sortRooms(items) {
    const sorted = [...items];

    sorted.sort((left, right) => {
      const leftPlayers = (left.seatedCount || 0) + (left.playerCount || 0);
      const rightPlayers = (right.seatedCount || 0) + (right.playerCount || 0);
      const leftWatchers = left.spectatorCount || 0;
      const rightWatchers = right.spectatorCount || 0;
      const leftMin = left.minBet || 0;
      const rightMin = right.minBet || 0;
      const leftMax = left.maxBet || 0;
      const rightMax = right.maxBet || 0;

      if (currentSort === "most-active") {
        if (rightPlayers !== leftPlayers) {
          return rightPlayers - leftPlayers;
        }

        if (rightWatchers !== leftWatchers) {
          return rightWatchers - leftWatchers;
        }
      } else if (currentSort === "lowest-stakes") {
        if (leftMin !== rightMin) {
          return leftMin - rightMin;
        }

        if (leftMax !== rightMax) {
          return leftMax - rightMax;
        }
      } else if (currentSort === "high-limit") {
        if (rightMax !== leftMax) {
          return rightMax - leftMax;
        }

        if (rightMin !== leftMin) {
          return rightMin - leftMin;
        }
      } else {
        const leftScore = (left.isFeatured ? 1200 : 0)
          + (left.roomKind === "public" ? 150 : 40)
          + (leftPlayers * 18)
          + (leftWatchers * 6);
        const rightScore = (right.isFeatured ? 1200 : 0)
          + (right.roomKind === "public" ? 150 : 40)
          + (rightPlayers * 18)
          + (rightWatchers * 6);

        if (rightScore !== leftScore) {
          return rightScore - leftScore;
        }
      }

      return String(left.name).localeCompare(String(right.name));
    });

    return sorted;
  }

  function descriptionForRoom(room) {
    if (room.roomKind === "solo") {
      return room.description || room.accentText || "Instant fake-credit play.";
    }

    return room.accentText
      || room.description
      || Nightfall.getGameConfig(room.gameType)?.description
      || "Live public table.";
  }

  function roomMetaLine(room) {
    if (room.roomKind === "solo") {
      return `${room.stakesText || "Fast play"} • ${room.accessLabel || "Instant entry"}`;
    }

    const seated = room.seatedCount || room.playerCount || 0;
    const watching = room.spectatorCount || 0;
    const access = room.isPrivate ? "Private" : "Public";
    return `${seated} seated • ${watching} watching • ${access}`;
  }

  function roomTags(room) {
    const tags = [];

    if (room.isFeatured) {
      tags.push("Featured");
    }

    if (room.roomKind === "solo") {
      tags.push("Instant");
    } else if (!room.isPrivate) {
      tags.push("Public");
    }

    if (room.tierName) {
      tags.push(room.tierName);
    }

    if ((room.seatedCount || room.playerCount || 0) >= 3) {
      tags.push("Hot Room");
    }

    return tags.slice(0, 3);
  }

  function createStat(label, value) {
    const stat = document.createElement("div");
    stat.className = "lobby-room-card-stat";
    const small = document.createElement("small");
    small.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = value;
    stat.append(small, strong);
    return stat;
  }

  function createActionLink(room, label, className) {
    const link = document.createElement("a");
    link.className = className;
    link.href = Nightfall.roomUrl(room);
    link.textContent = label;
    link.addEventListener("click", (event) => {
      event.stopPropagation();
    });
    return link;
  }

  function createLobbyRoomCard(room) {
    const game = Nightfall.getGameConfig(room.gameType) || {};
    const card = document.createElement("article");
    card.className = `lobby-room-card room-card-visual-surface room-card-${room.gameType || "blackjack"}`;
    card.tabIndex = 0;
    card.setAttribute("role", "link");

    const primaryHref = Nightfall.roomUrl(room);
    const primaryLabel = room.roomKind === "solo"
      ? (room.actionLabel || "Open Room")
      : (room.isFeatured ? "Open Room" : "Join Table");

    card.addEventListener("click", () => {
      Nightfall.playUiCue("ui-click");
      window.location.href = primaryHref;
    });

    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        Nightfall.playUiCue("ui-click");
        window.location.href = primaryHref;
      }
    });

    const visual = document.createElement("div");
    visual.className = `lobby-room-card-visual room-card-visual ${room.previewClass || `preview-${room.gameType}`}`;

    const visualCopy = document.createElement("div");
    visualCopy.className = "lobby-room-card-visual-copy";
    const visualKicker = document.createElement("strong");
    visualKicker.textContent = room.roomKind === "solo"
      ? "Instant Room"
      : (room.isFeatured ? "Featured Floor" : "Live Floor");
    const visualLabel = document.createElement("span");
    visualLabel.textContent = room.dashboardSubtitle || game.subtitle || room.name;
    visualCopy.append(visualKicker, visualLabel);
    visual.appendChild(visualCopy);

    const body = document.createElement("div");
    body.className = "lobby-room-card-body";

    const kickerRow = document.createElement("div");
    kickerRow.className = "lobby-room-card-kicker-row";
    const kicker = document.createElement("span");
    kicker.className = "lobby-room-card-kicker";
    kicker.textContent = room.roomKind === "solo"
      ? (gameLabel(room.gameType) === "Video Poker" ? "Card Machine" : (room.gameType === "slots" ? "Machine" : "Original"))
      : "Table Game";
    kickerRow.appendChild(kicker);

    const heading = document.createElement("div");
    heading.className = "lobby-room-card-heading";
    const title = document.createElement("h3");
    title.className = "lobby-room-card-title";
    title.textContent = room.name;
    const subtitle = document.createElement("p");
    subtitle.className = "lobby-room-card-subtitle";
    subtitle.textContent = `${gameLabel(room.gameType)} • ${room.roomTypeLabel || (room.roomKind === "solo" ? "Solo / Instant" : "Public table")}`;
    heading.append(title, subtitle);

    const description = document.createElement("p");
    description.className = "lobby-room-card-description";
    description.textContent = descriptionForRoom(room);

    const stats = document.createElement("div");
    stats.className = "lobby-room-card-stats";
    stats.append(
      createStat("Seated", room.playerCountLabel || `${room.seatedCount || room.playerCount || 0} playing`),
      createStat("Watching", String(room.spectatorCount || 0)),
      createStat("Access", room.accessLabel || (room.roomKind === "solo" ? "Instant entry" : "Open floor")),
      createStat(
        "Limits",
        room.minBet || room.maxBet
          ? `${Nightfall.formatCredits(room.minBet || 0)} • ${Nightfall.formatCredits(room.maxBet || 0)}`
          : (room.stakesText || "Fake credits only")
      )
    );

    const meta = document.createElement("p");
    meta.className = "lobby-room-card-meta-line";
    meta.textContent = roomMetaLine(room);

    const presence = document.createElement("div");
    presence.className = "lobby-room-card-presence";
    if (room.previewPlayers?.length) {
      const avatars = document.createElement("div");
      avatars.className = "room-preview-avatars";
      room.previewPlayers.slice(0, 3).forEach((player) => {
        const identity = document.createElement("span");
        identity.className = "room-presence-chip";
        identity.textContent = player.username || player.displayName || player.name || "Guest";
        avatars.appendChild(identity);
      });
      presence.appendChild(avatars);
    }

    const tagRow = document.createElement("div");
    tagRow.className = "lobby-room-card-tags";
    roomTags(room).forEach((label) => {
      const tag = document.createElement("span");
      tag.className = "lobby-room-card-tag";
      tag.textContent = label;
      tagRow.appendChild(tag);
    });

    const footer = document.createElement("div");
    footer.className = "lobby-room-card-footer";
    const footerCopy = document.createElement("div");
    footerCopy.className = "lobby-room-card-footer-copy";
    const footerStrong = document.createElement("strong");
    footerStrong.textContent = room.tierName || "Direct Play";
    const footerSpan = document.createElement("span");
    footerSpan.textContent = room.roomKind === "solo"
      ? (room.stakesText || "Fast play")
      : (room.tierAccent || game.stakesText || "Fake credits only");
    footerCopy.append(footerStrong, footerSpan);

    const actions = document.createElement("div");
    actions.className = "lobby-room-card-actions";
    if (room.roomKind === "public") {
      actions.appendChild(createActionLink(room, "Watch Table", "button-ghost"));
    }
    actions.appendChild(createActionLink(room, primaryLabel, room.roomKind === "solo" ? "button-primary" : "button-secondary"));

    footer.append(footerCopy, actions);

    body.append(kickerRow, heading, description, stats, meta);
    if (presence.childElementCount) {
      body.appendChild(presence);
    } else {
      body.appendChild(tagRow);
    }
    if (presence.childElementCount && tagRow.childElementCount) {
      body.appendChild(tagRow);
    }
    body.appendChild(footer);

    card.append(visual, body);
    return card;
  }

  function createEmptyState() {
    const empty = document.createElement("div");
    empty.className = "lobby-empty-state";

    const title = document.createElement("h3");
    title.textContent = "No rooms match this filter set.";

    const copy = document.createElement("p");
    copy.textContent = "Clear the current game, tier, or room-type filters to reopen the full Nightfall floor, or let Smart Play pick the best live fit for your fake-credit balance.";

    const actions = document.createElement("div");
    actions.className = "lobby-empty-actions";

    const resetButton = document.createElement("button");
    resetButton.type = "button";
    resetButton.className = "button-ghost";
    resetButton.textContent = "Reset Filters";
    resetButton.addEventListener("click", () => {
      Nightfall.playUiCue("ui-click");
      currentFilter = "all";
      currentTier = "all";
      currentRoomType = "all";
      currentSort = "recommended";
      renderRooms();
    });

    const smartPlay = document.createElement("button");
    smartPlay.type = "button";
    smartPlay.className = "button-primary";
    smartPlay.textContent = "Smart Play Now";
    smartPlay.addEventListener("click", handleQuickPlay);

    actions.append(resetButton, smartPlay);
    empty.append(title, copy, actions);
    return empty;
  }

  function selectedGameCopy() {
    const selectedTier = currentTierObject();
    const selectedGame = currentGameConfig();

    if (!selectedGame) {
      return {
        title: "All Tables",
        copy: "Browse the full fake-money Nightfall floor, compare tier ladders, and jump into the strongest public room or instant side-game.",
        heading: currentRoomType === "featured" ? "Featured Floor" : "Open Public Rooms"
      };
    }

    return {
      title: directGameModes.has(selectedGame.id) ? selectedGame.name : `${selectedGame.name} Tables`,
      copy: directGameModes.has(selectedGame.id)
        ? `${selectedGame.name} stays an instant fake-credit room in this build. Keep the browser on the right to compare it against the rest of the Nightfall floor.`
        : `${selectedGame.description} Filter by tier or room type to compare open tables before you sit down.`,
      heading: currentRoomType === "featured"
        ? `Featured ${selectedGame.name}`
        : `${selectedGame.name} ${selectedTier ? selectedTier.name : "Floor"}`
    };
  }

  function updateLobbyChrome(roomsToShow) {
    const copy = selectedGameCopy();
    const selectedTier = currentTierObject();
    const directMode = directGameModes.has(currentFilter);
    const countLabel = `${roomsToShow.length} ${roomsToShow.length === 1 ? "room" : "rooms"}`;

    lobbyTitle.textContent = copy.title;
    lobbyCopy.textContent = copy.copy;
    publicRoomHeading.textContent = copy.heading;
    publicRoomCount.textContent = countLabel;
    activeFilterSummary.textContent = `${currentFilter === "all" ? "All games" : gameLabel(currentFilter)} • ${selectedTier ? selectedTier.name : "All tiers"} • ${roomTypeLabels[currentRoomType]} • ${sortSelect.options[sortSelect.selectedIndex].text}`;

    publicRoomMeta.textContent = selectedTier
      ? `${selectedTier.name} runs ${Nightfall.formatCredits(selectedTier.minBet)} to ${Nightfall.formatCredits(selectedTier.maxBet)}. Private rooms stay off the list until a valid invite code is used.`
      : "Public tables update live. Solo and instant modes stay in the browser whenever the current filters allow them.";

    tierSummary.textContent = selectedTier
      ? `${selectedTier.name}: ${Nightfall.formatCredits(selectedTier.minBet)} minimum, ${Nightfall.formatCredits(selectedTier.maxBet)} maximum. ${matchmakingRule?.summary || ""}`.trim()
      : (matchmakingRule?.summary || "Smart Play chooses the highest sensible public tier, then falls back lower if needed.");

    quickPlayButton.textContent = directMode
      ? (directRoutes[currentFilter] ? `Open ${gameLabel(currentFilter)}` : "Smart Play Now")
      : "Smart Play Now";
    headerQuickPlayButton.textContent = quickPlayButton.textContent;

    filterButtons.forEach((button) => {
      button.classList.toggle("is-active", button.getAttribute("data-filter") === currentFilter);
    });

    roomTypeButtons.forEach((button) => {
      button.classList.toggle("is-active", button.getAttribute("data-room-type") === currentRoomType);
    });

    sortSelect.value = currentSort;
    renderTierFilters();

    privateToolsCard.classList.toggle("is-disabled-panel", directMode);
    joinToolsCard.classList.toggle("is-disabled-panel", directMode);

    createForm.querySelectorAll("input, select, button").forEach((field) => {
      field.disabled = directMode;
    });
    joinForm.querySelectorAll("input, button").forEach((field) => {
      field.disabled = directMode;
    });

    privateTitle.textContent = directMode ? `${gameLabel(currentFilter)} stays direct-play only` : "Host a room";
    codeTitle.textContent = directMode ? "Private codes disabled" : "Private invite access";
    codeCopy.textContent = directMode
      ? `The ${gameLabel(currentFilter)} mode in this build does not create multiplayer private rooms.`
      : "Invite codes unlock fictional private tables only. Fake credits only.";

    if (!directMode && currentFilter !== "all" && multiplayerGameModes.has(currentFilter)) {
      createSelect.value = currentFilter;
    }

    if (!directMode && currentTier !== "all") {
      createTierSelect.value = currentTier;
    }
  }

  function renderRooms() {
    const roomsToShow = sortRooms(visibleRooms());
    roomList.innerHTML = "";

    if (!roomsToShow.length) {
      roomList.appendChild(createEmptyState());
    } else {
      roomsToShow.forEach((room) => roomList.appendChild(createLobbyRoomCard(room)));
    }

    updateLobbyChrome(roomsToShow);
    syncFilterUrl();
  }

  async function fetchRooms() {
    const payload = await Nightfall.api("/api/rooms/public");
    rooms = payload.rooms || [];
    stakeTiers = payload.stakeTiers || [];
    featuredRoom = payload.featuredRoom || null;
    matchmakingRule = payload.matchmakingRule || null;

    if (currentTier !== "all" && !stakeTiers.some((tier) => tier.id === currentTier)) {
      currentTier = "all";
    }

    renderRooms();
  }

  async function handleQuickPlay() {
    const targetGame = currentFilter === "all" ? "blackjack" : currentFilter;

    if (directRoutes[targetGame]) {
      Nightfall.playUiCue("ui-click");
      window.location.href = directRoutes[targetGame];
      return;
    }

    try {
      Nightfall.setLoading(true, `Finding a ${targetGame} table...`);
      const payload = await Nightfall.api("/api/rooms/play-now", {
        method: "POST",
        body: {
          gameType: targetGame
        }
      });

      if (payload.redirectUrl) {
        Nightfall.playUiCue("lobby-join");
        window.location.href = payload.redirectUrl;
        return;
      }

      if (payload.matchmaking) {
        Nightfall.showToast(`Matched to ${payload.matchmaking.tierName}.`, "success");
      }

      Nightfall.playUiCue("lobby-join");
      window.location.href = Nightfall.roomUrl(payload.room);
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    } finally {
      Nightfall.setLoading(false);
    }
  }

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      Nightfall.playUiCue("ui-click");
      currentFilter = button.getAttribute("data-filter");

      if (directGameModes.has(currentFilter)) {
        currentTier = "all";
      }

      renderRooms();
    });
  });

  roomTypeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      Nightfall.playUiCue("ui-click");
      currentRoomType = button.getAttribute("data-room-type");
      renderRooms();
    });
  });

  sortSelect.addEventListener("change", () => {
    Nightfall.playUiCue("ui-click");
    currentSort = sortSelect.value;
    renderRooms();
  });

  quickPlayButton.addEventListener("click", handleQuickPlay);
  headerQuickPlayButton.addEventListener("click", handleQuickPlay);

  createForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(createForm);

    try {
      const payload = await Nightfall.api("/api/rooms/private", {
        method: "POST",
        body: {
          name: String(formData.get("name") || ""),
          gameType: String(formData.get("gameType") || ""),
          stakeTierId: String(formData.get("stakeTierId") || "low-stakes")
        }
      });

      newestPrivateRoom = payload.room;
      createdRoomCode.textContent = payload.room.code;
      Nightfall.playUiCue("ui-confirm");
      Nightfall.openModal("#room-code-modal");
      Nightfall.showToast(`Private ${payload.room.tierName} room created.`, "success");
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    }
  });

  joinForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(joinForm);
    const code = String(formData.get("code") || "");

    try {
      const payload = await Nightfall.api("/api/rooms/join-private", {
        method: "POST",
        body: { code }
      });

      Nightfall.playUiCue("lobby-join");
      window.location.href = Nightfall.roomUrl(payload.room);
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    }
  });

  copyRoomCode.addEventListener("click", async () => {
    if (!newestPrivateRoom) {
      return;
    }

    await Nightfall.copyText(newestPrivateRoom.code);
  });

  enterCreatedRoom.addEventListener("click", () => {
    if (!newestPrivateRoom) {
      return;
    }

    Nightfall.playUiCue("lobby-join");
    window.location.href = Nightfall.roomUrl(newestPrivateRoom);
  });

  const socket = io();
  socket.emit("lobby:watch");

  socket.on("lobby:update", (payload) => {
    rooms = payload.rooms || [];
    renderRooms();
  });

  socket.on("connect_error", () => {
    Nightfall.showToast("Realtime lobby feed is unavailable. Refresh to retry.", "error");
  });

  await fetchRooms();
});
