import css from './panel.css';
import type { Request } from './background.ts';
import { pageFromUrl } from './page.ts';
import type { Song } from './rules/types.ts';

type Response = { song?: Song; signedOut?: true; error?: string; ok?: true };

const msg = (name: string, subs?: string[]) => chrome.i18n.getMessage(name, subs);
const ask = (req: Request): Promise<Response> => chrome.runtime.sendMessage(req).catch((e: unknown) => ({ error: String(e) }));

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

async function load() {
  const id = songId!;
  text.textContent = msg('panelLoading');
  signIn.hidden = true;
  const res = await ask({ type: 'loadSong', songId: id });
  if (id !== songId) return; // the user moved on to another song meanwhile
  signIn.hidden = !res.signedOut;
  text.textContent = res.signedOut ? msg('panelSignedOut')
    : res.song ? msg('panelLoaded', [res.song.title, String(res.song.arrangements.length)])
    : msg('panelError', [res.error ?? 'no answer']);
}

signIn.addEventListener('click', async () => {
  signIn.disabled = true;
  const res = await ask({ type: 'signIn' });
  signIn.disabled = false;
  if (res.error) text.textContent = msg('panelError', [res.error]);
  else load();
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
    load();
  }
}

update();
document.addEventListener('turbo:load', update);
