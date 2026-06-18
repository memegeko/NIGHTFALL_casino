document.addEventListener("DOMContentLoaded", async () => {
  const loadingCopy = document.body.getAttribute("data-help-loading") || "Loading help guides.";

  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy
  });

  if (!user) {
    return;
  }

  Nightfall.renderCurrentUser(user);
});
