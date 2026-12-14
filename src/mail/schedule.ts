// When the worship leader of one plan gets an email. Kept per plan between daily runs.
export type State = {
  // Whether songs were planned on the first run inside the two-week window.
  hadSongs?: boolean;
  // The run day each email went out.
  first?: string;
  reminder?: string;
  noSongs?: string;
  // Song titles still open in the first email, so the reminder can thank for the fixed ones.
  openAtFirst?: string[];
};

export type Email = "first" | "reminder" | "noSongs";

export type Today = {
  days: number;
  songs: number;
  open: number;
  // Worship leaders with an email address; without one nothing is sent, and nothing marked as sent.
  leaders: number;
  today: string;
};

const DAY = 24 * 60 * 60 * 1000;

// Whole days from one yyyy-MM-dd date to another, safe across daylight saving changes.
export function daysUntil(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

// Ranges instead of exact days, so a day the trigger didn't run is caught up the next day.
export function next(
  state: State,
  { days, songs, open, leaders, today }: Today,
): { email: Email | null; state: State } {
  if (days > 14 || days < 0 || leaders === 0) {
    return { email: null, state };
  }
  const seen: State = { hadSongs: songs > 0, ...state };
  const send = (email: Email) => ({
    email,
    state: { ...seen, [email]: today },
  });
  const firstDue = seen.hadSongs === true || days <= 7;
  if (!seen.first && open > 0 && firstDue) {
    return send("first");
  }
  if (songs === 0 && days <= 7 && !seen.noSongs) {
    return send("noSongs");
  }
  const reminderDue = days <= 2 && seen.first && seen.first !== today;
  if (reminderDue && open > 0 && !seen.reminder) {
    return send("reminder");
  }
  return { email: null, state: seen };
}
