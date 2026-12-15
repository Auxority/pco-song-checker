// The extension's messages.json, read the way chrome.i18n.getMessage reads it, for the mailer outside the browser.
// shortcut: English only; a second language means importing its messages.json and picking one by a script property.
import en from "../../_locales/en/messages.json" with { type: "json" };

type Message = {
  message: string;
  placeholders?: Record<string, { content: string }>;
};
const messages = en as Record<string, Message>;

export function t(name: string, ...subs: (string | number)[]): string {
  const m = messages[name];
  if (!m) {
    throw new Error(`No message ${name} in messages.json`);
  }
  let text = m.message;
  for (const [key, p] of Object.entries(m.placeholders ?? {})) {
    const value = String(subs[Number(p.content.slice(1)) - 1] ?? "");
    // A function, so a "$" in a song title isn't read as a replacement pattern.
    text = text.replace(new RegExp(`\\$${key}\\$`, "gi"), () => value);
  }
  return text;
}

// messages.json has no plurals: <name>One and <name>Many, with the count as the first value.
export const tn = (name: string, count: number, ...subs: (string | number)[]) =>
  t(`${name}${count === 1 ? "One" : "Many"}`, count, ...subs);
