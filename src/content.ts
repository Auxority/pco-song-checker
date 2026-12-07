import css from './panel.css';
import { pageFromUrl } from './page.ts';

const host = document.createElement('pco-song-checker');
const root = host.attachShadow({ mode: 'open' });
const style = document.createElement('style');
style.textContent = css;
const aside = document.createElement('aside');
aside.append(document.createElement('h2'), document.createElement('p'));
aside.querySelector('h2')!.textContent = chrome.i18n.getMessage('panelTitle');
aside.querySelector('p')!.textContent = chrome.i18n.getMessage('panelEmpty');
root.append(style, aside);

function update() {
  if (!pageFromUrl(location.href)) return host.remove();
  // Outside <body>, because PCS navigates with Turbo, which swaps the whole body.
  if (!host.isConnected) document.documentElement.append(host);
}

update();
document.addEventListener('turbo:load', update);
