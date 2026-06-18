const express = require("express");
const bcrypt = require("bcryptjs");
const { loadConfig } = require("../config");
const repository = require("../database/repository");
const { disconnectUserSockets } = require("../sockets/socketRegistry");
const {
  sanitizeUsername,
  validatePassword,
  validateUsername
} = require("../utils/validation");

const router = express.Router();
const config = loadConfig();

function getRequestIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const raw = forwarded || req.socket?.remoteAddress || "";
  return raw.replace(/^::ffff:/, "");
}

function buildSessionUser(profile) {
  return {
    id: profile.id,
    username: profile.username,
    credits: profile.credits,
    lastDailyReward: profile.lastDailyReward,
    avatarKey: profile.avatarKey,
    avatarMode: profile.avatarMode,
    avatarUrl: profile.avatarUrl,
    titleKey: profile.titleKey,
    titleLabel: profile.titleLabel,
    themeKey: profile.themeKey,
    announcerEnabled: profile.announcerEnabled,
    ambientEnabled: profile.ambientEnabled,
    bigWinIntensity: profile.bigWinIntensity,
    currentRank: profile.currentRank
  };
}

function stampPlayerSession(req, user) {
  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.lastActivityAt = Date.now();
}

function clearSessionCookie(res) {
  res.clearCookie(config.sessionCookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction
  });
}

router.post("/register", async (req, res) => {
  try {
    const ipAddress = getRequestIp(req);
    const ipBanned = await repository.isIpBanned(ipAddress);

    if (ipBanned) {
      return res.status(403).json({
        error: "Access from this IP has been blocked in the Nightfall Casino school project."
      });
    }

    const username = sanitizeUsername(req.body.username);
    const password = req.body.password;

    if (!validateUsername(username)) {
      return res.status(400).json({
        error: "Username must be 3-18 characters and use only letters, numbers, or underscores."
      });
    }

    if (!validatePassword(password)) {
      return res.status(400).json({
        error: "Password must be at least 6 characters."
      });
    }

    const existing = await repository.findUserByUsername(username);

    if (existing) {
      return res.status(409).json({
        error: "That username is already taken."
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await repository.createUser(username, passwordHash);
    const profile = await repository.getUserProfile(user.id);

    await repository.updateUserLastLogin(user.id, ipAddress);

    stampPlayerSession(req, user);

    return res.status(201).json({
      message: "Account created. Welcome to Nightfall Casino.",
      user: buildSessionUser(profile)
    });
  } catch (error) {
    return res.status(500).json({
      error: "Registration failed."
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const ipAddress = getRequestIp(req);
    const ipBanned = await repository.isIpBanned(ipAddress);

    if (ipBanned) {
      return res.status(403).json({
        error: "Access from this IP has been blocked in the Nightfall Casino school project."
      });
    }

    const username = sanitizeUsername(req.body.username);
    const password = req.body.password;
    const user = await repository.findUserByUsername(username);

    if (!user) {
      return res.status(401).json({
        error: "Invalid username or password."
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({
        error: "Invalid username or password."
      });
    }

    const profile = await repository.getUserProfile(user.id);
    const adminInfo = await repository.getUserAdminInfo(user.id);

    if (adminInfo?.isBanned) {
      return res.status(403).json({
        error: "This account has been banned in the Nightfall Casino school project."
      });
    }

    await repository.updateUserLastLogin(user.id, ipAddress);
    stampPlayerSession(req, user);

    return res.json({
      message: "Logged in.",
      user: buildSessionUser(profile)
    });
  } catch (error) {
    return res.status(500).json({
      error: "Login failed."
    });
  }
});

router.post("/logout", async (req, res) => {
  const userId = req.session?.userId || null;

  if (userId) {
    await disconnectUserSockets(userId);
  }

  const finalizeLogout = () => {
    clearSessionCookie(res);
    res.json({
      message: "Logged out."
    });
  };

  if (!req.session) {
    finalizeLogout();
    return;
  }

  req.session.destroy(finalizeLogout);
});

router.post("/presence-close", async (req, res) => {
  const userId = req.session?.userId || null;

  if (userId) {
    await disconnectUserSockets(userId);
  }

  res.json({
    ok: true
  });
});

router.get("/me", async (req, res) => {
  if (!req.session?.userId) {
    return res.status(401).json({
      error: "Not logged in."
    });
  }

  const profile = await repository.getUserProfile(req.session.userId);
  const adminInfo = await repository.getUserAdminInfo(req.session.userId);

  if (!profile) {
    return res.status(401).json({
      error: "Session expired."
    });
  }

  if (adminInfo?.isBanned) {
    return res.status(403).json({
      error: "This account has been banned in the Nightfall Casino school project."
    });
  }

  return res.json({
    user: buildSessionUser(profile)
  });
});

module.exports = router;
