import "@testing-library/jest-dom/vitest";

// API helper tests run in the Node environment (no `window`), while the React
// suite runs in jsdom. Only polyfill matchMedia when a window exists.
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}
