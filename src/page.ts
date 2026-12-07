export type Page = { songId: string; arrangementId?: string };

// The song page and the arrangement page; the lyrics editor and other pages get no panel.
export function pageFromUrl(url: string): Page | null {
  const m = new URL(url).pathname.match(/^\/songs\/(\d+)(?:\/arrangements\/(\d+))?\/?$/);
  return m ? { songId: m[1]!, arrangementId: m[2] } : null;
}
