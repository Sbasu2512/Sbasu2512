/**
 * The two gradient themes used when WebGL isn't available (see hooks/useRenderMode.tsx).
 * Unlike the old per-page Figma gradients this replaced, the same theme applies to every page —
 * the person picks one with the toggle button that replaces the nav logo in gradient mode
 * (components/Nav/Nav.tsx), and it persists across visits (hooks/useGradientTheme.tsx).
 *
 * Layout — card width, heading alignment, pill sizing — stays per-page and lives in
 * theme/pageThemes.ts; PageShell merges that with whichever of these two is active.
 */
export type GradientThemeId = "dark" | "light";

export interface GradientTheme {
  label: string;
  /** Page background. */
  gradient: string;
  /** CSS custom properties applied to the page root. */
  vars: Record<string, string>;
}

// A neumorphic shadow pair: light from the top-left, grey from the bottom-right (inset = pressed).
const RAISED = (d: number, b: number) =>
  `-${d}px -${d}px ${b}px var(--neu-light), ${d}px ${d}px ${b}px var(--neu-dark)`;
const INSET = (d: number, b: number) => `inset ${RAISED(d, b).replace(/, /, ", inset ")}`;

export const GRADIENT_THEMES: Record<GradientThemeId, GradientTheme> = {
  // Dark Mode (OLED): true black surfaces (pixels off, so battery and eye strain are saved), light
  // grey body text, white headings, and neon accents that each get their own role. Glow
  // (text-shadow / box-shadow) is used on accents only, never on body text. Component rules live
  // next to each component under [data-gtheme="dark"].
  dark: {
    label: "Dark (OLED)",
    gradient: "linear-gradient(180deg, #000000 0%, #000000 60%, #0A0E27 100%)",
    vars: {
      // Palette
      "--oled-black": "#000000",
      "--oled-surface": "#121212",
      "--oled-navy": "#0A0E27",
      "--oled-green": "#39FF14",
      "--oled-blue": "#0080FF",
      "--oled-gold": "#FFD700",
      "--oled-purple": "#BF00FF",
      "--oled-text": "#9CA3AF", // 8.4:1 on black
      "--oled-heading": "#FFFFFF",
      "--oled-border": "#1F2937",
      "--oled-border-hover": "#374151",
      "--oled-glow": "0 0 30px rgba(57, 255, 20, 0.5)", // text-shadow for accent text
      "--oled-glow-box": "0 0 30px rgba(57, 255, 20, 0.3)", // box-shadow for the primary button

      "--th-font": "system-ui, sans-serif",
      "--th-ink": "var(--oled-text)",
      "--th-ink-dim": "var(--oled-text)",
      "--th-accent-2": "var(--oled-gold)", // company names
      "--th-year": "var(--oled-blue)", // education years (5.5:1 on black)
      "--th-nav-ink": "var(--oled-heading)",
      "--th-nav-ink-dim": "var(--oled-text)",
      "--th-topbar-ink": "var(--oled-heading)",
      "--th-footer-ink": "var(--oled-text)",
      "--th-card-bg": "var(--oled-black)",
      "--th-card-edge": "var(--oled-border)",
      "--th-card-shadow": "none",
      "--th-card-radius": "0.75rem",
      "--th-card-blur": "none",
      "--th-chrome-bg": "var(--oled-black)",
      "--th-chrome-edge": "var(--oled-border)",
      "--th-chrome-shadow": "none",
      "--th-menu-bg": "var(--oled-black)",
      "--th-fade-to": "var(--oled-black)",
      "--th-rule": "var(--oled-border)",
      "--th-group-ink": "var(--oled-heading)",
      "--th-heading-shadow": "none",
      "--th-focus": "#FFFFFF",
      "--th-focus-width": "2px",
      "--th-focus-offset": "3px",
    },
  },
  // Neumorphism / soft UI: one matte grey surface, and depth comes only from a paired shadow —
  // light from the top-left, grey from the bottom-right. Raised = extruded, inset = pressed in.
  // Pastel blue/pink are reserved for small chips and badges, never large surfaces.
  // Per-component rules live next to each component under [data-gtheme="light"].
  light: {
    label: "Light",
    gradient: "linear-gradient(#e8e8e8, #e8e8e8)",
    vars: {
      // Palette
      "--neu-base": "#e8e8e8",
      "--neu-blue": "#c8e0f4",
      "--neu-pink": "#f5e0e8",
      "--neu-light": "#ffffff",
      "--neu-dark": "#d0d0d0",
      "--neu-accent": "#7b68ee",
      "--neu-accent-text": "#5848c8", // the accent darkened to 5.4:1 on the base, for text
      "--neu-heading": "#3f3f46",
      "--neu-text": "#52525b",
      // Shadow pairs: offset / blur from the reference (card 10/30, button 5/15, chip 4/10)
      "--neu-raised-lg": RAISED(10, 30),
      "--neu-raised": RAISED(5, 15),
      "--neu-raised-sm": RAISED(4, 10),
      "--neu-inset": INSET(5, 15),
      "--neu-inset-sm": INSET(2, 5),

      "--th-heading-size": "clamp(2.5rem, 6vw, 3.5rem)", // light theme only; dark keeps pageThemes.ts sizes
      "--th-font": 'system-ui, -apple-system, "Segoe UI", sans-serif',
      "--th-ink": "var(--neu-heading)",
      "--th-ink-dim": "var(--neu-text)",
      "--th-accent-2": "var(--neu-accent-text)",
      "--th-year": "var(--neu-accent-text)",
      "--th-nav-ink": "var(--neu-heading)",
      "--th-nav-ink-dim": "var(--neu-text)",
      "--th-topbar-ink": "var(--neu-heading)",
      "--th-footer-ink": "var(--neu-text)",
      "--th-card-bg": "var(--neu-base)",
      "--th-card-edge": "transparent",
      "--th-card-shadow": "var(--neu-raised-lg)",
      "--th-card-radius": "1.5rem",
      "--th-card-blur": "none",
      "--th-chrome-bg": "var(--neu-base)",
      "--th-chrome-edge": "transparent",
      "--th-chrome-shadow": "var(--neu-raised)",
      "--th-menu-bg": "var(--neu-base)",
      "--th-fade-to": "var(--neu-base)",
      "--th-rule": "var(--neu-dark)",
      "--th-group-ink": "var(--neu-heading)",
      "--th-heading-shadow": "1px 1px 0 var(--neu-light)",
      "--th-focus": "var(--neu-accent)",
      "--th-focus-width": "3px",
      "--th-focus-offset": "4px",
    },
  },
};
