import { lineStarts, offsets, pieces } from './pieces.ts';
import type { Finding, Mark, Status } from './rules/types.ts';

// The lyrics editor is a plain textarea, which can't colour its text. So a copy of the text sits behind it,
// transparent except for the marks, and the textarea's own background is made transparent.

// Copied from the textarea, so the text behind it wraps at exactly the same places.
const copied = ['font', 'lineHeight', 'padding', 'borderWidth', 'boxSizing', 'whiteSpace', 'overflowWrap', 'wordBreak', 'letterSpacing', 'wordSpacing', 'tabSize', 'textIndent', 'textTransform'] as const;

const backdropCss = `
:host { position: absolute; z-index: 0; overflow: hidden; pointer-events: none; border-style: solid; border-color: transparent; background: #fff; color: transparent; }
span { border-radius: 2px; }
.error { background: rgb(198 40 40 / 18%); }
.warning { background: rgb(224 122 0 / 22%); }
.info { background: rgb(154 160 166 / 16%); border-bottom: 1px dotted #9aa0a6; }
.gap { display: inline-block; width: 2em; }
/* An empty inline-block is 0px tall; a zero-width space gives it the line's height, so an empty line's mark shows. */
.gap::before { content: '\\200b'; }`;

const cardCss = `
:host { position: fixed; z-index: 2147483647; max-width: 300px; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px; background: #fff;
  box-shadow: 0 6px 20px rgb(0 0 0 / 15%); font: 13px/1.45 system-ui, sans-serif; color: #333; }
:host([hidden]) { display: none; }
b { display: flex; align-items: center; gap: 6px; }
b span { flex: none; width: 8px; height: 8px; border-radius: 50%; }
p { margin: 2px 0 8px 14px; color: #555; }
p:last-child { margin-bottom: 0; }
button { margin: -4px 0 8px 14px; padding: 2px 10px; border: 1px solid #1a73c8; border-radius: 4px; background: #fff; font: inherit; color: #1a73c8; cursor: pointer; }
button:hover { background: #e8f0fb; }
button:last-child { margin-bottom: 0; }`;
const dotColors: Record<Status, string> = { error: '#c62828', warning: '#e07a00', info: '#9aa0a6', pass: '#2e7d32' };

export type Describe = (f: Finding) => { title: string; text: string; fix?: { label: string; run: () => void } };

const backdrop = document.createElement('pco-song-checker-marks');
const backdropRoot = backdrop.attachShadow({ mode: 'open' });
const card = document.createElement('pco-song-checker-card');
const cardRoot = card.attachShadow({ mode: 'open' });
card.hidden = true;

let textarea: HTMLTextAreaElement | null = null;
let placed: { el: HTMLElement; start: number; end: number; findings: Finding[] }[] = [];
let describe: Describe = (f) => ({ title: f.rule, text: '' });
const resized = new ResizeObserver(() => layout());
// PCS sets the editor's font after the page shows, which changes the text's width but not the textarea's size.
const restyled = new MutationObserver(() => layout());

function layout() {
  if (!textarea) return;
  const cs = getComputedStyle(textarea);
  for (const p of copied) backdrop.style[p] = cs[p];
  // Computed sizes keep fractions (535.5px) that offsetWidth rounds away, and a rounded width can wrap a line elsewhere.
  Object.assign(backdrop.style, { left: `${textarea.offsetLeft}px`, top: `${textarea.offsetTop}px`, width: cs.width, height: cs.height });
  backdrop.scrollTop = textarea.scrollTop;
}

// Textareas that already have our listeners; "Check again" binds the same one again.
const wired = new WeakSet<HTMLTextAreaElement>();

function bind(t: HTMLTextAreaElement) {
  if (textarea === t) return;
  resized.disconnect();
  restyled.disconnect();
  textarea = t;
  resized.observe(t);
  restyled.observe(t, { attributes: true, attributeFilter: ['style', 'class'] });
  const parent = t.parentElement!;
  if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
  t.style.background = 'transparent';
  t.style.position = 'relative';
  t.style.zIndex = '1';
  t.before(backdrop);
  if (wired.has(t)) return;
  wired.add(t);
  t.addEventListener('scroll', () => { backdrop.scrollTop = t.scrollTop; });
  t.addEventListener('mousemove', (e) => hover(e.clientX, e.clientY));
  t.addEventListener('mouseleave', hideSoon);
  // Marks point at the text as it was; they come back when the check runs after typing.
  t.addEventListener('input', () => { backdrop.style.visibility = 'hidden'; hide(); });
}

export function showMarks(t: HTMLTextAreaElement, findings: Finding[], describeWith: Describe) {
  describe = describeWith;
  bind(t);
  const text = t.value;
  placed = [];
  const nodes = pieces(text, findings).map(({ start, end, findings }) => {
    if (!findings.length) return document.createTextNode(text.slice(start, end));
    const el = document.createElement('span');
    el.className = findings[0]!.status + (start === end ? ' gap' : ''); // worst first
    el.textContent = text.slice(start, end);
    placed.push({ el, start, end, findings });
    return el;
  });
  backdropRoot.replaceChildren(Object.assign(document.createElement('style'), { textContent: backdropCss }), ...nodes);
  backdrop.style.visibility = '';
  if (!card.isConnected) document.documentElement.append(card);
  layout();
}

export function clearMarks() {
  backdrop.remove();
  hide();
  resized.disconnect();
  restyled.disconnect();
  textarea = null;
  placed = [];
}

// The card takes clicks for its fix buttons, so it stays a moment after the mouse leaves the mark, to be reached.
let frame = 0;
let hiding = 0;
let shown: (typeof placed)[number] | undefined;
function hide() {
  clearTimeout(hiding);
  card.hidden = true;
  shown = undefined;
}
function hideSoon() {
  clearTimeout(hiding);
  hiding = setTimeout(hide, 300);
}
card.addEventListener('mouseenter', () => clearTimeout(hiding));
card.addEventListener('mouseleave', hideSoon);

function hover(x: number, y: number) {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const rects = backdrop.style.visibility === 'hidden' ? [] : placed.map((p) => ({ p, r: [...p.el.getClientRects()].find((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) }));
    const hit = rects.find((h) => h.r);
    if (!hit) return hideSoon();
    clearTimeout(hiding);
    if (hit.p === shown) return; // it stays put, so the mouse can move onto it
    shown = hit.p;
    const dot = (s: Status) => Object.assign(document.createElement('span'), { style: `background:${dotColors[s]}` });
    cardRoot.replaceChildren(Object.assign(document.createElement('style'), { textContent: cardCss }), ...hit.p.findings.flatMap((f) => {
      const { title, text, fix } = describe(f);
      const b = document.createElement('b');
      b.append(dot(f.status), title);
      const button = fix && Object.assign(document.createElement('button'), { type: 'button', textContent: fix.label, onclick: () => { hide(); fix.run(); } });
      // Keeps the focus in the editor; a blur would make PCS save the text before the fix.
      button?.addEventListener('mousedown', (e) => e.preventDefault());
      return [b, Object.assign(document.createElement('p'), { textContent: text }), ...(button ? [button] : [])];
    }));
    card.hidden = false;
    // Right under the marked line, so the mouse reaches the card without crossing other marks.
    const r = hit.r!;
    const below = r.bottom + 2 + card.offsetHeight < innerHeight;
    Object.assign(card.style, { left: `${Math.min(x, innerWidth - card.offsetWidth - 8)}px`, top: `${below ? r.bottom + 2 : r.top - 2 - card.offsetHeight}px` });
  });
}

// Replaces only the part that changed, as one edit: execCommand keeps the browser's undo history, so Ctrl+Z
// undoes the fix, and it fires a real input event, so PCS saves as after typing. Setting value would do neither.
export function replaceText(next: string) {
  const t = textarea;
  if (!t || t.value === next) return;
  const old = t.value;
  let start = 0;
  while (start < old.length && start < next.length && old[start] === next[start]) start++;
  let tail = 0;
  while (tail < old.length - start && tail < next.length - start && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  const inserted = next.slice(start, next.length - tail);
  const top = t.scrollTop;
  t.focus({ preventScroll: true });
  t.setSelectionRange(start, old.length - tail);
  if (!document.execCommand(inserted ? 'insertText' : 'delete', false, inserted)) {
    console.warn('[pco-song-checker] execCommand failed; fix applied without undo');
    t.value = next;
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }
  t.scrollTop = top;
}

// Puts the cursor at the mark and scrolls it into view. Only the cursor: a selected range would be replaced
// by the next key pressed, such as Space to scroll, and PCS would save that.
export function selectMark(m: Mark) {
  if (!textarea) return;
  const at = offsets(textarea.value, lineStarts(textarea.value), m);
  if (!at) return;
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(at[0], at[0]);
  placed.find((p) => p.start <= at[0] && (p.end > at[0] || p.start === p.end))?.el.scrollIntoView({ block: 'center' });
}
