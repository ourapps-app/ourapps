import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import favicon from "../public/favicon.svg?raw";
import { icon } from "./ui.js";

const stylesheet = readFileSync(new URL("./style.css", import.meta.url), "utf8");

function luminance(hex: string): number {
  const values = hex.replace("#", "").match(/../g)!.map(value => {
    const channel = parseInt(value, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

function contrast(first: string, second: string): number {
  const a = luminance(first), b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("Shared Tiles identity", () => {
  it("uses the selected geometry in both the wordmark and browser icon", () => {
    const logo = icon("logo").html;
    const shapes = (text: string) => text.match(/<(?:rect|path)\b[^>]*\/>/g);
    expect(logo).toContain('viewBox="0 0 64 64"');
    expect(logo.match(/<rect /g)).toHaveLength(4);
    expect(logo).toContain('d="M24 24 40 40"');
    expect(logo).toContain('stroke-width="7"');
    expect(logo).not.toContain("opacity");
    expect(shapes(favicon)).toEqual(shapes(logo));
  });

  it("keeps the light and device-dark palettes readable", () => {
    const palettes = [...stylesheet.matchAll(/\[data-theme\]\s*\{([^}]+)\}/g)].map(match =>
      Object.fromEntries([...match[1].matchAll(/--([\w-]+):\s*(#[\da-f]{6});/g)].map(value => [value[1], value[2]])),
    );
    expect(palettes).toHaveLength(2);
    for (const palette of palettes) {
      for (const [text, background] of [
        ["text", "surface"], ["text-2", "surface-2"], ["accent-ink", "accent"],
        ["ok", "ok-soft"], ["warn", "warn-soft"], ["bad", "bad-soft"],
        ["ok-ink", "ok"], ["bad-ink", "bad"],
      ]) expect(contrast(palette[text], palette[background]), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette["line-2"], palette.surface)).toBeGreaterThanOrEqual(3);
    }
    expect(stylesheet).toContain("@media (prefers-color-scheme: dark)");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
