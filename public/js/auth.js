document.addEventListener("DOMContentLoaded", async () => {
  const form = document.querySelector("[data-auth-form]");
  const authShell = document.querySelector("[data-auth-shell]");
  const tabs = Array.from(document.querySelectorAll("[data-auth-tab]"));
  const modeTriggers = Array.from(document.querySelectorAll("[data-auth-mode-trigger]"));
  const intro = document.querySelector("[data-auth-intro]");
  const eyebrow = document.querySelector("[data-auth-eyebrow]");
  const title = document.querySelector("[data-auth-title]");
  const submitButton = document.querySelector("[data-auth-submit]");
  const switchCopy = document.querySelector("[data-auth-switch-copy]");
  const noteEyebrow = document.querySelector("[data-auth-note-eyebrow]");
  const noteTitle = document.querySelector("[data-auth-note-title]");
  const noteCopy = document.querySelector("[data-auth-note-copy]");
  const authPanel = document.getElementById("auth-panel");
  const sessionNotice = Nightfall.consumeSessionNotice();
  const modeCatalog = {
    login: {
      eyebrow: "Account Access",
      title: "Enter the floor",
      intro: "Use your Nightfall profile to enter the fake-credit casino floor.",
      submit: "Log In",
      switchCopy: "Need a profile?",
      switchAction: "Create one here",
      switchTarget: "register",
      noteEyebrow: "Demo Users",
      noteTitle: "Quick access",
      noteCopy: "<strong>houseguest</strong> / <strong>nightfall123</strong><br><strong>pitboss</strong> / <strong>nightfall123</strong>",
      passwordAutocomplete: "current-password"
    },
    register: {
      eyebrow: "New Player",
      title: "Open a fake-money profile",
      intro: "Create a Nightfall account and start with 2,000 fake classroom credits.",
      submit: "Create Account",
      switchCopy: "Already registered?",
      switchAction: "Log in here",
      switchTarget: "login",
      noteEyebrow: "Starting Stack",
      noteTitle: "New account rules",
      noteCopy: "Usernames use letters, numbers, and underscores.<br>Passwords need at least 6 characters.<br>Every new profile starts with <strong>2,000 fake credits</strong>.",
      passwordAutocomplete: "new-password"
    }
  };

  if (!form) {
    return;
  }

  function setMode(nextMode) {
    const resolvedMode = modeCatalog[nextMode] ? nextMode : "login";
    const config = modeCatalog[resolvedMode];
    const passwordInput = form.querySelector('input[name="password"]');

    form.setAttribute("data-mode", resolvedMode);

    if (authShell) {
      authShell.setAttribute("data-auth-active-mode", resolvedMode);
    }

    if (eyebrow) {
      eyebrow.textContent = config.eyebrow;
    }

    if (title) {
      title.textContent = config.title;
    }

    if (intro) {
      intro.textContent = config.intro;
    }

    if (submitButton) {
      submitButton.textContent = config.submit;
    }

    if (switchCopy) {
      switchCopy.textContent = config.switchCopy;
    }

    if (noteEyebrow) {
      noteEyebrow.textContent = config.noteEyebrow;
    }

    if (noteTitle) {
      noteTitle.textContent = config.noteTitle;
    }

    if (noteCopy) {
      noteCopy.innerHTML = config.noteCopy;
    }

    if (passwordInput) {
      passwordInput.setAttribute("autocomplete", config.passwordAutocomplete);
    }

    tabs.forEach((tab) => {
      const isActive = tab.getAttribute("data-auth-target-mode") === resolvedMode;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-selected", isActive ? "true" : "false");

      if (isActive) {
        tab.setAttribute("tabindex", "0");
      } else {
        tab.setAttribute("tabindex", "-1");
      }
    });

    if (authPanel) {
      authPanel.setAttribute("aria-labelledby", resolvedMode === "register" ? "auth-tab-register" : "auth-tab-login");
    }

    modeTriggers.forEach((trigger) => {
      const targetMode = trigger.getAttribute("data-auth-target-mode");

      if (!targetMode) {
        return;
      }

      if (trigger.classList.contains("welcome-auth-switch")) {
        trigger.textContent = config.switchAction;
        trigger.setAttribute("data-auth-target-mode", config.switchTarget);
      }
    });
  }

  if (sessionNotice?.message) {
    Nightfall.showToast(sessionNotice.message, sessionNotice.reason === "expired" ? "error" : "info");
  } else if (Nightfall.query("reason") === "expired") {
    Nightfall.showToast("Your Nightfall session expired. Log in again to continue.", "error");
  }

  await Nightfall.bootPage({
    guestOnly: true,
    loadingCopy: "Checking if a player session is already open."
  });

  setMode(Nightfall.query("mode") === "register" ? "register" : (form.getAttribute("data-mode") || "login"));

  modeTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      setMode(trigger.getAttribute("data-auth-target-mode"));
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const mode = form.getAttribute("data-mode");
    const body = {
      username: String(formData.get("username") || ""),
      password: String(formData.get("password") || "")
    };

    try {
      Nightfall.setLoading(true, mode === "login" ? "Entering the floor..." : "Opening your fake-credit profile...");
      const payload = await Nightfall.api(`/api/auth/${mode}`, {
        method: "POST",
        body
      });

      Nightfall.showToast(payload.message, "success");
      window.location.href = "/dashboard.html";
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    } finally {
      Nightfall.setLoading(false);
    }
  });
});
