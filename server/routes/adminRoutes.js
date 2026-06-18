const express = require("express");
const { loadConfig } = require("../config");
const repository = require("../database/repository");
const { requireAdmin } = require("../utils/authMiddleware");

const router = express.Router();
const config = loadConfig();

function getRequestIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const raw = forwarded || req.socket?.remoteAddress || "";
  return raw.replace(/^::ffff:/, "");
}

function parseAmount(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return Math.floor(parsed);
}

router.post("/login", async (req, res) => {
  const password = String((req.body && req.body.password) || "");

  if (!password || password !== config.adminPanelPassword) {
    return res.status(401).json({
      error: "Invalid admin password."
    });
  }

  req.session.adminAuthed = true;
  req.session.adminAuthedAt = Date.now();
  req.session.adminIp = getRequestIp(req);

  await repository.logAdminAction({
    actionType: "admin_login",
    targetIp: req.session.adminIp
  });

  return req.session.save((err) => {
    if (err) {
      return res.status(500).json({
        error: "Failed to save admin session."
      });
    }

    return res.json({
      message: "Admin login successful."
    });
  });
});

router.post("/logout", requireAdmin, async (req, res) => {
  const ip = req.session.adminIp || getRequestIp(req);
  req.session.adminAuthed = false;
  req.session.adminAuthedAt = null;

  await repository.logAdminAction({
    actionType: "admin_logout",
    targetIp: ip
  });

  return req.session.save((err) => {
    if (err) {
      return res.status(500).json({
        error: "Failed to clear admin session."
      });
    }

    return res.json({
      message: "Admin logged out."
    });
  });
});

router.get("/session", (req, res) => {
  res.json({
    isAdmin: Boolean(req.session?.adminAuthed)
  });
});

router.get("/stats", requireAdmin, async (_req, res) => {
  const stats = await repository.getAdminStats();
  res.json({ stats });
});

router.get("/logs", requireAdmin, async (req, res) => {
  const limit = parseAmount(req.query.limit) || 60;
  const logs = await repository.listAdminLogs(Math.min(limit, 200));
  res.json({ logs });
});

router.get("/users/search", requireAdmin, async (req, res) => {
  const query = String(req.query.q || "").trim();
  const users = await repository.searchUsers(query);
  res.json({ users });
});

router.get("/users/:id", requireAdmin, async (req, res) => {
  const userId = parseAmount(req.params.id);

  if (!userId) {
    return res.status(400).json({ error: "Invalid user id." });
  }

  const user = await repository.getUserAdminInfo(userId);

  if (!user) {
    return res.status(404).json({ error: "User not found." });
  }

  const stats = await repository.getUserStats(userId);

  return res.json({ user, stats });
});

router.post("/users/:id/credits", requireAdmin, async (req, res) => {
  const userId = parseAmount(req.params.id);
  const amount = parseAmount(req.body?.amount);
  const mode = String(req.body?.mode || "");
  const reason = String(req.body?.reason || "").trim();

  if (!userId || !amount || amount <= 0) {
    return res.status(400).json({ error: "Invalid credit amount." });
  }

  if (mode !== "add" && mode !== "remove") {
    return res.status(400).json({ error: "Invalid credit mode." });
  }

  const delta = mode === "add" ? amount : -amount;
  const result = await repository.adjustCreditsSafe(userId, delta);

  if (!result.ok) {
    return res.status(400).json({ error: result.reason || "Credit update failed." });
  }

  await repository.logAdminAction({
    actionType: mode === "add" ? "credit_add" : "credit_remove",
    targetUserId: userId,
    amount,
    reason
  });

  const user = await repository.getUserAdminInfo(userId);
  return res.json({
    message: "Credits updated.",
    user
  });
});

router.post("/users/:id/ban", requireAdmin, async (req, res) => {
  const userId = parseAmount(req.params.id);
  const reason = String(req.body?.reason || "").trim();

  if (!userId) {
    return res.status(400).json({ error: "Invalid user id." });
  }

  await repository.setUserBanStatus(userId, true, reason || "Banned by admin", "admin");
  await repository.logAdminAction({
    actionType: "user_ban",
    targetUserId: userId,
    reason
  });

  const user = await repository.getUserAdminInfo(userId);
  return res.json({ message: "User banned.", user });
});

router.post("/users/:id/unban", requireAdmin, async (req, res) => {
  const userId = parseAmount(req.params.id);

  if (!userId) {
    return res.status(400).json({ error: "Invalid user id." });
  }

  await repository.setUserBanStatus(userId, false, null, null);
  await repository.logAdminAction({
    actionType: "user_unban",
    targetUserId: userId
  });

  const user = await repository.getUserAdminInfo(userId);
  return res.json({ message: "User unbanned.", user });
});

router.get("/ip-bans", requireAdmin, async (_req, res) => {
  const bans = await repository.listIpBans();
  res.json({ bans });
});

router.post("/ip-bans", requireAdmin, async (req, res) => {
  const ipAddress = String(req.body?.ip || "").trim();
  const reason = String(req.body?.reason || "").trim();

  if (!ipAddress) {
    return res.status(400).json({ error: "Invalid IP address." });
  }

  await repository.addIpBan(ipAddress, reason || "Blocked by admin");
  await repository.logAdminAction({
    actionType: "ip_ban",
    targetIp: ipAddress,
    reason
  });

  const bans = await repository.listIpBans();
  res.json({ message: "IP banned.", bans });
});

router.delete("/ip-bans/:id", requireAdmin, async (req, res) => {
  const banId = parseAmount(req.params.id);

  if (!banId) {
    return res.status(400).json({ error: "Invalid ban id." });
  }

  const removed = await repository.removeIpBan(banId);

  if (!removed) {
    return res.status(404).json({ error: "IP ban not found." });
  }

  await repository.logAdminAction({
    actionType: "ip_unban",
    targetIp: String(req.body?.ip || "").trim() || null
  });

  const bans = await repository.listIpBans();
  res.json({ message: "IP unbanned.", bans });
});

module.exports = router;
