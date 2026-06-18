const repository = require("../database/repository");

async function requireAuth(req, res, next) {
  if (!req.session?.userId) {
    return res.status(401).json({
      error: "You need to log in before entering Nightfall Casino."
    });
  }

  const user = await repository.getUserAdminInfo(req.session.userId);

  if (user?.isBanned) {
    return res.status(403).json({
      error: "This account has been banned in the Nightfall Casino school project."
    });
  }

  return next();
}

module.exports = {
  requireAuth,
  requireAdmin(req, res, next) {
    if (!req.session?.adminAuthed) {
      return res.status(401).json({
        error: "Admin access required."
      });
    }

    return next();
  }
};
