document.addEventListener("DOMContentLoaded", async () => {
  await Nightfall.bootPage({
    guestOnly: true,
    loadingCopy: "Checking the front door."
  });
});
