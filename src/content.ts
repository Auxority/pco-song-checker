import css from './panel.css';
import type { Reply, Request } from './background.ts';
import { pageFromUrl } from './page.ts';
import { checkSong, summarize } from './rules/check.ts';
import type { Finding, Status } from './rules/types.ts';

const msg = (name: string, subs?: string[]) => chrome.i18n.getMessage(name, subs);
const ask = (req: Request): Promise<Reply> => chrome.runtime.sendMessage(req).catch((e: unknown) => ({ error: String(e) }));
const colors: Record<Status, string> = { error: '#c62828', warning: '#e07a00', info: '#9aa0a6', pass: '#2e7d32' };
const statusText: Record<Status, string> = { error: 'statusError', warning: 'statusWarning', info: 'statusInfo', pass: '' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

// Inline styles, because the dot also sits in the page's button, outside the shadow root's CSS.
function dot(status: Status) {
  const d = el('span');
  d.style.cssText = `display:inline-block;flex:none;width:8px;height:8px;border-radius:50%;margin-inline-end:6px;background:${colors[status]}`;
  if (status !== 'pass') {
    d.setAttribute('role', 'img');
    d.setAttribute('aria-label', msg(statusText[status]));
  }
  return d;
}

// The button uses PCS's own button classes, so it lives in the page (slotted); the menu lives in the shadow root.
const host = document.createElement('pco-song-checker');
const root = host.attachShadow({ mode: 'open' });
const button = el('button', { type: 'button', className: 'tds-btn tds-btn--secondary-page-header tds-btn--dropdown tds-btn--suffix' });
button.style.whiteSpace = 'nowrap';
button.setAttribute('aria-haspopup', 'true');
button.setAttribute('aria-expanded', 'false');
host.append(button);
const menu = el('div', { className: 'menu', hidden: true });
root.append(el('style', { textContent: css }), el('slot'), menu);

let state: Reply | null = null; // null while loading
let page = pageFromUrl(location.href);

function setButton(status: Status | null, label: string) {
  // PCS's own caret from the Actions button, so both buttons match.
  const caret = document.querySelector('.tds-page-header__actions > :not(pco-song-checker) svg.suffix')?.cloneNode(true) ?? el('span', { textContent: ' ▾' });
  button.replaceChildren(...(status ? [dot(status)] : []), label, caret);
}

function findingRow(f: Finding) {
  const count = f.details && f.details.length > 1 ? ` (${f.details.length})` : '';
  const more = el('div', { className: 'more' }, msg(f.rule));
  if (f.details?.length) more.append(el('ul', {}, ...f.details.map((d) => el('li', { textContent: d }))));
  return el('details', {}, el('summary', {}, dot(f.status), msg(`${f.rule}Title`) + count), more);
}

function render() {
  const footer = el('div', { className: 'footer' }, el('button', { type: 'button', textContent: msg('checkAgain'), onclick: () => load() }));
  if (!state || 'signedOut' in state) {
    menu.replaceChildren(); // no findings of the previous song while this one loads
    return setButton(null, msg(state ? 'checkSignIn' : 'checkLoading'));
  }
  if (!('song' in state)) {
    setButton(null, msg('checkFailed'));
    return menu.replaceChildren(el('p', { className: 'error', textContent: msg('checkError', ['error' in state ? state.error : 'no answer']) }), footer);
  }
  const { song, arrangements, errors, warnings } = summarize(checkSong(state.song), page?.arrangementId);
  const shown = [{ title: msg('checkSong'), findings: song }, ...arrangements.map((a) => ({ title: a.name, findings: a.findings }))];
  const label = [errors && msg('checkMust', [String(errors)]), warnings && msg('checkShould', [String(warnings)])].filter(Boolean).join(' · ');
  setButton(errors ? 'error' : warnings ? 'warning' : 'pass', label || msg('checkAllGood'));
  if (state.song.ccliNumber) footer.append(el('a', { href: `https://songselect.ccli.com/songs/${state.song.ccliNumber}`, target: '_blank', rel: 'noopener', textContent: msg('checkSongSelect') }));
  menu.replaceChildren(...shown.flatMap((g) => [
    el('h3', { textContent: g.title }),
    ...g.findings.filter((f) => f.status !== 'pass').map(findingRow),
    el('p', { className: 'passed', textContent: '✓ ' + msg('checkPassed', [String(g.findings.filter((f) => f.status === 'pass').length)]) }),
  ]), footer);
}

async function load() {
  const songId = page?.songId;
  if (!songId) return;
  state = null;
  render();
  const res = await ask({ type: 'loadSong', songId });
  if (songId !== page?.songId) return; // the user moved on to another song meanwhile
  state = res;
  render();
}

function toggle(open = menu.hidden) {
  menu.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}

button.addEventListener('click', async () => {
  if (!state || !('signedOut' in state)) return toggle();
  button.disabled = true;
  const res = await ask({ type: 'signIn' });
  button.disabled = false;
  // A closed sign-in window is an error too; stay signed out and keep the reason in the tooltip.
  button.title = 'error' in res ? msg('signInFailed', [res.error]) : '';
  if (!('error' in res)) load();
});
document.addEventListener('click', (e) => { if (!e.composedPath().includes(host)) toggle(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });

let lastUrl = '';

function update() {
  if (location.href === lastUrl && host.isConnected) return; // turbo:load also fires for the first page
  lastUrl = location.href;
  const songId = page?.songId;
  page = pageFromUrl(location.href);
  if (!page) {
    state = null; // reload after a visit elsewhere, such as the lyrics editor
    return host.remove();
  }
  // Next to PCS's Actions button; viewers get no Actions, so then at the right of the title bar; without a header, floating.
  // Turbo swaps the body, so place it again on every page.
  const actions = document.querySelector('.tds-page-header__actions');
  const titleBar = document.querySelector('.tds-page-header__title-bar');
  host.classList.toggle('floating', !actions && !titleBar);
  if (actions) {
    actions.prepend(host);
    // PCS's Actions wrapper is 100% wide, so with wrapping on it would drop below our button.
    (actions as HTMLElement).style.flexWrap = 'nowrap';
  }
  else if (titleBar) titleBar.append(host);
  else document.documentElement.append(host);
  toggle(false);
  // Song and arrangement pages of one song share the loaded data; each load costs 3 + 4 per arrangement API calls.
  if (page.songId === songId && state && 'song' in state) render();
  else load();
}

update();
document.addEventListener('turbo:load', update);
