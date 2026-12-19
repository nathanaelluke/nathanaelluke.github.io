(() => {
  const root = document.documentElement;
  const key = "site-theme";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "theme-toggle";

  function applyTheme(theme) {
    root.dataset.theme = theme;
    const next = theme === "light" ? "dark" : "light";
    toggle.textContent = `[${next}]`;
    toggle.setAttribute("aria-label", `Switch to ${next} mode`);
  }

  function restoreTheme() {
    try {
      applyTheme(localStorage.getItem(key) === "light" ? "light" : "dark");
    } catch {
      applyTheme(root.dataset.theme || "dark");
    }
  }

  // Set the palette before the page paints, including on resource pages.
  restoreTheme();
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelector("h1").after(toggle);
  });

  toggle.addEventListener("click", () => {
    applyTheme(root.dataset.theme === "light" ? "dark" : "light");
    try {
      localStorage.setItem(key, root.dataset.theme);
    } catch {
      // The switch still works on this page when storage is blocked.
    }
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) restoreTheme();
  });
})();
