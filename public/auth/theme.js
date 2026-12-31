(function () {
  var root = document.documentElement;
  var theme = "system";
  var media = null;

  try {
    var raw = localStorage.getItem("habit-streakly:state");
    var state = raw ? JSON.parse(raw) : null;
    if (state && state.settings && typeof state.settings.theme === "string") theme = state.settings.theme;
  } catch (error) {
    // Storage can be unavailable or hold malformed JSON; keep the defaults.
  }

  if (["light", "dark", "system"].indexOf(theme) === -1) theme = "system";
  if (typeof window.matchMedia === "function") media = window.matchMedia("(prefers-color-scheme: dark)");

  function apply(dark) {
    root.classList.toggle("dark", dark);
  }

  apply(theme === "system" ? Boolean(media && media.matches) : theme === "dark");

  // Keep following the operating system while the stored preference is "system".
  if (theme === "system" && media) {
    var onChange = function (event) {
      apply(event.matches);
    };
    if (typeof media.addEventListener === "function") media.addEventListener("change", onChange);
    else if (typeof media.addListener === "function") media.addListener(onChange);
  }
})();
