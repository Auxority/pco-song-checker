import type { Finding, Mark, Status } from './rules/types.ts';

// The lyrics editor is a plain textarea, which can't colour its text. So a copy of the text sits behind it,
// transparent except for the marks, and the textarea's own background is made transparent.

const rank: Record<Status, number> = { pass: 0, info: 1, warning: 2, error: 3 };
// Copied from the textarea, so the text behind it wraps at exactly the same places.
const copied = ['font', 'lineHeight', 'padding', 'borderWidth', 'boxSizing', 'whiteSpace', 'overflowWrap', 'wordBreak', 'letterSpacing', 'wordSpacing', 'tabSize', 'textIndent', 'textTransform'] as const;

const backdropCss = `
:host { position: absolute; z-index: 0; overflow: hidden; pointer-events: none; border-style: solid; border-color: transparent; background: #fff; color: transparent; }
span { border-radius: 2px; }
.error { background: rgb(198 40 40 / 18%); }
.warning { background: rgb(224 122 0 / 22%); }
.info { background: rgb(154 160 166 / 16%); border-bottom: 1px dotted #9aa0a6; }
.gap { display: inline-block; width: 2em; }`;

const cardCss = `
:host { position: fixed; z-index: 2147483647; max-width: 300px; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px; background: #fff;
  box-shadow: 0 6px 20px rgb(0 0 0 / 15%); font: 13px/1.45 system-ui, sans-serif; color: #333; pointer-events: none; }
:host([hidden]) { display: none; }
b { display: flex; align-items: center; gap: 6px; }
b span { flex: none; width: 8px; height: 8px; border-radius: 50%; }
p { margin: 2px 0 8px 14px; color: #555; }
p:last-child { margin-bottom: 0; }`;
const dotColors: Record<Status, string> = { error: '#c62828', warning: '#e07a00', info: '#9aa0a6', pass: '#2e7d32' };

export type Describe = (f: Finding) => { title: string; text: string };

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

const lineStarts = (text: string) => {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return starts;
};

// Where a mark sits in the textarea's text; null when the text has changed under it.
function offsets(text: string, starts: number[], m: Mark): [number, number] | null {
  const from = starts[m.line];
  const lineEnd = starts[m.line + 1] !== undefined ? starts[m.line + 1]! - 1 : text.length;
  return from === undefined || from + m.end > lineEnd ? null : [from + m.start, from + m.end];
}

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
  t.addEventListener('scroll', () => { backdrop.scrollTop = t.scrollTop; });
  t.addEventListener('mousemove', (e) => hover(e.clientX, e.clientY));
  t.addEventListener('mouseleave', () => { card.hidden = true; });
  // Marks point at the text as it was; they come back when the check runs after typing.
  t.addEventListener('input', () => { backdrop.style.visibility = 'hidden'; card.hidden = true; });
}

export function showMarks(t: HTMLTextAreaElement, findings: Finding[], describeWith: Describe) {
  describe = describeWith;
  bind(t);
  const text = t.value;
  const starts = lineStarts(text);
  const items = findings.flatMap((f) => (f.marks ?? []).flatMap((m) => {
    const at = offsets(text, starts, m);
    return at ? [{ f, start: at[0], end: at[1] }] : [];
  }));
  const cuts = [...new Set([0, text.length, ...items.flatMap((i) => [i.start, i.end])])].sort((a, b) => a - b);
  const nodes: Node[] = [];
  placed = [];
  const span = (start: number, end: number, over: typeof items) => {
    const worst = over.reduce((w, i) => (rank[i.f.status] > rank[w] ? i.f.status : w), 'pass' as Status);
    const el = document.createElement('span');
    el.className = worst + (start === end ? ' gap' : '');
    el.textContent = text.slice(start, end);
    placed.push({ el, start, end, findings: [...new Set(over.map((i) => i.f))].sort((a, b) => rank[b.status] - rank[a.status]) });
    nodes.push(el);
  };
  cuts.forEach((at, k) => {
    // An empty line has nothing to colour, so it gets a small block instead.
    const empty = items.filter((i) => i.start === at && i.end === at);
    if (empty.length) span(at, at, empty);
    const next = cuts[k + 1];
    if (next === undefined) return;
    const over = items.filter((i) => i.start <= at && i.end >= next && i.start < i.end);
    if (over.length) span(at, next, over);
    else nodes.push(document.createTextNode(text.slice(at, next)));
  });
  backdropRoot.replaceChildren(Object.assign(document.createElement('style'), { textContent: backdropCss }), ...nodes);
  backdrop.style.visibility = '';
  if (!card.isConnected) document.documentElement.append(card);
  layout();
}

export function clearMarks() {
  backdrop.remove();
  card.hidden = true;
  resized.disconnect();
  restyled.disconnect();
  textarea = null;
  placed = [];
}

let frame = 0;
function hover(x: number, y: number) {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const hit = backdrop.style.visibility !== 'hidden' && placed.find((p) => [...p.el.getClientRects()].some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom));
    if (!hit) return void (card.hidden = true);
    const dot = (s: Status) => Object.assign(document.createElement('span'), { style: `background:${dotColors[s]}` });
    cardRoot.replaceChildren(Object.assign(document.createElement('style'), { textContent: cardCss }), ...hit.findings.flatMap((f) => {
      const { title, text } = describe(f);
      const b = document.createElement('b');
      b.append(dot(f.status), title);
      return [b, Object.assign(document.createElement('p'), { textContent: text })];
    }));
    card.hidden = false;
    const below = y + 16 + card.offsetHeight < innerHeight;
    Object.assign(card.style, { left: `${Math.min(x + 12, innerWidth - card.offsetWidth - 8)}px`, top: `${below ? y + 16 : y - 8 - card.offsetHeight}px` });
  });
}

// Selects the mark in the editor and scrolls it into view; selecting doesn't change the text, so nothing is saved.
export function selectMark(m: Mark) {
  if (!textarea) return;
  const at = offsets(textarea.value, lineStarts(textarea.value), m);
  if (!at) return;
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(at[0], at[1]);
  placed.find((p) => p.start <= at[0] && (p.end > at[0] || p.start === p.end))?.el.scrollIntoView({ block: 'center' });
}
