const NightfallAudio = (() => {
  const STORAGE_KEY = "nightfall-audio-settings";
  const SESSION_KEY = "nightfall-audio-session";
  const DEFAULT_SETTINGS = {
    master: 0.35,
    music: 0.08,
    sfx: 0.65,
    muted: false
  };
  const MUSIC_TRACK_LEVELS = {
    menu: 0.72,
    table: 0.62,
    tableFallback: 0.62
  };
  const MUSIC_TRACKS = {
    menu: [
      "/audio/music/16. [Spotitrack] Cocktail Lounge - Dick Walter.mp3"
    ],
    table: [
      "/audio/music/29. [Spotitrack] Jazz Lupin - Papik.mp3",
      "/audio/music/15. [Spotitrack] Easy Lovers - Piero Piccioni.mp3"
    ],
    tableFallback: [
      "/audio/music/15. [Spotitrack] Easy Lovers - Piero Piccioni.mp3"
    ]
  };
  const TRACK_ALIASES = {
    dashboard: "menu",
    lobby: "menu",
    menu: "menu",
    blackjack: "table",
    roulette: "table",
    baccarat: "table",
    craps: "table",
    plinko: "table",
    slots: "table",
    table: "table",
    tableFallback: "tableFallback"
  };
  const SFX_TRACKS = {
    bet_confirm: "/audio/sfx/bet_confirm.mp3",
    card_deal_soft: "/audio/sfx/card_deal_soft.mp3",
    card_flip_soft: "/audio/sfx/card_flip_soft.mp3",
    chip_drop_felt: "/audio/sfx/chip_drop_felt.mp3",
    chip_pickup: "/audio/sfx/chip_pickup.mp3",
    dashboard_swipe: "/audio/sfx/dashboard_swipe.mp3",
    dice_roll_table: "/audio/sfx/dice_roll_table.mp3",
    hand_lose: "/audio/sfx/hand_lose.mp3",
    hand_win: "/audio/sfx/hand_win.mp3",
    lobby_join: "/audio/sfx/lobby_join.mp3",
    plinko_land_soft: "/audio/sfx/plinko_land_soft.mp3",
    plinko_peg_tink: "/audio/sfx/plinko_peg_tink.mp3",
    roulette_ball_loop: "/audio/sfx/roulette_ball_loop.mp3",
    salon_tie_stinger: "/audio/sfx/salon_tie_stinger.mp3",
    turn_indicator: "/audio/sfx/turn_indicator.mp3",
    ui_click_soft: "/audio/sfx/ui_click_soft.mp3",
    ui_confirm: "/audio/sfx/ui_confirm.mp3",
    ui_error: "/audio/sfx/ui_error.mp3",
    ui_hover_soft: "/audio/sfx/ui_hover_soft.mp3"
  };
  const SFX_LEVELS = {
    bet_confirm: 0.88,
    card_deal_soft: 0.52,
    card_flip_soft: 0.58,
    chip_drop_felt: 0.76,
    chip_pickup: 0.65,
    dashboard_swipe: 0.72,
    dice_roll_table: 0.8,
    hand_lose: 0.92,
    hand_win: 0.96,
    lobby_join: 0.78,
    plinko_land_soft: 0.68,
    plinko_peg_tink: 0.42,
    roulette_ball_loop: 0.44,
    salon_tie_stinger: 0.72,
    turn_indicator: 0.86,
    ui_click_soft: 0.54,
    ui_confirm: 0.64,
    ui_error: 0.78,
    ui_hover_soft: 0.28
  };

  const state = {
    initialized: false,
    unlocked: false,
    settings: null,
    currentTrack: null,
    currentMusic: null,
    fadeFrame: null,
    pendingTrack: null,
    loops: new Map(),
    sfxActiveCounts: new Map(),
    sfxLastPlayAt: new Map(),
    hoverKey: "",
    ui: null
  };

  function clamp(value, min, max, fallback = min) {
    const numeric = Number(value);

    if (!Number.isFinite(numeric)) {
      return fallback;
    }

    return Math.min(max, Math.max(min, numeric));
  }

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);

      if (!raw) {
        return { ...DEFAULT_SETTINGS };
      }

      const parsed = JSON.parse(raw);
      return {
        master: clamp(parsed.master, 0, 1, DEFAULT_SETTINGS.master),
        music: clamp(parsed.music, 0, 1, DEFAULT_SETTINGS.music),
        sfx: clamp(parsed.sfx, 0, 1, DEFAULT_SETTINGS.sfx),
        muted: Boolean(parsed.muted)
      };
    } catch (error) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
    } catch (error) {
      // Ignore storage failures so audio keeps working.
    }
  }

  function storeSessionState() {
    if (!state.currentMusic || !state.currentTrack) {
      return;
    }

    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        track: state.currentTrack,
        time: Number(state.currentMusic.currentTime) || 0,
        savedAt: Date.now()
      }));
    } catch (error) {
      // Ignore session storage failures.
    }
  }

  function loadSessionState(trackName) {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);

      if (!raw) {
        return null;
      }

      const parsed = JSON.parse(raw);

      if (parsed.track !== trackName || !Number.isFinite(parsed.time)) {
        return null;
      }

      if (Date.now() - (Number(parsed.savedAt) || 0) > 1000 * 60 * 20) {
        return null;
      }

      return {
        time: Math.max(0, Number(parsed.time) || 0)
      };
    } catch (error) {
      return null;
    }
  }

  function encodePath(path) {
    return encodeURI(path).replace(/#/g, "%23");
  }

  function createAudio(path, { loop = false } = {}) {
    const audio = new Audio(encodePath(path));
    audio.preload = "auto";
    audio.loop = loop;
    audio.addEventListener("error", () => {
      console.warn(`Nightfall audio failed to load: ${path}`);
    }, { once: true });
    return audio;
  }

  function effectiveVolume(kind, multiplier = 1) {
    if (state.settings.muted) {
      return 0;
    }

    const base = clamp(state.settings.master, 0, 1, DEFAULT_SETTINGS.master);
    const channel = clamp(state.settings[kind], 0, 1, DEFAULT_SETTINGS[kind]);
    return clamp(base * channel * multiplier, 0, 1, 0);
  }

  function musicTrackLevel(trackName = state.currentTrack) {
    return clamp(MUSIC_TRACK_LEVELS[trackName] ?? 0.7, 0, 1, 0.7);
  }

  function setMusicElementVolume(audio, fadeMultiplier = 1, trackName = state.currentTrack) {
    if (!audio) {
      return;
    }

    audio.volume = effectiveVolume("music", fadeMultiplier * musicTrackLevel(trackName));
  }

  function setSfxElementVolume(audio, levelMultiplier = 1) {
    if (!audio) {
      return;
    }

    audio.volume = effectiveVolume("sfx", levelMultiplier);
  }

  async function attemptPlay(audio, { isMusic = false, trackName = null } = {}) {
    try {
      await audio.play();
      return true;
    } catch (error) {
      if (isMusic) {
        state.pendingTrack = trackName;
      }

      if (error?.name !== "AbortError" && error?.name !== "NotAllowedError") {
        console.warn("Nightfall audio playback failed.", error);
      }

      return false;
    }
  }

  function cancelFade() {
    if (state.fadeFrame) {
      window.cancelAnimationFrame(state.fadeFrame);
      state.fadeFrame = null;
    }
  }

  function animateFade(duration, step, done) {
    cancelFade();

    const start = performance.now();

    function tick(now) {
      const progress = Math.min(1, (now - start) / duration);
      step(progress);

      if (progress < 1) {
        state.fadeFrame = window.requestAnimationFrame(tick);
        return;
      }

      state.fadeFrame = null;

      if (typeof done === "function") {
        done();
      }
    }

    state.fadeFrame = window.requestAnimationFrame(tick);
  }

  function resolveTrack(trackName) {
    const key = TRACK_ALIASES[trackName] || TRACK_ALIASES.menu;

    return {
      key,
      sources: [...(MUSIC_TRACKS[key] || MUSIC_TRACKS.menu)]
    };
  }

  async function buildMusicElement(trackName) {
    const resolved = resolveTrack(trackName);
    const resumeState = loadSessionState(resolved.key);

    for (const source of resolved.sources) {
      const audio = createAudio(source, { loop: true });
      setMusicElementVolume(audio, 0, resolved.key);

      if (resumeState?.time) {
        audio.addEventListener("loadedmetadata", () => {
          try {
            const maxTime = Math.max(0, (audio.duration || resumeState.time) - 0.35);
            audio.currentTime = Math.min(resumeState.time, maxTime);
          } catch (error) {
            // Ignore seek failures.
          }
        }, { once: true });
      }

      const started = await attemptPlay(audio, {
        isMusic: true,
        trackName: resolved.key
      });

      if (started) {
        return {
          key: resolved.key,
          audio
        };
      }
    }

    return null;
  }

  function refreshVolumes() {
    setMusicElementVolume(state.currentMusic, 1);

    state.loops.forEach((loopState) => {
      setSfxElementVolume(loopState.audio, loopState.multiplier);
    });

    if (state.ui) {
      updateAudioDock();
    }
  }

  async function playMusic(trackName) {
    const resolved = resolveTrack(trackName);

    if (state.currentMusic && state.currentTrack === resolved.key) {
      setMusicElementVolume(state.currentMusic, 1);
      return state.currentMusic;
    }

    const next = await buildMusicElement(trackName);

    if (!next) {
      return null;
    }

    if (state.currentMusic) {
      state.currentMusic.pause();
    }

    state.currentTrack = next.key;
    state.currentMusic = next.audio;
    animateFade(900, (progress) => {
      setMusicElementVolume(next.audio, progress, next.key);
    }, () => {
      setMusicElementVolume(next.audio, 1, next.key);
    });
    return state.currentMusic;
  }

  async function fadeToMusic(trackName) {
    const resolved = resolveTrack(trackName);

    if (state.currentMusic && state.currentTrack === resolved.key) {
      setMusicElementVolume(state.currentMusic, 1);
      return state.currentMusic;
    }

    if (!state.currentMusic) {
      return playMusic(trackName);
    }

    const previous = state.currentMusic;
    const previousTrack = state.currentTrack;
    const next = await buildMusicElement(trackName);

    if (!next) {
      return null;
    }

    state.currentTrack = next.key;
    state.currentMusic = next.audio;

    animateFade(850, (progress) => {
      setMusicElementVolume(previous, 1 - progress, previousTrack);
      setMusicElementVolume(next.audio, progress, next.key);
    }, () => {
      previous.pause();
      setMusicElementVolume(next.audio, 1, next.key);
    });

    return state.currentMusic;
  }

  function stopMusic() {
    if (!state.currentMusic) {
      return;
    }

    const current = state.currentMusic;

    animateFade(350, (progress) => {
      setMusicElementVolume(current, 1 - progress);
    }, () => {
      current.pause();

      if (state.currentMusic === current) {
        state.currentMusic = null;
        state.currentTrack = null;
      }
    });
  }

  function resolveSfxName(name) {
    const aliases = {
      "bet-confirm": "bet_confirm",
      "chip-drop": "chip_drop_felt",
      "chip-pickup": "chip_pickup",
      "dashboard-swipe": "dashboard_swipe",
      "hand-lose": "hand_lose",
      "hand-win": "hand_win",
      "lobby-join": "lobby_join",
      "roulette-ball-loop": "roulette_ball_loop",
      "turn-indicator": "turn_indicator",
      "ui-click": "ui_click_soft",
      "ui-confirm": "ui_confirm",
      "ui-error": "ui_error",
      "ui-hover": "ui_hover_soft"
    };

    return aliases[name] || name;
  }

  function stopSfxLoop(key) {
    const loopState = state.loops.get(key);

    if (!loopState) {
      return;
    }

    state.loops.delete(key);
    loopState.audio.pause();
  }

  function activeCountFor(name) {
    return state.sfxActiveCounts.get(name) || 0;
  }

  function incrementActiveCount(name) {
    state.sfxActiveCounts.set(name, activeCountFor(name) + 1);
  }

  function decrementActiveCount(name) {
    const nextValue = Math.max(0, activeCountFor(name) - 1);

    if (nextValue === 0) {
      state.sfxActiveCounts.delete(name);
      return;
    }

    state.sfxActiveCounts.set(name, nextValue);
  }

  function playSfx(name, options = {}) {
    const sfxName = resolveSfxName(name);
    const source = SFX_TRACKS[sfxName];

    if (!source) {
      return null;
    }

    const multiplier = clamp(
      options.multiplier,
      0,
      2,
      SFX_LEVELS[sfxName] ?? 1
    );
    const cooldownMs = clamp(options.cooldownMs, 0, 3000, 0);
    const maxConcurrent = clamp(options.maxConcurrent, 1, 8, 4);
    const variation = clamp(options.variation, 0, 0.18, 0);
    const lastPlayedAt = state.sfxLastPlayAt.get(sfxName) || 0;

    if (cooldownMs > 0 && Date.now() - lastPlayedAt < cooldownMs) {
      return null;
    }

    if (activeCountFor(sfxName) >= maxConcurrent) {
      return null;
    }

    if (options.loop) {
      const loopKey = String(options.key || sfxName);
      stopSfxLoop(loopKey);

      const audio = createAudio(source, { loop: true });
      setSfxElementVolume(audio, multiplier);
      state.loops.set(loopKey, {
        audio,
        multiplier
      });

      attemptPlay(audio).then((started) => {
        if (!started) {
          state.loops.delete(loopKey);
        }
      });

      return audio;
    }

    const audio = createAudio(source);
    setSfxElementVolume(audio, multiplier);
    audio.playbackRate = clamp(
      1 + ((Math.random() * 2) - 1) * variation,
      0.85,
      1.15,
      1
    );
    state.sfxLastPlayAt.set(sfxName, Date.now());
    incrementActiveCount(sfxName);
    audio.addEventListener("ended", () => {
      decrementActiveCount(sfxName);
    }, { once: true });
    audio.addEventListener("error", () => {
      decrementActiveCount(sfxName);
    }, { once: true });
    attemptPlay(audio);
    return audio;
  }

  function setMasterVolume(value) {
    state.settings.master = clamp(value, 0, 1, DEFAULT_SETTINGS.master);
    saveSettings();
    refreshVolumes();
  }

  function setMusicVolume(value) {
    state.settings.music = clamp(value, 0, 1, DEFAULT_SETTINGS.music);
    saveSettings();
    refreshVolumes();
  }

  function setSfxVolume(value) {
    state.settings.sfx = clamp(value, 0, 1, DEFAULT_SETTINGS.sfx);
    saveSettings();
    refreshVolumes();
  }

  function toggleMute() {
    state.settings.muted = !state.settings.muted;
    saveSettings();
    refreshVolumes();
    return state.settings.muted;
  }

  function updateAudioDock() {
    if (!state.ui) {
      return;
    }

    const { root, muteButton, masterSlider, musicSlider, sfxSlider, masterValue, musicValue, sfxValue } = state.ui;
    root.classList.toggle("is-muted", state.settings.muted);
    muteButton.textContent = state.settings.muted ? "Unmute" : "Mute";
    masterSlider.value = String(Math.round(state.settings.master * 100));
    musicSlider.value = String(Math.round(state.settings.music * 100));
    sfxSlider.value = String(Math.round(state.settings.sfx * 100));
    masterValue.textContent = `${Math.round(state.settings.master * 100)}%`;
    musicValue.textContent = `${Math.round(state.settings.music * 100)}%`;
    sfxValue.textContent = `${Math.round(state.settings.sfx * 100)}%`;
  }

  function audioDockHost() {
    return document.querySelector("[data-audio-dock-host]");
  }

  function buildAudioDock() {
    if (state.ui) {
      const host = audioDockHost() || document.body;

      if (state.ui.root.parentElement !== host) {
        host.append(state.ui.root);
      }

      return;
    }

    if (!document.body) {
      return;
    }

    const root = document.createElement("aside");
    root.className = "audio-dock";
    root.innerHTML = `
      <button class="audio-dock-toggle" type="button" aria-expanded="false">
        Audio
      </button>
      <section class="audio-dock-panel" aria-hidden="true">
        <div class="audio-dock-header">
          <span class="eyebrow">Sound</span>
          <button class="button-ghost compact-button audio-mute-button" type="button">Mute</button>
        </div>
        <label class="audio-slider-row">
          <span>Master</span>
          <input class="audio-slider" data-audio-slider="master" type="range" min="0" max="100" step="1">
          <strong data-audio-value="master">35%</strong>
        </label>
        <label class="audio-slider-row">
          <span>Music</span>
          <input class="audio-slider" data-audio-slider="music" type="range" min="0" max="100" step="1">
          <strong data-audio-value="music">12%</strong>
        </label>
        <label class="audio-slider-row">
          <span>SFX</span>
          <input class="audio-slider" data-audio-slider="sfx" type="range" min="0" max="100" step="1">
          <strong data-audio-value="sfx">65%</strong>
        </label>
      </section>
    `;

    (audioDockHost() || document.body).append(root);

    const toggleButton = root.querySelector(".audio-dock-toggle");
    const panel = root.querySelector(".audio-dock-panel");
    const muteButton = root.querySelector(".audio-mute-button");
    const masterSlider = root.querySelector('[data-audio-slider="master"]');
    const musicSlider = root.querySelector('[data-audio-slider="music"]');
    const sfxSlider = root.querySelector('[data-audio-slider="sfx"]');
    const masterValue = root.querySelector('[data-audio-value="master"]');
    const musicValue = root.querySelector('[data-audio-value="music"]');
    const sfxValue = root.querySelector('[data-audio-value="sfx"]');

    toggleButton.addEventListener("click", () => {
      const nextOpen = !root.classList.contains("is-open");
      root.classList.toggle("is-open", nextOpen);
      toggleButton.setAttribute("aria-expanded", String(nextOpen));
      panel.setAttribute("aria-hidden", String(!nextOpen));
    });

    muteButton.addEventListener("click", () => {
      toggleMute();
    });

    masterSlider.addEventListener("input", (event) => {
      setMasterVolume(Number(event.target.value) / 100);
    });

    musicSlider.addEventListener("input", (event) => {
      setMusicVolume(Number(event.target.value) / 100);
    });

    sfxSlider.addEventListener("input", (event) => {
      setSfxVolume(Number(event.target.value) / 100);
    });

    state.ui = {
      root,
      muteButton,
      masterSlider,
      musicSlider,
      sfxSlider,
      masterValue,
      musicValue,
      sfxValue
    };

    updateAudioDock();
  }

  function unlockAudio() {
    if (state.unlocked) {
      return;
    }

    state.unlocked = true;

    if (state.pendingTrack) {
      const pendingTrack = state.pendingTrack;
      state.pendingTrack = null;
      fadeToMusic(pendingTrack);
    }
  }

  function bindUnlockHandlers() {
    if (document.documentElement.dataset.audioUnlockBound === "true") {
      return;
    }

    document.documentElement.dataset.audioUnlockBound = "true";
    document.addEventListener("pointerdown", unlockAudio, true);
    document.addEventListener("keydown", unlockAudio, true);
    window.addEventListener("pagehide", storeSessionState);
  }

  function initAudio(options = {}) {
    if (!state.initialized) {
      state.settings = loadSettings();
      buildAudioDock();
      bindUnlockHandlers();
      state.initialized = true;
    }

    if (options.trackName || options.scene) {
      fadeToMusic(options.trackName || options.scene);
    }

    return {
      ...state.settings
    };
  }

  return {
    initAudio,
    playSfx,
    playMusic,
    stopMusic,
    fadeToMusic,
    setMasterVolume,
    setMusicVolume,
    setSfxVolume,
    stopSfxLoop,
    toggleMute
  };
})();

window.NightfallAudio = NightfallAudio;
