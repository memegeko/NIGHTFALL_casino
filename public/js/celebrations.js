const NightfallCelebrations = (() => {
  const COLORS = ["#f3d487", "#d39b5f", "#f5f2eb", "#b16545", "#8f3d3d"];
  const state = {
    layer: null,
    timers: new Set(),
    countUps: new WeakMap()
  };

  function presentationIntensity() {
    const configured = document.documentElement.getAttribute("data-nightfall-win-intensity");

    if (configured === "subtle" || configured === "dramatic") {
      return configured;
    }

    return "premium";
  }

  function ensureLayer() {
    if (state.layer) {
      return state.layer;
    }

    const layer = document.createElement("div");
    layer.className = "nightfall-celebration-layer";
    document.body.append(layer);
    state.layer = layer;
    return layer;
  }

  function rememberTimer(timerId) {
    state.timers.add(timerId);
    return timerId;
  }

  function clearTimer(timerId) {
    window.clearTimeout(timerId);
    state.timers.delete(timerId);
  }

  function clearAll() {
    state.timers.forEach((timerId) => window.clearTimeout(timerId));
    state.timers.clear();

    if (state.layer) {
      state.layer.innerHTML = "";
    }

    document.querySelectorAll(".is-nightfall-celebrating").forEach((node) => {
      node.classList.remove("is-nightfall-celebrating", "is-celebration-win-small", "is-celebration-win-medium", "is-celebration-win-big");
    });
  }

  function celebrationIntensity(amount, intensity) {
    const presentation = presentationIntensity();

    if (intensity) {
      return intensity;
    }

    const value = Number(amount) || 0;

    if (presentation === "subtle") {
      if (value >= 1400) {
        return "big";
      }

      if (value >= 500) {
        return "medium";
      }

      return "small";
    }

    if (presentation === "dramatic") {
      if (value >= 700) {
        return "big";
      }

      if (value >= 180) {
        return "medium";
      }

      return "small";
    }

    if (value >= 1000) {
      return "big";
    }

    if (value >= 300) {
      return "medium";
    }

    return "small";
  }

  function anchorRect(anchor) {
    if (!anchor || typeof anchor.getBoundingClientRect !== "function") {
      return {
        left: window.innerWidth / 2,
        top: window.innerHeight / 2,
        width: 0,
        height: 0
      };
    }

    return anchor.getBoundingClientRect();
  }

  function animateCountUp({ target, from = 0, to = 0, duration = 900, format = (value) => String(Math.round(value)) }) {
    if (!target) {
      return;
    }

    const existing = state.countUps.get(target);

    if (existing) {
      window.cancelAnimationFrame(existing);
    }

    const startValue = Number(from) || 0;
    const endValue = Number(to) || 0;
    const startedAt = performance.now();

    function tick(now) {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = startValue + ((endValue - startValue) * eased);
      target.textContent = format(value);

      if (progress < 1) {
        const frameId = window.requestAnimationFrame(tick);
        state.countUps.set(target, frameId);
        return;
      }

      target.textContent = format(endValue);
      state.countUps.delete(target);
    }

    const frameId = window.requestAnimationFrame(tick);
    state.countUps.set(target, frameId);
  }

  function celebrateWin({ amount = 0, anchor = null, label = "", intensity = null, game = "table" } = {}) {
    const layer = ensureLayer();
    const variant = celebrationIntensity(amount, intensity);
    const rect = anchorRect(anchor);
    const centerX = rect.left + (rect.width / 2);
    const centerY = rect.top + (rect.height / 2);
    const presentation = presentationIntensity();
    const confettiCount = variant === "big"
      ? (presentation === "dramatic" ? 56 : 40)
      : variant === "medium"
        ? (presentation === "subtle" ? 18 : 28)
        : (presentation === "subtle" ? 10 : 18);
    const pill = document.createElement("div");
    const glow = document.createElement("div");
    const amountValue = Math.max(0, Math.round(Number(amount) || 0));
    const labelText = label || `+${amountValue} cr`;
    const countNode = document.createElement("strong");
    const subline = document.createElement("small");

    pill.className = `nightfall-win-pill is-${variant}`;
    pill.innerHTML = `<span class="nightfall-win-pill-label">${variant === "big" ? "Big Win" : variant === "medium" ? "Win" : "Hit"}</span>`;
    pill.style.left = `${centerX}px`;
    pill.style.top = `${Math.max(60, centerY - 10)}px`;
    countNode.className = "nightfall-win-pill-amount";
    countNode.textContent = labelText;
    subline.className = "nightfall-win-pill-copy";
    subline.textContent = variant === "big"
      ? "The table pauses for your result."
      : variant === "medium"
        ? "Clean fake-credit payout."
        : "Nice fake-credit return.";
    pill.append(countNode, subline);
    layer.append(pill);

    glow.className = `nightfall-win-glow is-${variant} game-${game}`;
    glow.style.left = `${centerX}px`;
    glow.style.top = `${centerY}px`;
    layer.append(glow);

    if (amountValue > 0) {
      animateCountUp({
        target: countNode,
        from: 0,
        to: amountValue,
        duration: variant === "big" ? 1250 : variant === "medium" ? 980 : 780,
        format: (value) => `+${Math.round(value).toLocaleString()} cr`
      });
    }

    if (anchor?.classList) {
      anchor.classList.add("is-nightfall-celebrating", `is-celebration-win-${variant}`);
      rememberTimer(window.setTimeout(() => {
        anchor.classList.remove("is-nightfall-celebrating", "is-celebration-win-small", "is-celebration-win-medium", "is-celebration-win-big");
      }, 1800));
    }

    for (let index = 0; index < confettiCount; index += 1) {
      const piece = document.createElement("span");
      const angle = (Math.PI * 2 * index) / confettiCount;
      const spread = variant === "big" ? 320 : variant === "medium" ? 250 : 180;
      const distance = spread * (0.55 + (Math.random() * 0.45));
      const fallX = Math.cos(angle) * distance;
      const fallY = 140 + (Math.random() * 200);
      const delay = Math.round(Math.random() * 140);
      const duration = Math.round(1200 + (Math.random() * 850));
      const size = Math.round(8 + (Math.random() * 7));

      piece.className = `nightfall-confetti-piece${index % 4 === 0 ? " is-round" : ""}`;
      piece.style.left = `${centerX}px`;
      piece.style.top = `${centerY - 18}px`;
      piece.style.setProperty("--confetti-x", `${fallX}px`);
      piece.style.setProperty("--confetti-y", `${fallY}px`);
      piece.style.setProperty("--confetti-delay", `${delay}ms`);
      piece.style.setProperty("--confetti-duration", `${duration}ms`);
      piece.style.setProperty("--confetti-size", `${size}px`);
      piece.style.setProperty("--confetti-color", COLORS[index % COLORS.length]);
      layer.append(piece);
    }

    if (variant !== "small") {
      const chipBursts = variant === "big" ? 10 : 6;

      for (let index = 0; index < chipBursts; index += 1) {
        const chip = document.createElement("span");
        const direction = index % 2 === 0 ? -1 : 1;
        const x = direction * (90 + (Math.random() * (variant === "big" ? 170 : 110)));
        const y = 90 + (Math.random() * (variant === "big" ? 210 : 140));
        chip.className = `nightfall-chip-burst is-${variant}`;
        chip.style.left = `${centerX}px`;
        chip.style.top = `${centerY}px`;
        chip.style.setProperty("--chip-burst-x", `${x}px`);
        chip.style.setProperty("--chip-burst-y", `${y}px`);
        chip.style.setProperty("--chip-burst-rotate", `${180 + Math.round(Math.random() * 360)}deg`);
        chip.style.setProperty("--chip-burst-delay", `${Math.round(Math.random() * 120)}ms`);
        layer.append(chip);
      }
    }

    layer.classList.add("is-active");

    rememberTimer(window.setTimeout(() => {
      pill.remove();
      glow.remove();
      layer.classList.remove("is-active");
      layer.querySelectorAll(".nightfall-confetti-piece, .nightfall-chip-burst").forEach((node) => node.remove());
    }, 2400));
  }

  return {
    animateCountUp,
    celebrateWin,
    clearAll
  };
})();

window.NightfallCelebrations = NightfallCelebrations;
