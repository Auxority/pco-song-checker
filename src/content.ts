import css from './panel.css';
import { pageFromUrl } from './page.ts';

const host = document.createElement('pco-song-checker');
const root = host.attachShadow({ mode: 'open' });
root.innerHTML = `<style>${css}</style><aside><h2></h2><p></p></aside>`;
root.querySelector('h2')!.textContent = chrome.i18n.getMessage('panelTitle');
root.querySelector('p')!.textContent = chrome.i18n.getMessage('panelEmpty');

function update() {
  if (!pageFromUrl(location.href)) return host.remove();
  // Outside <body>, because PCS navigates with Turbo, which swaps the whole body.
  if (!host.isConnected) document.documentElement.append(host);
}

update();
document.addEventListener('turbo:load', update);
