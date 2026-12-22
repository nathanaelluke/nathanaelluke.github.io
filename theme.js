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

  // Reuse the centered links position when navigating to a topic in this tab.
  function matchLinksLayout() {
    const intro = document.querySelector(".home-intro");
    const layoutKey = "links-layout";
    if (intro) {
      intro.addEventListener("click", (event) => {
        if (!event.target.closest(".topic-link")) return;
        try {
          if (document.body.classList.contains("is-split")) {
            const gap =
              intro.getBoundingClientRect().top - toggle.getBoundingClientRect().top;
            sessionStorage.setItem(
              layoutKey,
              JSON.stringify({ width: innerWidth, height: innerHeight, gap })
            );
          } else {
            sessionStorage.removeItem(layoutKey);
          }
        } catch {
          // Use the standard layout when storage is unavailable.
        }
      });
      return;
    }

    let layout;
    try {
      layout = JSON.parse(sessionStorage.getItem(layoutKey));
    } catch {
      return;
    }
    if (!layout || layout.height !== innerHeight) return;

    document.body.style.setProperty("--links-gap", `${layout.gap}px`);
    // Mobile browser controls can change the height as the reader scrolls.
    const syncLayout = () => {
      document.body.classList.toggle("is-split", layout.width === innerWidth);
    };
    syncLayout();
    window.addEventListener("resize", syncLayout);
  }

  // Set the palette before the page paints, including on resource pages.
  restoreTheme();
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelector("h1").after(toggle);
    matchLinksLayout();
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
