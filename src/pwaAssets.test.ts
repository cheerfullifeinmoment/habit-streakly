import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const publicDir = resolve(root, "public");

interface WebManifest {
  name: string;
  short_name: string;
  start_url: string;
  display: string;
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
}

describe("Streakly installable app assets", () => {
  it("declares the new name, brand colors and existing PWA icons", () => {
    const manifest = JSON.parse(readFileSync(resolve(publicDir, "manifest.webmanifest"), "utf8")) as WebManifest;

    expect(manifest.name).toContain("Streakly");
    expect(manifest.name).toContain("打卡");
    expect(manifest.short_name).toBe("Streakly");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.background_color.toLowerCase()).toBe("#f6f1e8");
    expect(manifest.theme_color.toLowerCase()).toBe("#b84525");
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }),
        expect.objectContaining({ src: "/icons/icon-512.png", sizes: "512x512", purpose: "any" }),
        expect.objectContaining({ src: "/icons/icon-512.png", sizes: "512x512", purpose: "maskable" }),
      ]),
    );

    for (const icon of manifest.icons) {
      expect(existsSync(resolve(publicDir, icon.src.replace(/^\//, "")))).toBe(true);
    }
    for (const asset of ["apple-touch-icon.png", "favicon.ico", "favicon-32x32.png", "icons/app-icon.svg"]) {
      expect(existsSync(resolve(publicDir, asset))).toBe(true);
    }
  });

  it("links the icon and manifest from the app shell and reads the new storage key", () => {
    const html = readFileSync(resolve(root, "index.html"), "utf8");

    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(html).toContain('rel="manifest"');
    expect(html).toContain('href="/manifest.webmanifest"');
    expect(html).toContain('name="apple-mobile-web-app-capable"');
    expect(html).toContain("habit-streakly:state");
    expect(html).not.toContain("bucketlist:");
  });

  it("uses the new storage key and settings.theme in the auth theme bootstrap", () => {
    const themeJs = readFileSync(resolve(publicDir, "auth/theme.js"), "utf8");
    expect(themeJs).toContain("habit-streakly:state");
    expect(themeJs).toContain("state.settings.theme");
    expect(themeJs).not.toContain("bucketlist");
  });
});
