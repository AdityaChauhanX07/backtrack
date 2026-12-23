// Day or night. Runs before anything is drawn, so a page never flashes the wrong one.
(() => {
  const STORE = "look";
  const root = document.documentElement;
  const dark = matchMedia("(prefers-color-scheme: dark)");
  let choice = "auto";
  try {
    choice = localStorage.getItem(STORE) ?? choice;
  } catch {
    // Without storage the choice lasts until the next page.
  }

  function apply() {
    root.dataset.lookChoice = choice;
    root.dataset.look = choice === "auto" ? (dark.matches ? "night" : "day") : choice;
  }
  apply();
  dark.addEventListener("change", apply);

  document.addEventListener("change", ({ target }) => {
    if (target.name !== "look") return;
    choice = target.value;
    apply();
    try {
      localStorage.setItem(STORE, choice);
    } catch {
      // As above.
    }
  });
})();
