import type { Settings } from './settings.ts';
import type { Finding, Song } from './types.ts';

const filled = (text: string | null) => !!text?.trim();

export function songRules(song: Song, settings: Settings): Finding[] {
  const findings: Finding[] = [];
  if (song.bundel && settings.exemptBundels.includes(song.bundel)) {
    findings.push({ rule: 'ruleAuthorWithoutCcli', status: filled(song.author) ? 'pass' : 'error' });
  } else {
    findings.push({ rule: 'ruleCcliNumber', status: song.ccliNumber ? 'pass' : 'error' });
  }
  findings.push({ rule: 'ruleCopyrightAuthor', status: filled(song.copyright) && filled(song.author) ? 'pass' : 'error' });
  if (song.copyright) {
    const c = song.copyright;
    const noisy = c !== c.trim() || /©|\bcopyright\b/i.test(c) || /resterende deel is niet aangesloten|remaining portion is unaffiliated/i.test(c);
    findings.push({ rule: 'ruleCopyrightClean', status: noisy ? 'warning' : 'pass' });
    findings.push({ rule: 'ruleCopyrightSplit', status: /\bwords:/i.test(c) && /\bmusic:/i.test(c) ? 'warning' : 'pass' });
  }
  if (song.bundel && settings.opwekkingBundels.includes(song.bundel)) findings.push({ rule: 'ruleOpwekkingSource', status: 'info' });
  return findings;
}
