import type { Status } from "./rules/types.ts";

export const rank: Record<Status, number> = {
  pass: 0,
  info: 1,
  warning: 2,
  error: 3,
};
const colors: Record<Status, string> = {
  error: "#c62828",
  warning: "#e07a00",
  info: "#9aa0a6",
  pass: "#2e7d32",
};

// Inline styles, because the dot also sits in the page's button, outside our shadow roots' CSS.
// A label makes it an image for screen readers; without one it repeats the text next to it.
export function dot(status: Status, label = "") {
  const d = document.createElement("span");
  d.style.cssText = `display:inline-block;flex:none;width:8px;height:8px;border-radius:50%;margin-inline-end:6px;background:${colors[status]}`;
  if (label) {
    d.setAttribute("role", "img");
    d.setAttribute("aria-label", label);
  }
  return d;
}
