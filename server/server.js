const path = require("path");
const http = require("http");
const express = require("express");
const session = require("express-session");
const { Server } = require("socket.io");
const { loadConfig } = require("./config");
const { initDatabase } = require("./database/db");
const { seedDatabase } = require("./database/seed");
const repository = require("./database/repository");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const profileRoutes = require("./routes/profileRoutes");
const roomRoutes = require("./routes/roomRoutes");
const leaderboardRoutes = require("./routes/leaderboardRoutes");
const plinkoRoutes = require("./routes/plinkoRoutes");
const slotsRoutes = require("./routes/slotsRoutes");
const luckyWheelRoutes = require("./routes/luckyWheelRoutes");
const videoPokerRoutes = require("./routes/videoPokerRoutes");
const kenoRoutes = require("./routes/kenoRoutes");
const minesRoutes = require("./routes/minesRoutes");
const diceRoutes = require("./routes/diceRoutes");
const crashRoutes = require("./routes/crashRoutes");
const chickenRoutes = require("./routes/chickenRoutes");
const rewardsRoutes = require("./routes/rewardsRoutes");
const { configureSockets } = require("./sockets");
const { disconnectUserSockets } = require("./sockets/socketRegistry");
const config = loadConfig();

function readPortFromArgs(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const part = argv[i];

    if (part === "--port" && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) {
        return parsed;
      }
    }

    if (part.startsWith("--port=")) {
      const parsed = Number(part.slice("--port=".length));
      if (Number.isInteger(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }

  return null;
}

function readPortFromEnv(env) {
  const candidates = [
    env.PORT,
    env.SERVERPORT,
    env.ServerPort,
    env.SERVER_PORT,
    env.MAIN_PORT,
  ];

  for (const value of candidates) {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return null;
}

const argv = process.argv.slice(2);
const PORT = readPortFromArgs(argv) ?? readPortFromEnv(process.env) ?? config.port;
const HOST = process.env.HOST || config.host;

function isPlayerSessionExpired(sessionData) {
  if (!sessionData?.userId) {
    return false;
  }

  const lastActivityAt = Number(sessionData.lastActivityAt);

  if (!Number.isInteger(lastActivityAt) || lastActivityAt <= 0) {
    return true;
  }

  return Date.now() - lastActivityAt >= config.sessionInactivityTtlMs;
}

async function expirePlayerSession(req, res) {
  const userId = req.session?.userId || null;

  if (userId) {
    await disconnectUserSockets(userId);
  }

  return new Promise((resolve) => {
    req.session?.destroy(() => {
      res.clearCookie(config.sessionCookieName, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.isProduction ? "auto" : false
      });
      resolve();
    });
  });
}

function getClientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const raw = forwarded || req.socket?.remoteAddress || "";
  return raw.replace(/^::ffff:/, "");
}

async function ipBanGuard(req, res, next) {
  try {
    const ipAddress = getClientIp(req);
    if (!ipAddress) {
      return next();
    }

    const banned = await repository.isIpBanned(ipAddress);
    if (banned) {
      if (req.path.startsWith("/api/")) {
        return res.status(403).json({
          error: "Access from this IP has been blocked in the Nightfall Casino school project."
        });
      }

      return res.status(403).send("Access blocked in the Nightfall Casino school project.");
    }

    return next();
  } catch (error) {
    return next(error);
  }
}

async function startServer() {
  await initDatabase();
  await seedDatabase();

  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    path: "/socket.io"
  });

  if (config.trustProxy) {
    app.set("trust proxy", 1);
  }

  const sessionMiddleware = session({
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    proxy: config.trustProxy,
    name: config.sessionCookieName,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: config.isProduction ? "auto" : false,
      maxAge: config.sessionInactivityTtlMs
    }
  });

  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(sessionMiddleware);
  app.use(ipBanGuard);

  app.use((req, res, next) => {
    if (req.path === "/" || req.path.endsWith(".html")) {
      res.setHeader("Cache-Control", "no-store");
    } else if (req.path.startsWith("/js/") || req.path.startsWith("/css/")) {
      res.setHeader("Cache-Control", "no-cache");
    }

    next();
  });

  app.get(["/site-access", "/login.html", "/register.html"], (_req, res) => {
    res.redirect("/");
  });

  app.use(async (req, res, next) => {
    const allowAuthBypass =
      req.path === "/api/auth/login" ||
      req.path === "/api/auth/register" ||
      req.path === "/api/auth/logout" ||
      req.path === "/api/auth/presence-close" ||
      req.path === "/api/health";

    if (!req.session?.userId || allowAuthBypass) {
      return next();
    }

    if (isPlayerSessionExpired(req.session)) {
      await expirePlayerSession(req, res);

      if (req.path.startsWith("/api/")) {
        return res.status(401).json({
          error: "Session expired."
        });
      }

      if (req.method === "GET" || req.method === "HEAD") {
        return res.redirect("/?reason=expired");
      }

      return res.status(401).send("Session expired.");
    }

    req.session.lastActivityAt = Date.now();
    return next();
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api", profileRoutes);
  app.use("/api/rooms", roomRoutes);
  app.use("/api/leaderboards", leaderboardRoutes);
  app.use("/api/plinko", plinkoRoutes);
  app.use("/api/slots", slotsRoutes);
  app.use("/api/lucky-wheel", luckyWheelRoutes);
  app.use("/api/video-poker", videoPokerRoutes);
  app.use("/api/keno", kenoRoutes);
  app.use("/api/mines", minesRoutes);
  app.use("/api/dice", diceRoutes);
  app.use("/api/crash", crashRoutes);
  app.use("/api/chicken", chickenRoutes);
  app.use("/api/rewards", rewardsRoutes);

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      fakeMoneyOnly: true
    });
  });

  app.get("/admin", (_req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "admin.html"));
  });

  app.use("/audio", express.static(path.join(__dirname, "..", "audio")));
  app.use(express.static(path.join(__dirname, "..", "public")));

  configureSockets(io, sessionMiddleware);

  server.listen(PORT, HOST, () => {
    console.log(`Nightfall Casino running at ${config.baseUrl} (${HOST}:${PORT})`);
    console.log(`Environment: ${config.nodeEnv}`);
    console.log("School project mode: fake credits only. No real gambling.");
  });
}

startServer().catch((error) => {
  console.error("Nightfall Casino failed to start:", error);
  process.exit(1);
});
