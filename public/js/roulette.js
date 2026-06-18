document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Joining the roulette room."
  });

  if (!user) {
    return;
  }

  let chipValues = [50, 100, 250, 500, 1000];
  const ROULETTE_RED_NUMBERS = new Set([
    1, 3, 5, 7, 9,
    12, 14, 16, 18,
    19, 21, 23, 25, 27,
    30, 32, 34, 36
  ]);
  const roomId = Number.parseInt(Nightfall.query("roomId"), 10);
  const roomCode = Nightfall.query("code") || "";

  if (!Number.isInteger(roomId)) {
    Nightfall.showToast("Missing roulette room id.", "error");
    window.location.href = "/lobby.html";
    return;
  }

  const roomName = document.querySelector("[data-room-name]");
  const roomMeta = document.querySelector("[data-room-meta]");
  const stagePanel = document.querySelector("[data-roulette-stage]");
  const wheelPanel = document.querySelector("[data-wheel-panel]");
  const headerTools = document.querySelector("[data-header-tools]");
  const privateRoomCode = document.querySelector("[data-private-room-code]");
  const roomCodeToggle = document.querySelector("[data-room-code-toggle]");
  const roomCodeValue = document.querySelector("[data-room-code-value]");
  const wheel = document.querySelector("[data-roulette-wheel]");
  const wheelStage = wheel?.closest(".roulette-wheel-stage") ?? null;
  const wheelCore = wheel?.querySelector(".wheel-core") ?? null;
  const wheelNumber = document.querySelector("[data-wheel-number]");
  const wheelCopy = document.querySelector("[data-wheel-copy]");
  const wheelPhaseCopy = document.querySelector("[data-wheel-phase-copy]");
  const bettingState = document.querySelector("[data-betting-state]");
  const countdown = document.querySelector("[data-countdown]");
  const lastNumber = document.querySelector("[data-last-number]");
  const lastColor = document.querySelector("[data-last-color]");
  const winningBanner = document.querySelector("[data-winning-banner]");
  const winningBannerNumber = document.querySelector("[data-winning-banner-number]");
  const winningBannerColor = document.querySelector("[data-winning-banner-color]");
  const pendingBets = document.querySelector("[data-pending-bets]");
  const recentResults = document.querySelector("[data-recent-results]");
  const resultSummary = document.querySelector("[data-result-summary]");
  const seatGrid = document.querySelector("[data-seat-grid]");
  const activityFeed = document.querySelector("[data-activity-feed]");
  const activityBlock = activityFeed.parentElement;
  const statusLine = document.querySelector("[data-table-status]");
  const leaveButton = document.querySelector("[data-leave-room-button]");
  const unseatButton = document.querySelector("[data-unseat-button]");
  const readyButton = document.querySelector("[data-ready-button]");
  const clearButton = document.querySelector("[data-clear-button]");
  const chipTray = document.querySelector("[data-chip-tray]");
  const chipHint = document.querySelector("[data-chip-hint]");
  const boardRoot = document.querySelector("[data-roulette-board]");
  const spectatorPanel = document.createElement("section");
  spectatorPanel.className = "spectator-strip-shell";
  activityBlock.insertBefore(spectatorPanel, activityFeed);

  let snapshot = null;
  let socket = null;
  let roomCodeVisible = false;
  let selectedChipValue = chipValues[2];
  let hoveredZone = null;
  let ticker = null;
  let pendingPlacement = null;
  let pendingSeatRequest = false;
  let lastCelebratedWinKey = "";
  let wheelLayoutFrame = 0;
  let wheelStageObserver = null;
  const zoneElements = new Map();
  const quickChatBar = Nightfall.createQuickChatBar((presetKey) => {
    if (socket) {
      socket.emit("room:quick-chat", { presetKey });
    }
  });
  activityBlock.appendChild(quickChatBar);

  function syncWheelLayout() {
    if (!wheelStage || !wheel || !wheelCore) {
      return;
    }

    const stageWidth = wheelStage.clientWidth;
    const stageHeight = wheelStage.clientHeight;
    const displayWidth = wheel.clientWidth;
    const fallbackWidth = Math.max(stageWidth, displayWidth, 220);
    const availableWidth = Math.max(220, Math.min(280, Math.floor(fallbackWidth - 20)));
    const availableHeight = stageHeight > 0
      ? Math.max(220, Math.min(280, Math.floor(stageHeight - 20)))
      : 280;
    const wheelSize = Math.max(220, Math.min(280, Math.min(availableWidth, availableHeight)));
    const stageHeightValue = Math.max(260, wheelSize + 40);

    wheelStage.style.setProperty("--wheel-stage-height", `${stageHeightValue}px`);
    wheel.style.setProperty("--wheel-stage-height", `${stageHeightValue}px`);
    wheelCore.style.width = `${wheelSize}px`;
    wheelCore.style.height = `${wheelSize}px`;
  }

  function queueWheelLayoutSync() {
    if (!wheelStage || !wheel || !wheelCore) {
      return;
    }

    if (wheelLayoutFrame) {
      window.cancelAnimationFrame(wheelLayoutFrame);
    }

    wheelLayoutFrame = window.requestAnimationFrame(() => {
      wheelLayoutFrame = window.requestAnimationFrame(() => {
        wheelLayoutFrame = 0;
        syncWheelLayout();
      });
    });
  }

  if (wheelStage && wheel && wheelCore) {
    queueWheelLayoutSync();
    window.addEventListener("resize", queueWheelLayoutSync);

    if (window.ResizeObserver) {
      wheelStageObserver = new ResizeObserver(() => {
        queueWheelLayoutSync();
      });

      wheelStageObserver.observe(wheelStage);
      wheelStageObserver.observe(wheel);
    }
  }

  function buildRows() {
    return Array.from({ length: 12 }, (_, index) => {
      const base = index * 3;
      return [base + 3, base + 2, base + 1];
    });
  }

  function sortNumbers(numbers) {
    return [...numbers].sort((left, right) => left - right);
  }

  function chipColor(number) {
    if (number === 0) {
      return "green";
    }

    return ROULETTE_RED_NUMBERS.has(number) ? "red" : "black";
  }

  function boardZones() {
    const rows = buildRows();
    const zones = [];
    const zero = {
      key: "straight:0",
      type: "straight",
      label: "0",
      shortLabel: "0",
      area: "zero"
    };
    zones.push(zero);

    for (let number = 1; number <= 36; number += 1) {
      const row = Math.ceil(number / 3);
      const rowNumbers = rows[row - 1];
      const column = rowNumbers.indexOf(number) + 1;
      zones.push({
        key: `straight:${number}`,
        type: "straight",
        label: `${number}`,
        shortLabel: `${number}`,
        area: "number",
        row,
        column,
        number,
        color: chipColor(number)
      });
    }

    rows.forEach((rowNumbers, rowIndex) => {
      const row = rowIndex + 1;
      const ascending = sortNumbers(rowNumbers);

      zones.push({
        key: `street:${ascending.join("-")}`,
        type: "street",
        label: `${ascending[0]}-${ascending[2]}`,
        shortLabel: "Street",
        area: "street",
        row
      });

      for (let column = 0; column < rowNumbers.length - 1; column += 1) {
        const pair = sortNumbers([rowNumbers[column], rowNumbers[column + 1]]);
        zones.push({
          key: `split:${pair.join("-")}`,
          type: "split",
          label: `${pair[0]}/${pair[1]}`,
          shortLabel: `${pair[0]}-${pair[1]}`,
          area: "split-v",
          row,
          columnBoundary: column + 1
        });
      }
    });

    for (let rowIndex = 0; rowIndex < rows.length - 1; rowIndex += 1) {
      for (let column = 0; column < 3; column += 1) {
        const pair = sortNumbers([rows[rowIndex][column], rows[rowIndex + 1][column]]);
        zones.push({
          key: `split:${pair.join("-")}`,
          type: "split",
          label: `${pair[0]}/${pair[1]}`,
          shortLabel: `${pair[0]}-${pair[1]}`,
          area: "split-h",
          rowBoundary: rowIndex + 1,
          column: column + 1
        });
      }
    }

    for (let rowIndex = 0; rowIndex < rows.length - 1; rowIndex += 1) {
      for (let column = 0; column < 2; column += 1) {
        const cornerNumbers = sortNumbers([
          rows[rowIndex][column],
          rows[rowIndex][column + 1],
          rows[rowIndex + 1][column],
          rows[rowIndex + 1][column + 1]
        ]);
        zones.push({
          key: `corner:${cornerNumbers.join("-")}`,
          type: "corner",
          label: cornerNumbers.join("/"),
          shortLabel: "Corner",
          area: "corner",
          rowBoundary: rowIndex + 1,
          columnBoundary: column + 1
        });
      }
    }

    [
      { key: "column:3", label: "2 to 1", column: 1 },
      { key: "column:2", label: "2 to 1", column: 2 },
      { key: "column:1", label: "2 to 1", column: 3 }
    ].forEach((zone) => {
      zones.push({
        key: zone.key,
        type: "column",
        label: zone.label,
        shortLabel: zone.label,
        area: "column",
        column: zone.column
      });
    });

    [
      { key: "dozen:1", label: "1st 12", index: 1 },
      { key: "dozen:2", label: "2nd 12", index: 2 },
      { key: "dozen:3", label: "3rd 12", index: 3 }
    ].forEach((zone) => {
      zones.push({
        key: zone.key,
        type: "dozen",
        label: zone.label,
        shortLabel: zone.label,
        area: "dozen",
        index: zone.index
      });
    });

    [
      { key: "outside:low", label: "1 to 18", index: 1 },
      { key: "outside:even", label: "Even", index: 2 },
      { key: "outside:red", label: "Red", index: 3, tone: "red" },
      { key: "outside:black", label: "Black", index: 4, tone: "black" },
      { key: "outside:odd", label: "Odd", index: 5 },
      { key: "outside:high", label: "19 to 36", index: 6 }
    ].forEach((zone) => {
      zones.push({
        key: zone.key,
        type: "outside",
        label: zone.label,
        shortLabel: zone.label,
        area: "outside",
        index: zone.index,
        tone: zone.tone || ""
      });
    });

    return zones;
  }

  const zones = boardZones();

  function memberships() {
    return snapshot?.players || [];
  }

  function spectators() {
    return snapshot?.spectators || memberships().filter((player) => player.isSpectator);
  }

  function membership() {
    return memberships().find((player) => player.userId === user.id) || null;
  }

  function rouletteState() {
    return snapshot?.gameState || {};
  }

  function canEdit() {
    const me = membership();
    return Boolean(me && !me.isSpectator && rouletteState().phase === "openBetting" &&
      !(rouletteState().readyPlayers || []).includes(user.id));
  }

  function isSeatedPlayer() {
    const me = membership();
    return Boolean(me && !me.isSpectator);
  }

  function canAttemptPlacement() {
    const state = rouletteState();

    if (state.phase !== "openBetting") {
      return false;
    }

    return !(state.readyPlayers || []).includes(user.id);
  }

  function firstOpenSeatIndex() {
    const takenSeats = new Set(
      memberships()
        .filter((player) => !player.isSpectator && Number.isInteger(player.seatIndex))
        .map((player) => player.seatIndex)
    );

    for (let index = 0; index < 8; index += 1) {
      if (!takenSeats.has(index)) {
        return index;
      }
    }

    return -1;
  }

  function queueSeatAndPlacement(zoneKey, amount) {
    if (!socket) {
      return false;
    }

    if (!canAttemptPlacement()) {
      if ((rouletteState().readyPlayers || []).includes(user.id)) {
        Nightfall.showToast("Your roulette bets are already locked for this round.", "error");
      } else {
        Nightfall.showToast("Betting is closed right now. Wait for the next window.", "error");
      }
      return false;
    }

    const seatIndex = firstOpenSeatIndex();

    if (seatIndex === -1) {
      Nightfall.showToast("No open roulette seats right now.", "error");
      return false;
    }

    pendingPlacement = {
      zoneKey,
      amount
    };

    if (!pendingSeatRequest) {
      pendingSeatRequest = true;
      socket.emit("room:seat", { seatIndex });
      Nightfall.showToast("Taking an open seat so you can place chips.", "info");
    }

    return true;
  }

  function yourPlacements() {
    return (rouletteState().placements || []).filter((placement) => placement.userId === user.id);
  }

  function yourUnlockedPlacements() {
    return yourPlacements().filter((placement) => !placement.locked);
  }

  function yourPlacementTotal() {
    return yourPlacements().reduce((sum, placement) => sum + placement.amount, 0);
  }

  function phaseLabel(phase) {
    if (phase === "locked") {
      return "Betting closed";
    }

    if (phase === "spinning") {
      return "Wheel spinning";
    }

    if (phase === "result") {
      return "Result shown";
    }

    if (phase === "reset") {
      return "Resetting table";
    }

    return "Open betting";
  }

  function phaseCopy(phase, isReady) {
    if (phase === "locked") {
      return "No more chips. The house is sealing the layout for the spin.";
    }

    if (phase === "spinning") {
      return "Live spin in progress. Focus shifts to the wheel.";
    }

    if (phase === "result") {
      return "Winning number locked. Fake-credit payouts are being shown.";
    }

    if (phase === "reset") {
      return "Resetting the felt for the next automatic betting window.";
    }

    if (isReady) {
      return "Your bets are locked. The wheel will spin automatically at the timer.";
    }

    return "Wheel spins automatically every 15 seconds.";
  }

  function resultColorClass(color) {
    return color ? `chip-${color}` : "";
  }

  function renderPrivateCode() {
    if (!privateRoomCode || !roomCodeToggle || !roomCodeValue || !snapshot) {
      return;
    }

    if (headerTools) {
      headerTools.classList.toggle("is-private-room", Boolean(snapshot.room.isPrivate));
      headerTools.classList.toggle("is-public-room", !snapshot.room.isPrivate);
    }

    privateRoomCode.hidden = !snapshot.room.isPrivate;

    if (!snapshot.room.isPrivate) {
      roomCodeVisible = false;
      roomCodeValue.hidden = true;
      roomCodeToggle.textContent = "Show Room Code";
      return;
    }

    roomCodeValue.textContent = `Code ${snapshot.room.code}`;
    roomCodeValue.hidden = !roomCodeVisible;
    roomCodeToggle.textContent = roomCodeVisible ? "Hide Room Code" : "Show Room Code";
  }

  function setHoveredZone(zone) {
    hoveredZone = zone;

    if (!chipHint) {
      return;
    }

    if (!zone) {
      chipHint.textContent = canEdit()
        ? "Pick a chip, then drag it onto a number, split, street, corner, dozen, column, or outside bet."
        : "Watch the timer. Open betting is the only time chips can be adjusted.";
      return;
    }

    chipHint.textContent = `${zone.type.toUpperCase()} spot: ${zone.label}. Drop ${selectedChipValue} credits here.`;
  }

  function parseDragPayload(event) {
    try {
      return JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch (error) {
      return null;
    }
  }

  function emitPlace(zoneKey, amount) {
    if (!socket) {
      return;
    }

    if (!canEdit()) {
      if (!isSeatedPlayer()) {
        queueSeatAndPlacement(zoneKey, amount);
      } else if ((rouletteState().readyPlayers || []).includes(user.id)) {
        Nightfall.showToast("Your roulette bets are already locked for this round.", "error");
      } else {
        Nightfall.showToast("Betting is closed. Wait for the next spin cycle.", "error");
      }
      return;
    }

    socket.emit("roulette:place-chip", {
      zoneKey,
      amount
    });
  }

  function emitMove(placementId, zoneKey) {
    if (!socket || !canEdit()) {
      return;
    }

    socket.emit("roulette:move-chip", {
      placementId,
      zoneKey
    });
  }

  function createZoneElement(zone, extraClass = "", labelText = null) {
    const element = document.createElement("div");
    element.className = `roulette-zone ${extraClass}`.trim();
    element.dataset.zoneKey = zone.key;
    element.dataset.zoneType = zone.type;
    element.dataset.zoneArea = zone.area || "";

    const label = document.createElement("span");
    label.className = "roulette-zone-label";
    label.textContent = labelText || zone.shortLabel || zone.label;

    const chipLayer = document.createElement("div");
    chipLayer.className = "roulette-zone-chip-layer";

    element.append(label, chipLayer);

    element.addEventListener("mouseenter", () => {
      setHoveredZone(zone);
    });

    element.addEventListener("mouseleave", () => {
      if (hoveredZone?.key === zone.key) {
        setHoveredZone(null);
      }
    });

    element.addEventListener("click", () => {
      if (!canEdit()) {
        return;
      }

      emitPlace(zone.key, selectedChipValue);
    });

    element.addEventListener("dragover", (event) => {
      const payload = parseDragPayload(event);

      if (!payload || !canAttemptPlacement()) {
        return;
      }

      event.preventDefault();
      element.classList.add("is-drop-target");
    });

    element.addEventListener("dragleave", () => {
      element.classList.remove("is-drop-target");
    });

    element.addEventListener("drop", (event) => {
      const payload = parseDragPayload(event);
      element.classList.remove("is-drop-target");

      if (!payload || !canAttemptPlacement()) {
        return;
      }

      event.preventDefault();

      if (payload.source === "tray") {
        emitPlace(zone.key, Number(payload.amount));
      } else if (payload.source === "placement" && payload.placementId) {
        emitMove(payload.placementId, zone.key);
      }
    });

    zoneElements.set(zone.key, {
      element,
      chipLayer
    });

    return element;
  }

  function buildBoard() {
    boardRoot.innerHTML = "";
    zoneElements.clear();

    const layout = document.createElement("div");
    layout.className = "roulette-board-layout";

    function numberColumnTrack(index) {
      return 2 + (index - 1) * 2;
    }

    function mainRowTrack(index) {
      return 2 + (index - 1) * 2;
    }

    function gutterColumnTrack(index) {
      return 3 + (index - 1) * 2;
    }

    function gutterRowTrack(index) {
      return 3 + (index - 1) * 2;
    }

    const zeroZone = zones.find((zone) => zone.area === "zero");

    if (zeroZone) {
      const zeroElement = createZoneElement(zeroZone, "roulette-zone-zero");
      zeroElement.style.gridColumn = "1";
      zeroElement.style.gridRow = "2 / 7";
      layout.append(zeroElement);
    }

    zones
      .filter((zone) => zone.area === "street")
      .sort((left, right) => left.row - right.row)
      .forEach((zone) => {
        const street = createZoneElement(zone, "roulette-zone-street", zone.label);
        street.style.gridColumn = String(numberColumnTrack(zone.row));
        street.style.gridRow = "1";
        layout.append(street);
      });

    zones
      .filter((zone) => zone.area === "number")
      .forEach((zone) => {
        const cell = createZoneElement(zone, `roulette-zone-number is-${zone.color}`);
        cell.style.gridColumn = String(numberColumnTrack(zone.row));
        cell.style.gridRow = String(mainRowTrack(zone.column));
        layout.append(cell);
      });

    zones
      .filter((zone) => zone.area === "split-v")
      .forEach((zone) => {
        const split = createZoneElement(zone, "roulette-zone-split roulette-zone-split-v", zone.label);
        split.style.gridColumn = String(numberColumnTrack(zone.row));
        split.style.gridRow = String(gutterRowTrack(zone.columnBoundary));
        layout.append(split);
      });

    zones
      .filter((zone) => zone.area === "split-h")
      .forEach((zone) => {
        const split = createZoneElement(zone, "roulette-zone-split roulette-zone-split-h", zone.label);
        split.style.gridColumn = String(gutterColumnTrack(zone.rowBoundary));
        split.style.gridRow = String(mainRowTrack(zone.column));
        layout.append(split);
      });

    zones
      .filter((zone) => zone.area === "corner")
      .forEach((zone) => {
        const corner = createZoneElement(zone, "roulette-zone-corner", zone.label);
        corner.style.gridColumn = String(gutterColumnTrack(zone.rowBoundary));
        corner.style.gridRow = String(gutterRowTrack(zone.columnBoundary));
        layout.append(corner);
      });

    zones
      .filter((zone) => zone.area === "column")
      .sort((left, right) => left.column - right.column)
      .forEach((zone) => {
        const column = createZoneElement(zone, "roulette-zone-column");
        column.style.gridColumn = "25";
        column.style.gridRow = String(mainRowTrack(zone.column));
        layout.append(column);
      });

    zones
      .filter((zone) => zone.area === "dozen")
      .sort((left, right) => left.index - right.index)
      .forEach((zone) => {
        const dozen = createZoneElement(zone, "roulette-zone-dozen");
        dozen.style.gridColumn = `${2 + (zone.index - 1) * 8} / span 7`;
        dozen.style.gridRow = "8";
        layout.append(dozen);
      });

    zones
      .filter((zone) => zone.area === "outside")
      .sort((left, right) => left.index - right.index)
      .forEach((zone) => {
        const outside = createZoneElement(
          zone,
          `roulette-zone-outside${zone.tone ? ` is-${zone.tone}` : ""}`
        );
        outside.style.gridColumn = `${2 + (zone.index - 1) * 4} / span 3`;
        outside.style.gridRow = "9";
        layout.append(outside);
      });

    boardRoot.append(layout);
  }

  function renderChipTray() {
    chipTray.innerHTML = "";

    if (!chipValues.includes(selectedChipValue)) {
      selectedChipValue = chipValues[Math.floor(chipValues.length / 2)] || chipValues[0] || 0;
    }

    chipValues.forEach((value) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "roulette-tray-chip";
      chip.draggable = true;
      chip.title = `${Nightfall.formatCredits(value)} chip`;
      chip.textContent = `${value}`;

      if (value === selectedChipValue) {
        chip.classList.add("is-selected");
      }

      chip.setAttribute("aria-pressed", value === selectedChipValue ? "true" : "false");

      chip.addEventListener("click", () => {
        selectedChipValue = value;
        renderChipTray();
        setHoveredZone(hoveredZone);
      });

      chip.addEventListener("dragstart", (event) => {
        selectedChipValue = value;
        renderChipTray();
        Nightfall.playUiCue("chip-pickup");
        event.dataTransfer.setData("text/plain", JSON.stringify({
          source: "tray",
          amount: value
        }));
      });

      chipTray.append(chip);
    });
  }

  function renderSeatGrid() {
    seatGrid.innerHTML = "";
    const players = memberships();
    const state = rouletteState();
    const readyPlayers = new Set(state.readyPlayers || []);
    const lockedPlayers = new Set(state.lockedPlayers || []);
    const you = membership();

    for (let index = 0; index < 8; index += 1) {
      const seat = document.createElement("button");
      seat.type = "button";
      seat.className = "roulette-seat";
      const occupant = players.find((player) => player.seatIndex === index);

      if (occupant) {
        seat.classList.add("is-filled");

        if (occupant.userId === user.id) {
          seat.classList.add("is-you");
        }

        if (readyPlayers.has(occupant.userId)) {
          seat.classList.add("is-ready");
        }

        seat.innerHTML = `<span>Seat ${index + 1}</span><small>${lockedPlayers.has(occupant.userId) ? "Locked" : (readyPlayers.has(occupant.userId) ? "Ready" : "Betting")}</small>`;
        seat.appendChild(Nightfall.createIdentityBlock({
          ...occupant,
          username: occupant.userId === user.id ? `${occupant.username} (You)` : occupant.username
        }, {
          showTitle: true,
          showRank: true,
          subtext: `${Nightfall.formatCredits(occupant.currentBet || 0)} on felt`
        }));
        seat.disabled = true;
      } else {
        seat.innerHTML = `
          <span>Seat ${index + 1}</span>
          <strong>Open</strong>
          <small>${you && !you.isSpectator ? "Move here" : "Take seat"}</small>
          <em>Open</em>
        `;
        seat.addEventListener("click", () => {
          if (!socket) {
            return;
          }

          socket.emit("room:seat", { seatIndex: index });
        });
      }

      seatGrid.append(seat);
    }
  }

  function renderRecentResults() {
    recentResults.innerHTML = "";
    const results = rouletteState().recentResults || [];

    if (!results.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No spins recorded yet.";
      recentResults.append(empty);
      return;
    }

    results.forEach((result) => {
      const badge = document.createElement("span");
      badge.className = `result-chip ${resultColorClass(result.color)}`;
      badge.textContent = `${result.number}`;
      recentResults.append(badge);
    });
  }

  function renderSpectators() {
    Nightfall.renderSpectatorList(spectatorPanel, spectators(), user.id);
  }

  function renderResultSummary() {
    resultSummary.innerHTML = "";
    const items = rouletteState().resultSummary || [];

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Round payouts appear here after each automatic spin.";
      resultSummary.append(empty);
      return;
    }

    items.forEach((entry) => {
      const row = document.createElement("article");
      row.className = `bet-row roulette-result-row is-${entry.outcome}${entry.userId === user.id && entry.net > 0 ? " is-win-highlight" : ""}${entry.userId === user.id && entry.net < 0 ? " is-loss-muted" : ""}`;
      row.innerHTML = `
        <div>
          <strong>${entry.userId === user.id ? `${entry.username} (You)` : entry.username}</strong>
          <p>Bet ${Nightfall.formatCredits(entry.totalBet)} - Payout ${Nightfall.formatCredits(entry.payout)}</p>
        </div>
        <div class="bet-row-right">
          <strong data-roulette-net="${entry.userId === user.id ? "local" : "other"}">${Nightfall.formatCredits(entry.net)}</strong>
          <p>${entry.outcome}</p>
        </div>
      `;
      resultSummary.append(row);
    });
  }

  function yourResultEntry() {
    const items = rouletteState().resultSummary || [];
    return items.find((entry) => entry.userId === user.id) || null;
  }

  function maybeCelebrateWin() {
    const state = rouletteState();
    const lastResult = state.lastResult;
    const yourResult = yourResultEntry();

    if (state.phase !== "result" || !lastResult || !yourResult) {
      return;
    }

    const resultKey = `${state.phaseEndsAt}:${lastResult.number}:${yourResult.net}`;

    if (lastCelebratedWinKey === resultKey) {
      return;
    }

    lastCelebratedWinKey = resultKey;

    if (Number(yourResult.net) > 0) {
      Nightfall.playUiCue("hand-win");
      if (window.NightfallCelebrations) {
        NightfallCelebrations.celebrateWin({
          amount: yourResult.net,
          anchor: winningBanner,
          label: `+${Nightfall.formatCredits(yourResult.net)}`,
          game: "roulette"
        });
      }
      const netReadout = resultSummary.querySelector('[data-roulette-net="local"]');
      if (window.NightfallCelebrations && netReadout) {
        NightfallCelebrations.animateCountUp({
          target: netReadout,
          from: 0,
          to: yourResult.net,
          duration: 900,
          format: (value) => Nightfall.formatCredits(Math.round(value))
        });
      }
      Nightfall.showToast(
        `You won ${Nightfall.formatCredits(yourResult.net)} on ${lastResult.number}.`,
        "success"
      );
      return;
    }

    if (Number(yourResult.net) < 0) {
      Nightfall.playUiCue("hand-lose");
    }
  }

  function renderBetSummary() {
    pendingBets.innerHTML = "";
    const placements = yourPlacements();

    if (!placements.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No chips placed yet. Drag a chip onto the board.";
      pendingBets.append(empty);
      return;
    }

    const total = document.createElement("div");
    total.className = "roulette-bet-total";
    total.innerHTML = `
      <span>Total on felt</span>
      <strong>${Nightfall.formatCredits(yourPlacementTotal())}</strong>
    `;
    pendingBets.append(total);

    placements.forEach((placement) => {
      const row = document.createElement("article");
      row.className = `bet-row roulette-bet-row${placement.locked ? " is-locked" : ""}`;
      row.innerHTML = `
        <div>
          <strong>${placement.zoneLabel}</strong>
          <p>${placement.zoneType} - ${placement.locked ? "locked" : "open"}</p>
        </div>
        <div class="bet-row-right">
          <strong>${Nightfall.formatCredits(placement.amount)}</strong>
          <p>${placement.locked ? "ready" : "move/remove"}</p>
        </div>
      `;
      pendingBets.append(row);
    });
  }

  function renderBoardChips() {
    zoneElements.forEach(({ element, chipLayer }) => {
      chipLayer.innerHTML = "";
      element.classList.remove("is-populated", "is-owned", "is-locked-zone");
    });

    const placements = rouletteState().placements || [];
    const countsByZone = new Map();

    placements.forEach((placement) => {
      const zone = zoneElements.get(placement.zoneKey);

      if (!zone) {
        return;
      }

      zone.element.classList.add("is-populated");

      if (placement.userId === user.id) {
        zone.element.classList.add("is-owned");
      }

      if (placement.locked) {
        zone.element.classList.add("is-locked-zone");
      }

      const zoneIndex = countsByZone.get(placement.zoneKey) || 0;
      countsByZone.set(placement.zoneKey, zoneIndex + 1);
      const chipX = (zoneIndex % 3) * 11 - 11;
      const chipY = Math.floor(zoneIndex / 3) * 10 - 8;

      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "roulette-board-chip";
      chip.style.setProperty("--stack-index", String(zoneIndex));
      chip.style.setProperty("--chip-x", `${chipX}px`);
      chip.style.setProperty("--chip-y", `${chipY}px`);
      chip.title = `${placement.username} - ${placement.zoneLabel} - ${Nightfall.formatCredits(placement.amount)}`;

      if (placement.userId === user.id) {
        chip.classList.add("is-mine");
      }

      if (placement.locked) {
        chip.classList.add("is-locked");
      }

      const ownerMark = placement.userId === user.id
        ? "You"
        : placement.username.slice(0, 2).toUpperCase();
      chip.innerHTML = `
        <span>${placement.amount}</span>
        <small>${ownerMark}</small>
      `;

      if (placement.userId === user.id && !placement.locked && canEdit()) {
        chip.draggable = true;
        chip.addEventListener("dragstart", (event) => {
          Nightfall.playUiCue("chip-pickup");
          event.dataTransfer.setData("text/plain", JSON.stringify({
            source: "placement",
            placementId: placement.placementId
          }));
        });
        chip.addEventListener("click", () => {
          if (!socket) {
            return;
          }

          socket.emit("roulette:remove-chip", {
            placementId: placement.placementId
          });
        });
      } else {
        chip.disabled = true;
      }

      zone.chipLayer.append(chip);
    });
  }

  function renderStatus() {
    const state = rouletteState();
    const me = membership();
    const phase = state.phase || "openBetting";
    const isSeated = Boolean(me && !me.isSpectator);
    const isReady = (state.readyPlayers || []).includes(user.id);
    const lastResult = state.lastResult;
    const isSpinFocus = phase === "spinning" || phase === "result";
    const isResultFocus = phase === "result";

    chipValues = snapshot.room.chipValues?.length ? snapshot.room.chipValues : chipValues;
    renderChipTray();
    roomName.textContent = snapshot.room.name;
    roomMeta.textContent = `${snapshot.room.isPrivate ? "Private" : "Public"} ${snapshot.room.tierName} roulette table · ${Nightfall.formatCredits(snapshot.room.minBet)} minimum chip · ${Nightfall.formatCredits(snapshot.room.maxBet)} round max · ${snapshot.spectatorCount || 0} watching · Fake credits only`;
    renderPrivateCode();
    renderSeatGrid();
    renderRecentResults();
    renderResultSummary();
    renderBetSummary();
    renderBoardChips();
    Nightfall.renderActivity(activityFeed, snapshot.activity || []);
    renderSpectators();

    bettingState.textContent = phaseLabel(phase);
    bettingState.parentElement.classList.toggle("is-open", phase === "openBetting");
    bettingState.parentElement.classList.toggle("is-closed", phase !== "openBetting");
    stagePanel.classList.toggle("is-spin-focus", isSpinFocus);
    stagePanel.classList.toggle("is-result-focus", isResultFocus);
    wheelPanel.classList.toggle("is-spin-focus", isSpinFocus);
    wheelPanel.classList.toggle("is-result-focus", isResultFocus);
    wheelPhaseCopy.textContent = phaseCopy(phase, isReady);

    if (lastResult) {
      lastNumber.textContent = String(lastResult.number);
      lastColor.textContent = lastResult.color;
      wheelNumber.textContent = String(lastResult.number);
      wheelCopy.textContent = `${lastResult.color} result`;
      wheel.dataset.resultColor = lastResult.color;
      winningBannerNumber.textContent = String(lastResult.number);
      winningBannerColor.textContent = lastResult.color;
    } else {
      lastNumber.textContent = "--";
      lastColor.textContent = "waiting";
      wheelNumber.textContent = "--";
      wheelCopy.textContent = "waiting";
      wheel.dataset.resultColor = "waiting";
      winningBannerNumber.textContent = "--";
      winningBannerColor.textContent = "waiting";
    }

    wheel.classList.toggle("is-spinning", phase === "spinning");
    winningBanner.hidden = !isResultFocus;

    if (phase !== "spinning") {
      Nightfall.playUiCue("roulette-spin-stop");
    }

    if (!isSeated) {
      statusLine.textContent = "Watching table. Take a seat to place fake-credit chips before the spin.";
    } else if (phase === "openBetting" && isReady) {
      statusLine.textContent = Nightfall.statusCopy("roulette", "bets_locked");
    } else if (phase === "openBetting") {
      statusLine.textContent = Nightfall.statusCopy("roulette", "place_bets");
    } else if (phase === "locked") {
      statusLine.textContent = Nightfall.statusCopy("roulette", "bets_closed");
    } else if (phase === "spinning") {
      statusLine.textContent = Nightfall.statusCopy("roulette", "ball_in_motion");
    } else if (phase === "result") {
      statusLine.textContent = Nightfall.statusCopy("roulette", "result_paid");
    } else {
      statusLine.textContent = Nightfall.statusCopy("roulette", "new_round");
    }

    readyButton.disabled = !isSeated || phase !== "openBetting" || isReady || !yourUnlockedPlacements().length;
    readyButton.textContent = isReady ? "Ready Locked" : "Ready";
    clearButton.disabled = !isSeated || phase !== "openBetting" || isReady || !yourUnlockedPlacements().length;
    unseatButton.disabled = !isSeated || phase !== "openBetting" || isReady;

    setHoveredZone(hoveredZone);
    maybeCelebrateWin();
    queueWheelLayoutSync();
  }

  function updateCountdown() {
    const state = rouletteState();
    const endsAt = state.phaseEndsAt;

    if (!Number.isFinite(endsAt)) {
      countdown.textContent = "--";
      return;
    }

    const remaining = Math.max(0, endsAt - Date.now());

    if (state.phase === "spinning") {
      countdown.textContent = `spin ${(remaining / 1000).toFixed(1)}s`;
      return;
    }

    if (state.phase === "result") {
      countdown.textContent = `show ${(remaining / 1000).toFixed(1)}s`;
      return;
    }

    if (state.phase === "locked") {
      countdown.textContent = `lock ${(remaining / 1000).toFixed(1)}s`;
      return;
    }

    countdown.textContent = `${(remaining / 1000).toFixed(1)}s`;
  }

  function startTicker() {
    window.clearInterval(ticker);
    updateCountdown();
    ticker = window.setInterval(updateCountdown, 120);
  }

  const initial = await Nightfall.api(`/api/rooms/${roomId}?code=${encodeURIComponent(roomCode)}`).catch((error) => {
    Nightfall.showToast(error.message, "error");
    window.location.href = "/lobby.html";
    return null;
  });

  if (!initial) {
    return;
  }

  buildBoard();
  renderChipTray();

  snapshot = {
    room: initial.room,
    players: initial.players,
    spectators: initial.spectators || initial.players.filter((player) => player.isSpectator),
    activity: initial.activities,
    spectatorCount: initial.spectatorCount || (initial.spectators || []).length,
    gameState: initial.room.currentState || {}
  };

  renderStatus();
  Nightfall.playUiCue("lobby-join");
  startTicker();

  socket = io();

  socket.on("room:snapshot", (nextSnapshot) => {
    if (nextSnapshot.room.id !== roomId) {
      return;
    }

    snapshot = nextSnapshot;
    Nightfall.renderCurrentUser({
      ...user,
      credits: snapshot.players.find((player) => player.userId === user.id)?.credits ?? user.credits
    });
    renderStatus();
    startTicker();

    if (pendingSeatRequest && isSeatedPlayer()) {
      pendingSeatRequest = false;

      if (pendingPlacement && canEdit()) {
        socket.emit("roulette:place-chip", pendingPlacement);
        pendingPlacement = null;
      }
    }
  });

  socket.on("room:error", (payload) => {
    pendingSeatRequest = false;

    if (!canAttemptPlacement()) {
      pendingPlacement = null;
    }

    Nightfall.showToast(payload.message, "error");
  });

  socket.on("roulette:spin-started", () => {
    wheel.classList.add("is-spinning");
    stagePanel.classList.add("is-spin-focus");
    wheelPanel.classList.add("is-spin-focus");
    Nightfall.playUiCue("roulette-spin");
  });

  socket.on("roulette:placement-updated", (payload) => {
    if (payload?.cue) {
      Nightfall.playUiCue(payload.cue);
    }

    if (payload?.message) {
      chipHint.textContent = payload.message;
    }
  });

  socket.emit("room:join", {
    roomId,
    roomCode
  });

  leaveButton.addEventListener("click", () => {
    socket.emit("room:leave");
    socket.disconnect();
    window.location.href = "/dashboard.html";
  });

  unseatButton.addEventListener("click", () => {
    socket.emit("room:unseat");
  });

  clearButton.addEventListener("click", () => {
    socket.emit("roulette:clear-chips");
  });

  readyButton.addEventListener("click", () => {
    Nightfall.playUiCue("bet-confirm");
    socket.emit("roulette:ready");
  });

  if (roomCodeToggle) {
    roomCodeToggle.addEventListener("click", () => {
      roomCodeVisible = !roomCodeVisible;
      renderPrivateCode();
    });
  }
});
