import css from './panel.css';
import type { Reply, Request } from './background.ts';
import { pageFromUrl } from './page.ts';

const msg = (name: string, subs?: string[]) => chrome.i18n.getMessage(name, subs);
const ask = (req: Request): Promise<Reply> => chrome.runtime.sendMessage(req).catch((e: unknown) => ({ error: String(e) }));

const host = document.createElement('pco-song-checker');
const root = host.attachShadow({ mode: 'open' });
const style = document.createElement('style');
style.textContent = css;
const aside = document.createElement('aside');
const title = document.createElement('h2');
const text = document.createElement('p');
const signIn = document.createElement('button');
title.textContent = msg('panelTitle');
signIn.textContent = msg('panelSignIn');
aside.append(title, text, signIn);
root.append(style, aside);

let songId: string | null = null;

async function load(id: string) {
  text.textContent = msg('panelLoading');
  signIn.hidden = true;
  const res = await ask({ type: 'loadSong', songId: id });
  if (id !== songId) return; // the user moved on to another song meanwhile
  signIn.hidden = !('signedOut' in res);
  text.textContent = 'signedOut' in res ? msg('panelSignedOut')
    : 'song' in res ? msg('panelLoaded', [res.song.title, String(res.song.arrangements.length)])
    : msg('panelError', ['error' in res ? res.error : 'no answer']);
}

signIn.addEventListener('click', async () => {
  signIn.disabled = true;
  const res = await ask({ type: 'signIn' });
  signIn.disabled = false;
  if ('error' in res) text.textContent = msg('panelError', [res.error]);
  else if (songId) load(songId);
});

function update() {
  const page = pageFromUrl(location.href);
  if (!page) {
    songId = null;
    return host.remove();
  }
  // Outside <body>, because PCS navigates with Turbo, which swaps the whole body.
  if (!host.isConnected) document.documentElement.append(host);
  if (page.songId !== songId) {
    songId = page.songId;
    load(songId);
  }
}

update();
document.addEventListener('turbo:load', update);
