function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function parseNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function inferBaseUrl({ nodeEnv, host, port, baseUrl }) {
  if (baseUrl) {
    return baseUrl.replace(/\/+$/, "");
  }

  const protocol = nodeEnv === "production" ? "https" : "http";
  return `${protocol}://${host}:${port}`;
}

function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || "development";
  const port = parseNumber(env.PORT, 3000);
  const host = env.HOST || "127.0.0.1";
  const trustProxy = parseBoolean(env.TRUST_PROXY, nodeEnv === "production");
  const sessionSecret = env.SESSION_SECRET || "nightfall-school-project-secret";
  const baseUrl = inferBaseUrl({
    nodeEnv,
    host,
    port,
    baseUrl: env.BASE_URL
  });

  return {
    nodeEnv,
    isProduction: nodeEnv === "production",
    port,
    host,
    baseUrl,
    trustProxy,
    sessionSecret,
    sessionCookieName: env.SESSION_COOKIE_NAME || "nightfall.sid",
    sessionInactivityTtlMs: parseNumber(env.SESSION_INACTIVITY_TTL_MS, 10 * 60 * 1000),
    siteAccessPassword: env.SITE_ACCESS_PASSWORD || "mommysgoodboy",
    siteAccessTtlMs: parseNumber(env.SITE_ACCESS_TTL_MS, 12 * 60 * 60 * 1000),
    adminPanelPassword: env.ADMIN_PANEL_PASSWORD || "adminlucas"
  };
}

module.exports = {
  loadConfig
};
