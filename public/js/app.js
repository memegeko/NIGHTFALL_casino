const Nightfall = (() => {
  const APP_BASE_WIDTH = 1920;
  const APP_BASE_HEIGHT = 1080;
  const APP_MARGIN_X = 48;
  const APP_MARGIN_Y = 40;
  const SESSION_INACTIVITY_MS = 10 * 60 * 1000;
  const MENU_AUDIO_PAGES = new Set([
    "/",
    "/index.html",
    "/login.html",
    "/register.html",
    "/dashboard.html",
    "/lobby.html",
    "/profile.html",
    "/house-rewards.html"
  ]);
  const TABLE_AUDIO_PAGES = new Set([
    "/blackjack.html",
    "/roulette.html",
    "/baccarat.html",
    "/craps.html",
    "/crash.html",
    "/chicken.html",
    "/plinko.html",
    "/slots.html",
    "/video-poker.html",
    "/keno.html",
    "/mines.html",
    "/dice.html"
  ]);
  const slotLabels = {
    SKULL: "Skull",
    SEVEN: "Seven",
    BELL: "Bell",
    BAR: "Bar",
    MOON: "Moon",
    CHIP: "Chip"
  };
  const multiplayerGameIds = new Set(["blackjack", "roulette", "craps", "baccarat"]);
  const avatarPresets = [
    { key: "ember", label: "Ember", monogram: "EM", accent: "ember" },
    { key: "ivory", label: "Ivory", monogram: "IV", accent: "ivory" },
    { key: "copper", label: "Copper", monogram: "CP", accent: "copper" },
    { key: "midnight", label: "Midnight", monogram: "MN", accent: "midnight" },
    { key: "jade", label: "Jade", monogram: "JD", accent: "jade" },
    { key: "crimson", label: "Crimson", monogram: "CR", accent: "crimson" },
    { key: "royal", label: "Royal", monogram: "RY", accent: "royal" },
    { key: "obsidian", label: "Obsidian", monogram: "OB", accent: "obsidian" }
  ];
  const quickChatPresets = [
    { key: "good_luck", label: "Good luck" },
    { key: "gg", label: "GG" },
    { key: "nice_hand", label: "Nice hand" },
    { key: "crazy_roll", label: "Crazy roll" },
    { key: "unreal", label: "Unreal" },
    { key: "close_one", label: "Close one" },
    { key: "risky", label: "Risky" },
    { key: "big_win", label: "Big win" },
    { key: "house_always_wins", label: "The House always wins" },
    { key: "again", label: "Again" }
  ];
  const titleLabels = {
    house_favorite: "House Favorite",
    card_shark: "Card Shark",
    wheel_watcher: "Wheel Watcher",
    tie_chaser: "Tie Chaser",
    dice_learner: "Dice Learner",
    high_roller: "High Roller"
  };
  const PRESENTATION_STORAGE_KEY = "nightfall-presentation-settings";
  const themeCatalog = [
    {
      key: "classic-nightfall",
      label: "Classic Nightfall",
      description: "Warm brass, smoked glass, and the original moody floor."
    },
    {
      key: "vip-noir",
      label: "VIP Noir",
      description: "Dark graphite panels with cool ivory highlights and a private-room mood."
    },
    {
      key: "crimson-room",
      label: "Crimson Room",
      description: "Deep burgundy glow with a dramatic high-stakes lounge feel."
    },
    {
      key: "blue-lounge",
      label: "Blue Lounge",
      description: "Steel-blue wash with cleaner contemporary table light."
    },
    {
      key: "emerald-salon",
      label: "Emerald Salon",
      description: "Green-gold salon lighting with a softer VIP floor tone."
    }
  ];

  const gameCatalog = [
    {
      id: "blackjack",
      name: "Blackjack",
      title: "Blackjack",
      subtitle: "Shadow Deck Tables",
      description: "Take a seat at the live table, lock fake-credit bets, and play against the dealer in public or private rooms.",
      accentText: "Three seats, digital felt, visible bets, and fake stakes only.",
      previewClass: "preview-blackjack",
      stakesText: "Stake tiers from Low Stakes to Million Room",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "roulette",
      name: "Roulette",
      title: "Roulette",
      subtitle: "Wheel Under Static Lights",
      description: "Crowded public wheel tables with live red-black bets, featured numbers, and realtime spin results.",
      accentText: "Outside bets stay readable while the room feed keeps every spin alive.",
      previewClass: "preview-roulette",
      stakesText: "Stake tiers from Low Stakes to Million Room",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "baccarat",
      name: "Baccarat",
      title: "Baccarat",
      subtitle: "Velvet Salon Tables",
      description: "Bet on Player, Banker, or Tie at a premium multiplayer table with house-controlled dealing and clean round pacing.",
      accentText: "Elegant felt, premium room tiers, and fake-credit-only wagering with visible round states.",
      previewClass: "preview-baccarat",
      stakesText: "Stake tiers from Low Stakes to Million Room",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "slots",
      name: "Slots",
      title: "Slots",
      subtitle: "Basement Reel Lounge",
      description: "Single-player fake-credit reels with quick spins, payout animations, and a polished machine-room vibe.",
      accentText: "Solo machine mode for the school build. No real money, no real payouts.",
      previewClass: "preview-slots",
      stakesText: "Fake stakes 25 to 500 credits",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "video-poker",
      name: "Video Poker",
      title: "Video Poker",
      subtitle: "Draw Room Machine",
      description: "Classic Jacks or Better play with five cards, hold toggles, draw replacements, and fake-credit payouts.",
      accentText: "Classic and classy. Five-card draw only. Fake credits only.",
      previewClass: "preview-video-poker",
      stakesText: "Fake stakes 25 to 500 credits",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "craps",
      name: "Craps",
      title: "Craps",
      subtitle: "Blue Felt Dice Pit",
      description: "Share a live fake-credit dice table, lock chips on the felt, and play through the point together.",
      accentText: "Pass line, field, place bets, hardways, and a glowing point puck on the rail.",
      previewClass: "preview-craps",
      stakesText: "Stake tiers from Low Stakes to Million Room",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "plinko",
      name: "Plinko",
      title: "Plinko",
      subtitle: "Peg Board Side Game",
      description: "Drop a fake-credit ball through a glowing peg board, pick the risk, and chase a multiplier in a polished solo side-game screen.",
      accentText: "Low, medium, or high risk. Controlled ball paths. Fake credits only.",
      previewClass: "preview-plinko",
      stakesText: "Fake stakes 10 to 250 credits",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "keno",
      name: "Keno",
      title: "Keno",
      subtitle: "Number Board Lounge",
      description: "Pick up to ten numbers, watch a clean twenty-number draw, and settle fake-credit side-game payouts.",
      accentText: "Simple number-board play with premium presentation and fake credits only.",
      previewClass: "preview-keno",
      stakesText: "Fake stakes 25 to 500 credits",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "mines",
      name: "Mines",
      title: "Mines",
      subtitle: "Gemfield Board",
      description: "Reveal safe tiles on a 5x5 board, dodge hidden mines, and cash out live fake-credit gains before the board turns.",
      accentText: "Solo risk ladder play with clean gem reveals, cashout pressure, and fake credits only.",
      previewClass: "preview-mines",
      stakesText: "Fake stakes 25 to 500 credits",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "dice",
      name: "Dice",
      title: "Dice",
      subtitle: "Threshold Line Room",
      description: "Pick roll over or under, tune a live target slider, and settle fast fake-credit results with visible chance and multiplier math.",
      accentText: "A cleaner solo risk ladder with threshold math, autoplay scaffolding, and fake credits only.",
      previewClass: "preview-dice",
      stakesText: "Fake stakes 25 to 500 credits",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "crash",
      name: "Crash",
      title: "Crash",
      subtitle: "Shared Curve Room",
      description: "Join a shared fake-credit climb, watch the live line rise, and cash out before the random break point lands.",
      accentText: "One curve. One crash point. One chance to leave the line before it snaps.",
      previewClass: "preview-crash",
      stakesText: "Fake stakes 25 to 500 credits",
      lobbyRoute: "/lobby.html"
    },
    {
      id: "chicken",
      name: "Chicken",
      title: "Chicken",
      subtitle: "Midnight Crossing",
      description: "Guide the runner across a row of dark premium lanes, push the multiplier higher each step, and collect before the road closes the run.",
      accentText: "Every step pays more. Every lane hits harder. Lock the payout before the floor locks you out.",
      previewClass: "preview-chicken",
      stakesText: "Fake stakes 25 to 500 credits",
      lobbyRoute: "/lobby.html"
    }
  ];
  const gamesDropdownItems = [
    {
      id: "blackjack",
      label: "Blackjack",
      subtitle: "3-seat table game",
      href: "/lobby.html?gameType=blackjack"
    },
    {
      id: "roulette",
      label: "Roulette",
      subtitle: "Wheel betting",
      href: "/lobby.html?gameType=roulette"
    },
    {
      id: "baccarat",
      label: "Baccarat",
      subtitle: "VIP lounge table",
      href: "/lobby.html?gameType=baccarat"
    },
    {
      id: "slots",
      label: "Slots",
      subtitle: "Solo machine",
      href: "/slots.html"
    },
    {
      id: "video-poker",
      label: "Video Poker",
      subtitle: "Jacks or Better",
      href: "/video-poker.html"
    },
    {
      id: "craps",
      label: "Craps",
      subtitle: "Dice table",
      href: "/lobby.html?gameType=craps"
    },
    {
      id: "plinko",
      label: "Plinko",
      subtitle: "Side game",
      href: "/plinko.html"
    },
    {
      id: "keno",
      label: "Keno",
      subtitle: "Number board",
      href: "/keno.html"
    },
    {
      id: "mines",
      label: "Mines",
      subtitle: "5x5 gem board",
      href: "/mines.html"
    },
    {
      id: "dice",
      label: "Dice",
      subtitle: "Threshold roll",
      href: "/dice.html"
    },
    {
      id: "crash",
      label: "Crash",
      subtitle: "Shared round climb",
      href: "/crash.html"
    },
    {
      id: "chicken",
      label: "Chicken",
      subtitle: "Crossing run",
      href: "/chicken.html"
    }
  ];
  const statusCopyCatalog = {
    blackjack: {
      connecting: "The shoe is being set under the house lights.",
      place_bets: "Place your bets. Drag chips onto the felt and confirm before the shoe moves.",
      bets_locked: "No more bets from your seat. The table waits for every locked hand.",
      your_turn: "Your turn. The House is watching every decision.",
      player_turn: "{player} is taking the hand under the green light.",
      dealer_turn: "Dealer turn. The House reveals what the table can bear.",
      round_settled: "The dealer settles on {score}. The felt quiets for the next hand.",
      new_round: "New round starting. Place your bets while the table resets."
    },
    roulette: {
      seat_needed: "Place your bets. Take a seat to join the live wheel.",
      place_bets: "Place your bets. The wheel is still and the felt is open.",
      bets_locked: "No more bets from your rail. Your chips are locked for the spin.",
      bets_closed: "No more bets. The ball is being sent around the rim.",
      ball_in_motion: "Ball is in motion. The House watches the wheel.",
      number_revealed: "Winning number revealed. The wheel holds its verdict.",
      result_paid: "Winning number locked. Fake-credit payouts are settling across the table.",
      new_round: "New round starting. The layout clears for fresh action."
    },
    craps: {
      seat_needed: "Place your bets. Take a rail seat and stage chips before the roll.",
      place_bets: "Place your bets. Confirm fake-credit chips before the dice leave the rail.",
      pending_bets: "Your chips are staged on the felt. Lock them before the dice are out.",
      dice_out: "Dice are out. The rail goes quiet until the felt settles.",
      point_on: "Point {point} is on. The rail is live for supporting action.",
      seven_out: "Seven out. The rail settles before the next shooter.",
      result_paid: "The dice have spoken. Fake-credit results are being paid and cleared."
    },
    plinko: {
      select_risk: "Select your risk, rows, and fake-credit stake.",
      tray_pick: "Choose one of the lit chips from the tray.",
      drop_ready: "The board is set. Drop the ball when you like the price.",
      ball_dropped: "Ball dropped. Pegs are waking up down the board.",
      multiplier_locked: "Multiplier locked at {label}. The House marks the landing.",
      drop_rejected: "The drop was rejected. Adjust the fake-credit setup and try again.",
      drop_settled: "Drop settled. The board is ready for another fall."
    },
    baccarat: {
      place_bets: "Place your bets. Player, Banker, or Tie may take the salon.",
      bets_closed: "No more bets. Cards are coming onto the felt.",
      cards_on_felt: "Cards are on the felt. The salon waits on the count.",
      player_draws: "Player draws. The salon leans toward the Player side.",
      banker_draws: "Banker draws. The House watches the final card land.",
      tie_on_table: "Tie on the table. The felt settles in perfect balance.",
      salon_resets: "The salon resets for the next round of wagers."
    },
    slots: {
      spin_start: "The reels are in motion. The machine hums under dim light.",
      spin_settled: "The reels settle. The payout window tells the story.",
      spin_rejected: "The machine rejects the pull. Adjust the fake-credit setup and try again."
    },
    "video-poker": {
      deal_ready: "Place your fake-credit bet and deal five cards into the machine window.",
      hold_cards: "Choose which cards to hold before the draw.",
      draw_complete: "The draw is complete. The paytable has spoken.",
      hand_locked: "The hand is live on the felted machine face."
    },
    keno: {
      select_numbers: "Select your numbers, choose a fake-credit bet, and start the draw.",
      draw_in_motion: "Numbers are rolling across the board under house lights.",
      draw_complete: "The draw is complete. Match count and payout are now locked."
    },
    mines: {
      round_ready: "Set the wager, choose the mine count, and open the 5x5 board.",
      round_live: "Round live. Pick a tile and decide when the cashout is worth it.",
      safe_pick: "Safe pick. The multiplier rises and the board tightens.",
      cashout_ready: "Cashout is live. One more tile could pay more or end the round.",
      mine_hit: "Mine hit. The board is burned for this round.",
      cashout_locked: "Cashout locked. The board settles in your favor."
    },
    dice: {
      round_ready: "Choose a line, pick over or under, and roll when the odds fit your mood.",
      round_live: "The threshold is live. Tune the line before the next throw.",
      bets_locked: "The roll is in motion. The line is locked until the result lands.",
      round_settled: "Result settled. The threshold clears for the next fake-credit throw."
    }
  };
  let appViewport = null;
  let appScaleStage = null;
  let appScaleFrame = null;
  let appScaleObserver = null;
  let sessionUser = null;
  let sessionExpiryHandled = false;
  let inactivityTimer = null;
  let inactivityBound = false;
  let unloadCleanupSent = false;
  let announcerLayer = null;
  let announcerHideTimer = null;
  let announcerLastMessage = "";
  let announcerLastAt = 0;
  let statusObserver = null;

  function themeByKey(themeKey) {
    return themeCatalog.find((theme) => theme.key === themeKey) || themeCatalog[0];
  }

  function loadStoredPresentation() {
    try {
      const raw = window.localStorage.getItem(PRESENTATION_STORAGE_KEY);

      if (!raw) {
        return {
          themeKey: themeCatalog[0].key,
          announcerEnabled: true,
          ambientEnabled: true,
          bigWinIntensity: "premium"
        };
      }

      const parsed = JSON.parse(raw);
      return {
        themeKey: themeByKey(parsed.themeKey).key,
        announcerEnabled: parsed.announcerEnabled !== false,
        ambientEnabled: parsed.ambientEnabled !== false,
        bigWinIntensity: ["subtle", "premium", "dramatic"].includes(parsed.bigWinIntensity)
          ? parsed.bigWinIntensity
          : "premium"
      };
    } catch (error) {
      return {
        themeKey: themeCatalog[0].key,
        announcerEnabled: true,
        ambientEnabled: true,
        bigWinIntensity: "premium"
      };
    }
  }

  function saveStoredPresentation(settings) {
    try {
      window.localStorage.setItem(PRESENTATION_STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
      // Ignore storage failures so the app keeps running.
    }
  }

  function activePresentationSettings(user = sessionUser) {
    const stored = loadStoredPresentation();

    return {
      themeKey: themeByKey(user?.themeKey || stored.themeKey).key,
      announcerEnabled: user?.announcerEnabled ?? stored.announcerEnabled,
      ambientEnabled: user?.ambientEnabled ?? stored.ambientEnabled,
      bigWinIntensity: ["subtle", "premium", "dramatic"].includes(user?.bigWinIntensity)
        ? user.bigWinIntensity
        : stored.bigWinIntensity
    };
  }

  function applyPresentationSettings(user = sessionUser) {
    const settings = activePresentationSettings(user);
    const root = document.documentElement;
    const pageBody = document.body;

    root.setAttribute("data-nightfall-theme", settings.themeKey);
    root.setAttribute("data-nightfall-win-intensity", settings.bigWinIntensity);

    if (pageBody) {
      pageBody.setAttribute("data-nightfall-ambient", settings.ambientEnabled ? "on" : "off");
    }

    saveStoredPresentation(settings);
    return settings;
  }

  function ensureAnnouncerLayer() {
    const announcerHost = document.querySelector("[data-announcer-host]");

    if (announcerLayer) {
      if (announcerHost && announcerLayer.parentElement !== announcerHost) {
        announcerHost.appendChild(announcerLayer);
      } else if (!announcerHost && announcerLayer.parentElement !== document.body) {
        document.body.appendChild(announcerLayer);
      }
      return announcerLayer;
    }

    announcerLayer = document.createElement("div");
    announcerLayer.className = "nightfall-announcer";
    announcerLayer.innerHTML = `
      <div class="nightfall-announcer-shell">
        <span class="nightfall-announcer-label">Nightfall Announcer</span>
        <strong class="nightfall-announcer-title">The House is watching</strong>
        <p class="nightfall-announcer-copy">The floor is live.</p>
      </div>
    `;
    (announcerHost || document.body).append(announcerLayer);
    return announcerLayer;
  }

  function announcerStinger(message) {
    const copy = String(message || "").toLowerCase();

    if (copy.includes("big win") || copy.includes("blackjack") || copy.includes("wins") || copy.includes("multiplier locked")) {
      return "hand-win";
    }

    if (copy.includes("bust") || copy.includes("seven out") || copy.includes("lose")) {
      return "hand-lose";
    }

    if (copy.includes("place your bets") || copy.includes("no more bets") || copy.includes("new round")) {
      return "turn-indicator";
    }

    return "ui-confirm";
  }

  function announce(message, options = {}) {
    const copy = String(message || "").trim();

    if (!copy) {
      return;
    }

    const settings = activePresentationSettings();

    if (!settings.announcerEnabled) {
      return;
    }

    const now = Date.now();
    const minIntervalMs = Number(options.minIntervalMs) || 1200;

    if (copy === announcerLastMessage && now - announcerLastAt < minIntervalMs) {
      return;
    }

    announcerLastMessage = copy;
    announcerLastAt = now;

    const layer = ensureAnnouncerLayer();
    const titleNode = layer.querySelector(".nightfall-announcer-title");
    const copyNode = layer.querySelector(".nightfall-announcer-copy");
    const labelNode = layer.querySelector(".nightfall-announcer-label");
    const tone = options.tone || currentPageKey();

    layer.setAttribute("data-tone", tone);

    if (labelNode) {
      labelNode.textContent = options.label || "Nightfall Announcer";
    }

    if (titleNode) {
      titleNode.textContent = options.title || "The House speaks";
    }

    if (copyNode) {
      copyNode.textContent = copy;
    }

    layer.classList.add("is-visible");
    layer.classList.remove("is-exiting");

    if (options.stinger !== false) {
      playUiCue(options.stinger || announcerStinger(copy));
    }

    if (announcerHideTimer) {
      window.clearTimeout(announcerHideTimer);
    }

    announcerHideTimer = window.setTimeout(() => {
      layer.classList.add("is-exiting");
      layer.classList.remove("is-visible");
    }, Number(options.durationMs) || 2600);
  }

  function announceStatus(gameKey, copyKey, replacements = {}, options = {}) {
    const copy = statusCopy(gameKey, copyKey, replacements);
    announce(copy, {
      label: options.label || `${gameLabel(gameKey)} Announcer`,
      title: options.title || "Table call",
      tone: gameKey,
      minIntervalMs: options.minIntervalMs || 1400,
      stinger: options.stinger
    });
    return copy;
  }

  function observeStatusNodes() {
    if (statusObserver) {
      statusObserver.disconnect();
    }

    const nodes = Array.from(document.querySelectorAll([
      "[data-table-status]",
      "[data-plinko-status]",
      "[data-slots-status]",
      "[data-video-poker-status]",
      "[data-keno-status]",
      "[data-mines-status]",
      "[data-dice-status]"
    ].join(", ")));

    if (!nodes.length) {
      return;
    }

    nodes.forEach((node) => {
      node.dataset.nightfallStatusLast = node.textContent.trim();
    });

    statusObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        const node = mutation.target;

        if (!(node instanceof HTMLElement)) {
          return;
        }

        const nextCopy = node.textContent.trim();
        const previousCopy = node.dataset.nightfallStatusLast || "";

        if (!nextCopy || nextCopy === previousCopy) {
          return;
        }

        node.dataset.nightfallStatusLast = nextCopy;
        announce(nextCopy, {
          tone: currentPageKey(),
          title: currentPageKey() === "dashboard" ? "House notice" : "Table call",
          label: currentPageKey() === "dashboard" ? "Nightfall Floor" : "Nightfall Announcer",
          minIntervalMs: 1500
        });
      });
    });

    nodes.forEach((node) => {
      statusObserver.observe(node, {
        childList: true,
        characterData: true,
        subtree: true
      });
    });
  }

  function isAuthPage() {
    const pathname = window.location.pathname.toLowerCase();
    return pathname === "/" || pathname === "/index.html" || pathname === "/login.html" || pathname === "/register.html";
  }

  function shouldEnableSessionWatch() {
    if (!document.body?.classList.contains("nightfall-body")) {
      return false;
    }

    if (document.body.classList.contains("admin-page")) {
      return false;
    }

    return !isAuthPage();
  }

  function injectFixedFrameStylesheet() {
    if (document.querySelector("link[data-nightfall-fixed-frame='true']")) {
      return;
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/css/app-scale.css";
    link.setAttribute("data-nightfall-fixed-frame", "true");
    document.head.append(link);
  }

  function shouldUseScaledFrame() {
    if (!document.body || !document.body.classList.contains("nightfall-body")) {
      return false;
    }

    return !document.body.classList.contains("admin-page");
  }

  function shouldKeepOutsideScaledFrame(node) {
    if (!(node instanceof HTMLElement)) {
      return false;
    }

    return node.classList.contains("visual-noise") ||
      node.classList.contains("visual-vignette") ||
      node.classList.contains("app-viewport") ||
      node.classList.contains("nightfall-announcer") ||
      node.classList.contains("nightfall-celebration-layer");
  }

  function moveNodeIntoScaledFrame(node) {
    if (!appScaleFrame || !node) {
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }

    if (!(node instanceof HTMLElement) || shouldKeepOutsideScaledFrame(node)) {
      return;
    }

    if (node.parentNode === appScaleFrame) {
      return;
    }

    appScaleFrame.append(node);
  }

  function syncScaledFrameChildren() {
    if (!appScaleFrame || !document.body) {
      return;
    }

    Array.from(document.body.children).forEach((child) => {
      moveNodeIntoScaledFrame(child);
    });
  }

  function updateViewportScale() {
    if (!appScaleStage || !appScaleFrame) {
      return;
    }

    const availableWidth = Math.max(window.innerWidth - (APP_MARGIN_X * 2), 320);
    const availableHeight = Math.max(window.innerHeight - (APP_MARGIN_Y * 2), 240);
    const scale = Math.min(
      availableWidth / APP_BASE_WIDTH,
      availableHeight / APP_BASE_HEIGHT,
      1
    );
    const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;

    document.documentElement.style.setProperty("--app-scale", safeScale.toFixed(5));
    appScaleStage.style.width = `${Math.round(APP_BASE_WIDTH * safeScale)}px`;
    appScaleStage.style.height = `${Math.round(APP_BASE_HEIGHT * safeScale)}px`;
    appScaleFrame.style.transform = `scale(${safeScale})`;
  }

  function initScaledFrame() {
    if (document.documentElement.dataset.nightfallScaledFrameReady === "true") {
      return;
    }

    if (!shouldUseScaledFrame()) {
      return;
    }

    injectFixedFrameStylesheet();

    appViewport = document.createElement("div");
    appViewport.className = "app-viewport";
    appScaleStage = document.createElement("div");
    appScaleStage.className = "app-scale-stage";
    appScaleFrame = document.createElement("div");
    appScaleFrame.className = "app-scale-frame";
    appScaleFrame.setAttribute("data-app-scale-frame", "true");

    appScaleStage.append(appScaleFrame);
    appViewport.append(appScaleStage);

    Array.from(document.body.childNodes).forEach((node) => {
      if (node === appViewport) {
        return;
      }

      if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) {
        return;
      }

      if (node.nodeType === Node.ELEMENT_NODE && shouldKeepOutsideScaledFrame(node)) {
        return;
      }

      appScaleFrame.append(node);
    });

    document.body.append(appViewport);
    document.body.classList.add("app-scale-active");

    appScaleObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) {
            return;
          }

          if (node.parentNode !== document.body) {
            return;
          }

          moveNodeIntoScaledFrame(node);
        });
      });
    });

    appScaleObserver.observe(document.body, {
      childList: true
    });

    updateViewportScale();
    window.addEventListener("resize", updateViewportScale);
    window.addEventListener("orientationchange", updateViewportScale);
    document.documentElement.dataset.nightfallScaledFrameReady = "true";
  }

  function injectTopbarStylesheet() {
    if (document.querySelector("link[data-nightfall-topbar-style='true']")) {
      return;
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/css/topbar-nav.css";
    link.setAttribute("data-nightfall-topbar-style", "true");
    document.head.append(link);
  }

  function currentPageKey() {
    const pathname = window.location.pathname.toLowerCase();

    if (pathname === "/dashboard.html") {
      return "dashboard";
    }

    if (pathname === "/lobby.html") {
      return "lobbies";
    }

    if (pathname === "/profile.html") {
      return "profile";
    }

    if (pathname === "/leaderboards.html") {
      return "leaderboards";
    }

    if (pathname === "/house-rewards.html") {
      return "houseRewards";
    }

    if (pathname === "/blackjack.html") {
      return "blackjack";
    }

    if (pathname === "/roulette.html") {
      return "roulette";
    }

    if (pathname === "/baccarat.html") {
      return "baccarat";
    }

    if (pathname === "/slots.html") {
      return "slots";
    }

    if (pathname === "/video-poker.html") {
      return "video-poker";
    }

    if (pathname === "/craps.html") {
      return "craps";
    }

    if (pathname === "/plinko.html") {
      return "plinko";
    }

    if (pathname === "/keno.html") {
      return "keno";
    }

    if (pathname === "/mines.html") {
      return "mines";
    }

    if (pathname === "/dice.html") {
      return "dice";
    }

    if (pathname === "/crash.html") {
      return "crash";
    }

    if (pathname === "/chicken.html") {
      return "chicken";
    }

    if (pathname.startsWith("/help/")) {
      return "help";
    }

    return "other";
  }

  function createTopnavLink({ label, href, active = false }) {
    const link = document.createElement("a");
    link.className = `topnav-link${active ? " is-active" : ""}`;
    link.href = href;
    link.textContent = label;
    return link;
  }

  function createTopnavDropdown({ type, label, items, active = false }) {
    const wrapper = document.createElement("div");
    wrapper.className = "topnav-dropdown";
    wrapper.setAttribute("data-topnav-dropdown", type);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = `topnav-dropdown-toggle${active ? " is-active" : ""}`;
    toggle.setAttribute("data-topnav-toggle", type);
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = label;

    const menu = document.createElement("div");
    menu.className = `topnav-menu topnav-menu-${type}`;
    menu.setAttribute("data-topnav-menu", type);

    items.forEach((item) => {
      const control = item.href
        ? document.createElement("a")
        : document.createElement("button");
      control.className = "topnav-menu-item";

      if (item.href) {
        control.href = item.href;
      } else {
        control.type = "button";
      }

      const title = document.createElement("span");
      title.className = "topnav-menu-title";
      title.textContent = item.label;
      control.append(title);

      if (item.subtitle) {
        const subtitle = document.createElement("small");
        subtitle.className = "topnav-menu-subtitle";
        subtitle.textContent = item.subtitle;
        control.append(subtitle);
      }

      menu.append(control);
    });

    wrapper.append(toggle, menu);
    return wrapper;
  }

  function setDropdownOpenState(dropdown, open) {
    const toggle = dropdown.querySelector("[data-topnav-toggle]");

    dropdown.classList.toggle("is-open", open);

    if (toggle) {
      toggle.setAttribute("aria-expanded", String(open));
    }
  }

  function closeTopnavDropdowns() {
    document.querySelectorAll("[data-topnav-dropdown]").forEach((dropdown) => {
      setDropdownOpenState(dropdown, false);
    });
  }

  function ensureLogoutButton(header) {
    const actionBar = header.querySelector(".topbar-status, .blackjack-top-actions, .craps-top-actions, .baccarat-top-actions");

    if (!actionBar || actionBar.querySelector("[data-logout-button]")) {
      return;
    }

    const button = document.createElement("button");
    const compact = actionBar.classList.contains("blackjack-top-actions") ||
      actionBar.classList.contains("craps-top-actions");

    button.type = "button";
    button.className = compact
      ? "button-ghost compact-button topnav-logout-button"
      : "button-ghost topnav-logout-button";
    button.setAttribute("data-logout-button", "true");
    button.textContent = "Logout";
    actionBar.append(button);
  }

  function ensureMainNav(header) {
    let nav = header.querySelector(".main-nav");

    if (!nav) {
      nav = document.createElement("nav");
      nav.className = "main-nav";
      const actionBar = header.querySelector(".topbar-status, .blackjack-top-actions, .craps-top-actions, .baccarat-top-actions");

      if (actionBar) {
        header.insertBefore(nav, actionBar);
      } else {
        header.append(nav);
      }
    }

    return nav;
  }

  function buildGlobalTopNav(nav) {
    if (!nav) {
      return;
    }

    const activePage = currentPageKey();
    nav.classList.add("main-nav-global");
    nav.innerHTML = "";

    nav.append(
      createTopnavLink({
        label: "Dashboard",
        href: "/dashboard.html",
        active: activePage === "dashboard"
      }),
      createTopnavLink({
        label: "Lobbies",
        href: "/lobby.html",
        active: activePage === "lobbies"
      }),
      createTopnavDropdown({
        type: "games",
        label: "Games",
        items: gamesDropdownItems,
        active: ["blackjack", "roulette", "baccarat", "slots", "video-poker", "craps", "plinko", "keno", "mines", "dice", "crash", "chicken"].includes(activePage)
      }),
      createTopnavDropdown({
        type: "help",
        label: "Help",
        items: [
          { label: "Help Home", subtitle: "Guide index", href: "/help/index.html" },
          { label: "Blackjack Guide", subtitle: "Cards and table flow", href: "/help/blackjack.html" },
          { label: "Roulette Guide", subtitle: "Wheel and bet zones", href: "/help/roulette.html" },
          { label: "Baccarat Guide", subtitle: "Player, Banker, and Tie", href: "/help/baccarat.html" },
          { label: "Lucky Wheel Guide", subtitle: "Daily spin rewards", href: "/help/lucky-wheel.html" },
          { label: "Slots Guide", subtitle: "Reels and payouts", href: "/help/slots.html" },
          { label: "Video Poker Guide", subtitle: "Hold, draw, paytable", href: "/help/video-poker.html" },
          { label: "Craps Guide", subtitle: "Dice, point, and bets", href: "/help/craps.html" },
          { label: "Plinko Guide", subtitle: "Rows, risk, multipliers", href: "/help/plinko.html" },
          { label: "Keno Guide", subtitle: "Pick numbers and draw", href: "/help/keno.html" },
          { label: "Mines Guide", subtitle: "Board, mines, and cashout", href: "/help/mines.html" },
          { label: "Dice Guide", subtitle: "Threshold, chance, multiplier", href: "/help/dice.html" },
          { label: "Crash Guide", subtitle: "Shared line and cashout timing", href: "/help/crash.html" },
          { label: "Chicken Guide", subtitle: "Crossing lanes and collect timing", href: "/help/chicken.html" },
          { label: "Room Tiers & Matchmaking Guide", subtitle: "Matchmaking and stake tiers", href: "/help/room-tiers.html" },
          { label: "School Project Notice", subtitle: "Fake credits only", href: "/help/fake-credits.html" }
        ],
        active: activePage === "help"
      }),
      createTopnavLink({
        label: "Leaderboards",
        href: "/leaderboards.html",
        active: activePage === "leaderboards"
      }),
      createTopnavLink({
        label: "House Rewards",
        href: "/house-rewards.html",
        active: activePage === "houseRewards"
      }),
      createTopnavLink({
        label: "Profile",
        href: "/profile.html",
        active: activePage === "profile"
      })
    );
  }

  function initGlobalTopNavigation() {
    if (document.documentElement.dataset.nightfallTopbarReady === "true") {
      return;
    }

    const headers = Array.from(document.querySelectorAll(
      ".topbar, .roulette-topbar, .plinko-topbar, .blackjack-topbar, .craps-topbar, .baccarat-topbar"
    )).filter((header) => header.querySelector(".brand"));
    const hasUserDisplay = document.querySelector("[data-current-user]");

    if (!headers.length || !hasUserDisplay) {
      return;
    }

    injectTopbarStylesheet();
    headers.forEach((header) => {
      header.classList.add("has-global-nav");
      const nav = ensureMainNav(header);
      buildGlobalTopNav(nav);
      ensureLogoutButton(header);

      if (header.classList.contains("blackjack-topbar") ||
          header.classList.contains("craps-topbar") ||
          header.classList.contains("baccarat-topbar")) {
        header.classList.add("has-global-nav");
      }
    });

    closeTopnavDropdowns();

    document.addEventListener("click", (event) => {
      const dropdownToggle = event.target.closest("[data-topnav-toggle]");

      if (dropdownToggle) {
        event.preventDefault();
        const type = dropdownToggle.getAttribute("data-topnav-toggle");
        const dropdown = document.querySelector(`[data-topnav-dropdown="${type}"]`);

        if (dropdown) {
          const willOpen = !dropdown.classList.contains("is-open");
          closeTopnavDropdowns();
          setDropdownOpenState(dropdown, willOpen);
          playUiCue(willOpen ? "menu-open" : "menu-close");
        }
        return;
      }

      closeTopnavDropdowns();
    });

    document.addEventListener("pointerdown", (event) => {
      const clickedDropdown = event.target.closest(".topnav-dropdown");
      const hadOpenDropdown = Boolean(document.querySelector(".topnav-dropdown.is-open"));

      if (!clickedDropdown) {
        closeTopnavDropdowns();
        if (hadOpenDropdown) {
          playUiCue("menu-close");
        }
      }
    }, true);

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") {
        return;
      }

      const openDropdown = document.querySelector(".topnav-dropdown.is-open");

      if (openDropdown) {
        closeTopnavDropdowns();
        playUiCue("menu-close");
        return;
      }

      closeTopnavDropdowns();
    });

    document.documentElement.dataset.nightfallTopbarReady = "true";
  }

  function formatCredits(value) {
    const amount = Number(value) || 0;
    return `${amount.toLocaleString()} cr`;
  }

  function gameLabel(gameType) {
    if (gameType === "craps") {
      return "Craps";
    }

    if (gameType === "plinko") {
      return "Plinko";
    }

    if (gameType === "mines") {
      return "Mines";
    }

    if (gameType === "dice") {
      return "Dice";
    }

    if (gameType === "crash") {
      return "Crash";
    }

    if (gameType === "chicken") {
      return "Chicken";
    }

    if (gameType === "roulette") {
      return "Roulette";
    }

    if (gameType === "baccarat") {
      return "Baccarat";
    }

    if (gameType === "blackjack") {
      return "Blackjack";
    }

    return getGameConfig(gameType)?.name || "Slots";
  }

  function getGameCatalog() {
    return gameCatalog.map((game) => ({ ...game }));
  }

  function getGameConfig(gameId) {
    return gameCatalog.find((game) => game.id === gameId) || gameCatalog[0];
  }

  function statusCopy(gameKey, copyKey, replacements = {}) {
    const gameCopy = statusCopyCatalog[gameKey] || {};
    const template = gameCopy[copyKey] || "";

    return Object.entries(replacements).reduce((text, [key, value]) => {
      return text.replace(new RegExp(`\\{${key}\\}`, "g"), String(value));
    }, template);
  }

  function markSessionActivity() {
    if (!sessionUser || !shouldEnableSessionWatch()) {
      return;
    }

    window.clearTimeout(inactivityTimer);
    inactivityTimer = window.setTimeout(() => {
      handleSessionExpiry("expired", "Your Nightfall session expired after 10 minutes of inactivity.");
    }, SESSION_INACTIVITY_MS);
  }

  function bindSessionActivityWatch() {
    if (inactivityBound || !shouldEnableSessionWatch()) {
      return;
    }

    inactivityBound = true;
    const activityEvents = ["pointerdown", "keydown", "scroll", "focus", "touchstart"];

    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, markSessionActivity, {
        passive: true
      });
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        markSessionActivity();
      }
    });
  }

  function clearSessionActivityWatch() {
    window.clearTimeout(inactivityTimer);
    inactivityTimer = null;
  }

  function persistSessionNotice(reason, message) {
    try {
      window.sessionStorage.setItem("nightfall.sessionNotice", JSON.stringify({
        reason,
        message,
        createdAt: Date.now()
      }));
    } catch (_error) {
      // Ignore session storage failures.
    }
  }

  function consumeSessionNotice() {
    try {
      const raw = window.sessionStorage.getItem("nightfall.sessionNotice");

      if (!raw) {
        return null;
      }

      window.sessionStorage.removeItem("nightfall.sessionNotice");
      const payload = JSON.parse(raw);

      if (!payload || typeof payload.message !== "string") {
        return null;
      }

      return payload;
    } catch (_error) {
      return null;
    }
  }

  async function sendPresenceCloseBeacon() {
    if (!sessionUser || unloadCleanupSent) {
      return;
    }

    unloadCleanupSent = true;

    try {
      if (navigator.sendBeacon) {
        const data = new URLSearchParams({
          source: "pagehide"
        });
        navigator.sendBeacon("/api/auth/presence-close", data);
        return;
      }
    } catch (_error) {
      // Fall through to keepalive fetch.
    }

    try {
      await fetch("/api/auth/presence-close", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          source: "pagehide"
        })
      });
    } catch (_error) {
      // Ignore unload cleanup failures.
    }
  }

  async function handleSessionExpiry(reason = "expired", message = "Your Nightfall session expired.") {
    if (sessionExpiryHandled) {
      return;
    }

    sessionExpiryHandled = true;
    sessionUser = null;
    clearSessionActivityWatch();
    persistSessionNotice(reason, message);

    try {
      await fetch("/api/auth/presence-close", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          source: reason
        })
      });
    } catch (_error) {
      // Ignore cleanup failures while redirecting to login.
    }

    if (!isAuthPage()) {
      const query = new URLSearchParams({
        reason
      });
      window.location.href = `/?${query.toString()}`;
    }
  }

  async function api(path, options = {}) {
    const fetchOptions = {
      method: options.method || "GET",
      credentials: "same-origin",
      headers: {
        ...(options.headers || {})
      }
    };

    if (options.body !== undefined) {
      fetchOptions.headers["Content-Type"] = "application/json";
      fetchOptions.body = JSON.stringify(options.body);
    }

    const response = await fetch(path, fetchOptions);
    let payload = {};

    try {
      payload = await response.json();
    } catch (error) {
      payload = {};
    }

    if (!response.ok) {
      const failure = new Error(payload.error || response.statusText || "Request failed.");
      failure.status = response.status;
      failure.payload = payload;

      if (!options.skipAuthRedirect &&
          response.status === 401 &&
          payload?.error === "Session expired.") {
        handleSessionExpiry("expired", payload.error);
      }

      throw failure;
    }

    if (sessionUser && shouldEnableSessionWatch()) {
      markSessionActivity();
    }

    return payload;
  }

  function setLoading(visible, copy = "") {
    const overlay = document.getElementById("loading-screen");

    if (!overlay) {
      return;
    }

    const copyTarget = overlay.querySelector("[data-loading-copy]");

    if (copy && copyTarget) {
      copyTarget.textContent = copy;
    }

    overlay.classList.toggle("is-hidden", !visible);
  }

  function showToast(message, type = "info") {
    const root = document.getElementById("toast-root");

    if (!root) {
      return;
    }

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    root.appendChild(toast);

    if (type === "error") {
      playUiCue("ui-error");
    }

    window.setTimeout(() => {
      toast.classList.add("toast-fade");
      window.setTimeout(() => toast.remove(), 260);
    }, 2600);
  }

  async function fetchSessionUser() {
    try {
      const payload = await api("/api/auth/me", {
        skipAuthRedirect: isAuthPage()
      });
      return payload.user;
    } catch (error) {
      return null;
    }
  }

  function avatarPreset(avatarKey) {
    return avatarPresets.find((avatar) => avatar.key === avatarKey) || avatarPresets[0];
  }

  function titleLabel(titleKey) {
    return titleLabels[titleKey] || "House Favorite";
  }

  function rankLabel(rankKey) {
    return String(rankKey || "bronze")
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  function createAvatarNode(user, options = {}) {
    const preset = avatarPreset(user?.avatarKey);
    const node = document.createElement("span");
    const sizeClass = options.sizeClass || "is-compact";
    node.className = `player-avatar avatar-${preset.accent} ${sizeClass}`.trim();
    const customAvatarUrl = typeof user?.avatarUrl === "string" ? user.avatarUrl.trim() : "";

    if (customAvatarUrl) {
      node.classList.add("is-image");
      const image = document.createElement("img");
      image.src = customAvatarUrl;
      image.alt = "";
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => {
        node.classList.remove("is-image");
        image.remove();
        node.textContent = options.labelOverride || preset.monogram;
      }, { once: true });
      node.appendChild(image);
    } else {
      node.textContent = options.labelOverride || preset.monogram;
    }

    node.setAttribute("aria-hidden", "true");
    return node;
  }

  function createIdentityBlock(user, options = {}) {
    const block = document.createElement(options.tagName || "div");
    block.className = `player-identity${options.className ? ` ${options.className}` : ""}`;
    block.appendChild(createAvatarNode(user, {
      sizeClass: options.avatarSizeClass || "is-compact"
    }));

    const meta = document.createElement("div");
    meta.className = "player-identity-meta";

    const nameRow = document.createElement("div");
    nameRow.className = "player-identity-row";
    const nameNode = document.createElement("strong");
    nameNode.textContent = user?.username || "Guest";
    nameRow.appendChild(nameNode);

    if (options.showRank && user?.currentRank) {
      const rankNode = document.createElement("span");
      rankNode.className = `rank-chip rank-chip-${user.currentRank}`;
      rankNode.textContent = rankLabel(user.currentRank);
      nameRow.appendChild(rankNode);
    }

    meta.appendChild(nameRow);

    if (options.showTitle && user?.titleLabel) {
      const titleNode = document.createElement("span");
      titleNode.className = "title-chip";
      titleNode.textContent = user.titleLabel;
      meta.appendChild(titleNode);
    }

    if (options.subtext) {
      const subtextNode = document.createElement("small");
      subtextNode.textContent = options.subtext;
      meta.appendChild(subtextNode);
    }

    block.appendChild(meta);
    return block;
  }

  function enhanceTopbarIdentity(actionBar, user) {
    if (!actionBar) {
      return;
    }

    const playerValueNode = actionBar.querySelector("[data-current-user]");
    const creditsValueNode = actionBar.querySelector("[data-current-credits]");
    const playerStat = playerValueNode?.closest(".mini-stat");
    const creditsStat = creditsValueNode?.closest(".mini-stat");

    if (!playerStat) {
      return;
    }

    let identityCluster = actionBar.querySelector(".topbar-identity-cluster");

    if (!identityCluster) {
      identityCluster = document.createElement("div");
      identityCluster.className = "topbar-identity-cluster";
      actionBar.insertBefore(identityCluster, playerStat);
    }

    playerStat.classList.add("topbar-player-stat");

    if (creditsStat) {
      creditsStat.classList.add("topbar-credits-stat");
    }

    const freshAvatar = createAvatarNode(user, {
      sizeClass: "is-compact"
    });
    freshAvatar.classList.add("topbar-player-avatar");

    const existingAvatar = identityCluster.querySelector(".topbar-player-avatar");

    if (existingAvatar) {
      existingAvatar.replaceWith(freshAvatar);
    } else {
      identityCluster.appendChild(freshAvatar);
    }

    if (playerStat.parentElement !== identityCluster) {
      identityCluster.appendChild(playerStat);
    }

    if (actionBar.firstElementChild !== identityCluster) {
      actionBar.insertBefore(identityCluster, actionBar.firstElementChild);
    }

    if (creditsStat && identityCluster.nextElementSibling !== creditsStat) {
      actionBar.insertBefore(creditsStat, identityCluster.nextSibling);
    }
  }

  function renderProfileAvatarQuickChange(user) {
    if (currentPageKey() !== "profile") {
      return;
    }

    const layout = document.querySelector(".profile-layout");
    const existingEditor = document.querySelector("[data-avatar-editor]");
    const existingInput = document.querySelector("[data-avatar-url-input]");
    const existingVisibleEditor = existingEditor && !existingEditor.hidden;

    if (!layout || (existingInput && existingVisibleEditor)) {
      return;
    }

    let surface = layout.querySelector("[data-profile-quick-avatar]");

    if (!surface) {
      surface = document.createElement("section");
      surface.className = "panel dashboard-section profile-quick-avatar";
      surface.setAttribute("data-profile-quick-avatar", "true");
      surface.innerHTML = `
        <div class="section-heading">
          <span class="eyebrow">Profile Avatar</span>
          <h2>Change Profile Picture With Link</h2>
        </div>
        <div class="profile-quick-avatar-grid">
          <div class="profile-quick-avatar-current" data-profile-quick-current></div>
          <div class="profile-quick-avatar-controls">
            <p class="profile-quick-avatar-copy">Paste an image URL below. The server will download it, store it locally, and update the same avatar used in your top nav and profile.</p>
            <div class="profile-quick-avatar-preview">
              <span class="profile-quick-avatar-preview-label">Link preview</span>
              <div class="profile-quick-avatar-preview-frame">
                <img alt="Avatar link preview" data-profile-quick-preview-image hidden>
                <span data-profile-quick-preview-empty>Paste an image URL to preview it here before saving.</span>
              </div>
            </div>
            <label class="field">
              <span>Avatar image URL</span>
              <input
                type="url"
                inputmode="url"
                placeholder="https://example.com/avatar.png"
                data-profile-quick-input
              >
            </label>
            <div class="profile-quick-avatar-actions">
              <button class="button-secondary" type="button" data-profile-quick-button>Set Avatar From Link</button>
              <p class="profile-avatar-status" data-profile-quick-status role="status" aria-live="polite">Supports png, jpg, jpeg, and webp images over http or https. Nightfall stores downloaded avatars locally.</p>
            </div>
          </div>
        </div>
      `;

      layout.insertBefore(surface, layout.firstChild);
    }

    const currentNode = surface.querySelector("[data-profile-quick-current]");
    const previewImage = surface.querySelector("[data-profile-quick-preview-image]");
    const previewEmpty = surface.querySelector("[data-profile-quick-preview-empty]");
    const input = surface.querySelector("[data-profile-quick-input]");
    const button = surface.querySelector("[data-profile-quick-button]");
    const status = surface.querySelector("[data-profile-quick-status]");

    currentNode.innerHTML = "";
    currentNode.appendChild(createAvatarNode(user, {
      sizeClass: "is-hero"
    }));

    const setPreview = (value) => {
      const trimmed = String(value || "").trim();

      if (!trimmed) {
        previewImage.hidden = true;
        previewImage.removeAttribute("src");
        previewEmpty.hidden = false;
        previewEmpty.textContent = "Paste an image URL to preview it here before saving.";
        return;
      }

      previewImage.hidden = false;
      previewImage.src = trimmed;
      previewEmpty.hidden = true;
    };

    if (!surface.dataset.bound) {
      input.addEventListener("input", () => {
        setPreview(input.value);
      });

      previewImage.addEventListener("error", () => {
        previewImage.hidden = true;
        previewEmpty.hidden = false;
        previewEmpty.textContent = "This link could not be previewed. You can still try saving if the server can download it.";
      });

      previewImage.addEventListener("load", () => {
        previewEmpty.hidden = true;
      });

      button.addEventListener("click", async () => {
        const avatarUrl = input.value.trim();

        if (!avatarUrl) {
          status.textContent = "Paste an image URL first.";
          status.classList.add("is-error");
          status.classList.remove("is-success");
          return;
        }

        try {
          button.disabled = true;
          const payload = await api("/api/profile/avatar-url", {
            method: "POST",
            body: { avatarUrl }
          });
          status.textContent = payload.message;
          status.classList.add("is-success");
          status.classList.remove("is-error");
          renderCurrentUser({
            ...sessionUser,
            ...payload.user,
            avatarUrl: payload.socialProfile?.avatarUrl || payload.user?.avatarUrl || null,
            avatarMode: payload.socialProfile?.avatarMode || payload.user?.avatarMode || "preset"
          });
        } catch (error) {
          status.textContent = error.message;
          status.classList.add("is-error");
          status.classList.remove("is-success");
        } finally {
          button.disabled = false;
        }
      });

      surface.dataset.bound = "true";
    }

    setPreview(input.value);
  }

  function renderSpectatorList(container, spectators = [], currentUserId = null) {
    if (!container) {
      return;
    }

    container.innerHTML = "";

    const heading = document.createElement("div");
    heading.className = "spectator-strip-header";
    heading.innerHTML = `<strong>Watchers</strong><span>${spectators.length}</span>`;
    container.appendChild(heading);

    if (!spectators.length) {
      const empty = document.createElement("p");
      empty.className = "spectator-empty";
      empty.textContent = "No spectators at the rail.";
      container.appendChild(empty);
      return;
    }

    const row = document.createElement("div");
    row.className = "spectator-strip";

    spectators.forEach((spectator) => {
      row.appendChild(createIdentityBlock({
        ...spectator,
        username: spectator.userId === currentUserId ? `${spectator.username} (You)` : spectator.username
      }, {
        className: "is-spectator-chip",
        showTitle: true,
        showRank: true
      }));
    });

    container.appendChild(row);
  }

  function createQuickChatBar(onSelect) {
    const wrapper = document.createElement("div");
    wrapper.className = "quick-chat-bar";

    quickChatPresets.forEach((preset) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "quick-chat-chip";
      button.textContent = preset.label;
      button.addEventListener("click", () => {
        playUiCue("ui-click");
        onSelect?.(preset.key);
      });
      wrapper.appendChild(button);
    });

    return wrapper;
  }

  function renderCurrentUser(user) {
    sessionUser = user ? { ...(sessionUser || {}), ...user } : null;
    const resolvedUser = sessionUser;
    const nameTargets = document.querySelectorAll("[data-current-user]");
    const creditTargets = document.querySelectorAll("[data-current-credits]");
    const actionBars = document.querySelectorAll(
      ".topbar-status, .blackjack-top-actions, .craps-top-actions, .baccarat-top-actions"
    );

    nameTargets.forEach((node) => {
      node.textContent = resolvedUser?.username || "Guest";
    });

    creditTargets.forEach((node) => {
      node.textContent = formatCredits(resolvedUser?.credits || 0);
    });

    actionBars.forEach((actionBar) => {
      enhanceTopbarIdentity(actionBar, resolvedUser);
    });
    applyPresentationSettings(resolvedUser);
  }

  async function logout() {
    clearSessionActivityWatch();

    try {
      await api("/api/auth/logout", {
        method: "POST",
        skipAuthRedirect: true
      });
    } catch (error) {
      // Ignore session expiry on logout.
    }

    sessionUser = null;
    unloadCleanupSent = true;
    window.location.href = "/";
  }

  function currentAudioScene() {
    const pathname = window.location.pathname.toLowerCase();

    if (TABLE_AUDIO_PAGES.has(pathname)) {
      return "table";
    }

    if (MENU_AUDIO_PAGES.has(pathname)) {
      return "menu";
    }

    return "menu";
  }

  function initAudio() {
    if (!window.NightfallAudio) {
      return;
    }

    window.NightfallAudio.initAudio({
      scene: currentAudioScene()
    });
  }

  function isDisabledControl(element) {
    if (!element) {
      return true;
    }

    if ("disabled" in element && element.disabled) {
      return true;
    }

    return element.getAttribute("aria-disabled") === "true";
  }

  function bindGlobalUi() {
    if (document.documentElement.dataset.nightfallGlobalUiBound === "true") {
      return;
    }

    document.documentElement.dataset.nightfallGlobalUiBound = "true";
    injectFixedFrameStylesheet();
    initScaledFrame();
    syncScaledFrameChildren();
    updateViewportScale();

    initGlobalTopNavigation();
    applyPresentationSettings(sessionUser);
    observeStatusNodes();

    if (shouldEnableSessionWatch()) {
      bindSessionActivityWatch();
      window.addEventListener("pagehide", () => {
        sendPresenceCloseBeacon();
      });
    }

    let lastHoverTarget = null;
    const interactiveSelector = [
      "button",
      "a",
      ".room-card",
      ".carousel-card",
      ".challenge-card",
      ".achievement-card"
    ].join(", ");

    document.addEventListener("click", (event) => {
      const logoutTrigger = event.target.closest("[data-logout-button]");

      if (logoutTrigger) {
        event.preventDefault();
        logout();
        return;
      }

      const closeModalButton = event.target.closest("[data-close-modal]");

      if (closeModalButton) {
        event.preventDefault();
        closeModal(closeModalButton.getAttribute("data-close-modal"));
        return;
      }

      const control = event.target.closest(interactiveSelector);

      if (!control || isDisabledControl(control)) {
        return;
      }

      playUiCue("ui-click");
    });

    document.addEventListener("pointerover", (event) => {
      if (event.pointerType === "touch") {
        return;
      }

      const control = event.target.closest(interactiveSelector);

      if (!control || control === lastHoverTarget || isDisabledControl(control)) {
        return;
      }

      lastHoverTarget = control;
      playUiCue("ui-hover");
    });

    document.addEventListener("pointerout", (event) => {
      const control = event.target.closest(interactiveSelector);

      if (control && control === lastHoverTarget) {
        lastHoverTarget = null;
      }
    });
  }

  async function bootPage({ requireAuth = false, guestOnly = false, loadingCopy = "" } = {}) {
    bindGlobalUi();
    setLoading(true, loadingCopy);

    const user = await fetchSessionUser();
    sessionUser = user;
    sessionExpiryHandled = false;
    unloadCleanupSent = false;

    if (requireAuth && !user) {
      window.location.href = "/";
      return null;
    }

    if (guestOnly && user) {
      window.location.href = "/dashboard.html";
      return user;
    }

    renderCurrentUser(user);

    if (user && shouldEnableSessionWatch()) {
      markSessionActivity();
    } else {
      clearSessionActivityWatch();
    }

    setLoading(false);
    return user;
  }

  function query(key) {
    return new URLSearchParams(window.location.search).get(key);
  }

  function roomUrl(room) {
    if (room.url) {
      return room.url;
    }

    let pathname = "/blackjack.html";

    if (room.gameType === "roulette") {
      pathname = "/roulette.html";
    } else if (room.gameType === "baccarat") {
      pathname = "/baccarat.html";
    } else if (room.gameType === "craps") {
      pathname = "/craps.html";
    } else if (room.gameType === "crash") {
      pathname = "/crash.html";
    } else if (room.gameType === "chicken") {
      pathname = "/chicken.html";
    } else if (room.gameType === "plinko") {
      pathname = "/plinko.html";
    } else if (room.gameType === "slots") {
      pathname = "/slots.html";
    }

    const params = new URLSearchParams();

    if (room.id !== undefined && room.id !== null) {
      params.set("roomId", String(room.id));
    }

    if (room.isPrivate && room.code) {
      params.set("code", room.code);
    }

    const queryString = params.toString();
    return queryString ? `${pathname}?${queryString}` : pathname;
  }

  function openModal(selector) {
    const modal = document.querySelector(selector);

    if (!modal) {
      return;
    }

    modal.hidden = false;
    modal.classList.add("is-visible");
  }

  function closeModal(selector) {
    const modal = document.querySelector(selector);

    if (!modal) {
      return;
    }

    modal.classList.remove("is-visible");
    modal.hidden = true;
  }

  async function copyText(value) {
    await navigator.clipboard.writeText(value);
    playUiCue("ui-confirm");
    showToast("Copied to clipboard.", "success");
  }

  function renderActivity(container, items) {
    if (!container) {
      return;
    }

    container.innerHTML = "";

    if (!items || !items.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No table activity yet.";
      container.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const row = document.createElement("article");
      row.className = "activity-row";

      const type = document.createElement("span");
      type.className = `activity-type type-${item.type || "system"}`;
      type.textContent = item.type || "system";

      const message = document.createElement("p");
      message.textContent = item.message;

      row.append(type, message);
      container.append(row);
    });
  }

  function renderCasinoFeed(container, items, emptyText = "No floor activity yet.") {
    if (!container) {
      return;
    }

    container.innerHTML = "";

    if (!items || !items.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = emptyText;
      container.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const row = document.createElement("article");
      row.className = "casino-feed-row";

      const head = document.createElement("div");
      head.className = "casino-feed-row-head";

      if (item.user) {
        head.appendChild(createIdentityBlock(item.user, {
          className: "is-feed-identity",
          showTitle: true,
          showRank: true
        }));
      } else {
        const pill = document.createElement("span");
        pill.className = "casino-feed-system-pill";
        pill.textContent = "House Notice";
        head.appendChild(pill);
      }

      const type = document.createElement("span");
      type.className = `activity-type type-${item.activityType || item.type || "system"}`;
      type.textContent = item.activityType || item.type || "system";
      head.appendChild(type);

      const title = document.createElement("strong");
      title.className = "casino-feed-title";
      title.textContent = item.title;

      const message = document.createElement("p");
      message.className = "casino-feed-copy";
      message.textContent = item.description || item.message || "";

      const foot = document.createElement("div");
      foot.className = "casino-feed-row-foot";

      if (item.amount) {
        const amount = document.createElement("strong");
        amount.className = `casino-feed-amount${item.amount > 0 ? " is-positive" : ""}`;
        amount.textContent = formatCredits(item.amount);
        foot.appendChild(amount);
      }

      if (item.createdAt) {
        const time = document.createElement("span");
        time.className = "casino-feed-time";
        time.textContent = new Date(item.createdAt).toLocaleString();
        foot.appendChild(time);
      }

      row.append(head, title, message, foot);
      container.appendChild(row);
    });
  }

  function createRoomCard(room) {
    const card = document.createElement("article");
    card.className = `room-card room-card-${room.gameType || "blackjack"}`;

    const header = document.createElement("div");
    header.className = "room-card-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "room-card-heading";
    const title = document.createElement("h3");
    title.className = "room-card-title";
    title.textContent = room.name;
    const subtitle = document.createElement("p");
    subtitle.className = "room-card-subtitle";
    subtitle.textContent = room.subtitle || `${gameLabel(room.gameType)} - ${room.isPrivate ? "Private" : "Public"} room`;
    titleWrap.append(title, subtitle);

    const badge = document.createElement("span");
    badge.className = `game-badge badge-${room.gameType || "blackjack"}`;
    badge.textContent = room.isPrivate ? "Private" : gameLabel(room.gameType);
    header.append(titleWrap, badge);

    const tierBadge = document.createElement("span");
    tierBadge.className = `room-tier-badge ${room.badgeClass || ""}`.trim();
    tierBadge.textContent = room.tierName || "Fake credits only";

    const visual = document.createElement("div");
    visual.className = `room-card-visual ${room.previewClass || `preview-${room.gameType || "blackjack"}`}`;
    visual.innerHTML = `
      <div class="room-card-overlay">
        <span>${room.tierAccent || room.dashboardSubtitle || room.accentText || room.stakesText || "Fake credits only"}</span>
      </div>
    `;

    const note = document.createElement("p");
    note.className = "room-card-note";
    note.textContent = room.tierAccent || room.dashboardSubtitle || room.accentText || "Fake credits only. School project.";

    const stats = document.createElement("div");
    stats.className = "room-card-stats";
    const playerCount = room.playerCountLabel || `${room.seatedCount || 0} seated`;
    const tableType = room.tableTypeLabel || (room.isPrivate ? "Private" : "Public");
    const minMax = room.minBet || room.maxBet
      ? `${formatCredits(room.minBet || 0)} min · ${formatCredits(room.maxBet || 0)} max`
      : (room.stakesText || "Fake credits only");
    const bankroll = room.recommendedBalance
      ? `${formatCredits(room.recommendedBalance)} bankroll`
      : "Fake credits only";
    const spectators = room.spectatorCount || 0;

    stats.innerHTML = `
      <div class="room-card-stat">
        <small>Seated</small>
        <strong>${playerCount}</strong>
      </div>
      <div class="room-card-stat">
        <small>Watching</small>
        <strong>${spectators}</strong>
      </div>
      <div class="room-card-stat">
        <small>Access</small>
        <strong>${tableType}</strong>
      </div>
      <div class="room-card-stat">
        <small>Limits</small>
        <strong>${minMax}</strong>
      </div>
    `;

    const previewRow = document.createElement("div");
    previewRow.className = "room-card-presence";

    if (room.previewPlayers?.length) {
      const previewList = document.createElement("div");
      previewList.className = "room-preview-avatars";
      room.previewPlayers.forEach((player) => {
        const previewIdentity = createIdentityBlock(player, {
          className: "is-preview-identity",
          showTitle: false,
          showRank: false
        });
        previewList.appendChild(previewIdentity);
      });
      previewRow.appendChild(previewList);
    }

    if (room.presenceLabels?.length) {
      const labelRow = document.createElement("div");
      labelRow.className = "room-presence-labels";
      room.presenceLabels.forEach((label) => {
        const chip = document.createElement("span");
        chip.className = "room-presence-chip";
        chip.textContent = label;
        labelRow.appendChild(chip);
      });
      previewRow.appendChild(labelRow);
    }

    const footer = document.createElement("div");
    footer.className = "room-card-footer";
    const footerMeta = document.createElement("div");
    footerMeta.className = "room-card-footer-meta";
    const footerSummary = document.createElement("p");
    footerSummary.className = "room-card-footer-summary";
    footerSummary.textContent = room.isPrivate
      ? `${gameLabel(room.gameType)} • Private room`
      : `${gameLabel(room.gameType)} • Public room`;
    footerMeta.append(tierBadge, footerSummary);

    const link = document.createElement("a");
    link.className = "button-secondary";
    link.href = roomUrl(room);
    link.textContent = room.actionLabel || (multiplayerGameIds.has(room.gameType) ? "Watch Table" : (room.isPrivate ? "Enter Table" : "Join Table"));

    footer.append(footerMeta, link);
    card.append(header, visual, note, stats, previewRow, footer);
    return card;
  }

  function renderRoomCards(container, rooms, emptyText = "No tables available right now.") {
    if (!container) {
      return;
    }

    container.innerHTML = "";

    if (!rooms.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = emptyText;
      container.appendChild(empty);
      return;
    }

    rooms.forEach((room) => container.appendChild(createRoomCard(room)));
  }

  function playUiCue(name) {
    if (!window.NightfallAudio) {
      return;
    }

    if (name === "roulette-spin") {
      window.NightfallAudio.playSfx("roulette_ball_loop", {
        loop: true,
        key: "roulette-ball"
      });
      return;
    }

    if (name === "roulette-spin-stop") {
      window.NightfallAudio.stopSfxLoop("roulette-ball");
      return;
    }

    const cueMap = {
      "baccarat-deal": "card_deal_soft",
      "baccarat-tie": "salon_tie_stinger",
      "bet-confirm": "bet_confirm",
      "card-deal": "card_deal_soft",
      "card-flip": "card_flip_soft",
      "chip-drop": "chip_drop_felt",
      "chip-pickup": "chip_pickup",
      "dice-roll": "dice_roll_table",
      "dashboard-swipe": "dashboard_swipe",
      "hand-lose": "hand_lose",
      "hand-win": "hand_win",
      "lobby-join": "lobby_join",
      "menu-close": "ui_click_soft",
      "menu-open": "ui_confirm",
      "plinko-land": "plinko_land_soft",
      "plinko-peg": "plinko_peg_tink",
      "reel-stop": "card_flip_soft",
      "reward-claim": "ui_confirm",
      "turn-indicator": "turn_indicator",
      "ui-click": "ui_click_soft",
      "ui-confirm": "ui_confirm",
      "ui-error": "ui_error",
      "ui-hover": "ui_hover_soft",
      "craps-roll": "dice_roll_table",
      "slots-spin": "ui_click_soft"
    };

    const mappedName = cueMap[name];

    if (mappedName) {
      const optionsByCue = {
        "baccarat-deal": { cooldownMs: 40, maxConcurrent: 3, variation: 0.05 },
        "baccarat-tie": { cooldownMs: 240, maxConcurrent: 1 },
        "card-deal": { cooldownMs: 30, maxConcurrent: 4, variation: 0.06 },
        "card-flip": { cooldownMs: 50, maxConcurrent: 3, variation: 0.04 },
        "dice-roll": { cooldownMs: 180, maxConcurrent: 1, variation: 0.03 },
        "menu-close": { cooldownMs: 90, maxConcurrent: 1 },
        "menu-open": { cooldownMs: 90, maxConcurrent: 1 },
        "plinko-land": { cooldownMs: 120, maxConcurrent: 1, variation: 0.03 },
        "plinko-peg": { cooldownMs: 24, maxConcurrent: 3, variation: 0.08, multiplier: 0.92 },
        "reward-claim": { cooldownMs: 120, maxConcurrent: 1, multiplier: 1.08 },
        "reel-stop": { cooldownMs: 55, maxConcurrent: 2, variation: 0.04 },
        "ui-hover": { cooldownMs: 70, maxConcurrent: 1 }
      };

      window.NightfallAudio.playSfx(mappedName, optionsByCue[name] || {});
    }
  }

  function setAudioScene(sceneName) {
    if (!window.NightfallAudio) {
      return;
    }

    window.NightfallAudio.fadeToMusic(sceneName);
  }

  function symbolLabel(symbolId) {
    return slotLabels[symbolId] || symbolId;
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyPresentationSettings(sessionUser);
    bindGlobalUi();
    initAudio();
  });

  return {
    announce,
    announceStatus,
    api,
    bootPage,
    closeModal,
    copyText,
    createAvatarNode,
    createIdentityBlock,
    createQuickChatBar,
    createRoomCard,
    formatCredits,
    gameLabel,
    getAvatarPreset: avatarPreset,
    getGameCatalog,
    getGameConfig,
    getQuickChatPresets: () => quickChatPresets.map((preset) => ({ ...preset })),
    getThemeCatalog: () => themeCatalog.map((theme) => ({ ...theme })),
    statusCopy,
    openModal,
    playUiCue,
    query,
    renderActivity,
    renderCasinoFeed,
    renderCurrentUser,
    renderRoomCards,
    renderSpectatorList,
    roomUrl,
    setAudioScene,
    applyPresentationSettings,
    consumeSessionNotice,
    setLoading,
    showToast,
    symbolLabel,
    titleLabel,
    updateViewportScale
  };
})();

window.Nightfall = Nightfall;
