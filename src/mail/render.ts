import type { Email, State } from "./schedule.ts";

export type SongCheck = {
  title: string;
  arrangement: string;
  url: string;
  // Short rule titles, as the extension shows them.
  must: string[];
  should: string[];
};

export type PlanCheck = {
  id: string;
  title: string;
  date: string; // yyyy-MM-dd in the church's time zone
  days: number; // from today to date
  url: string;
  leaders: { name: string; email: string }[];
  songs: SongCheck[];
  state: State;
};

export type Mail = { subject: string; html: string; text: string };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const DAY = 24 * 60 * 60 * 1000;

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const shortDate = (date: string) => {
  const d = utc(date);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const minusDays = (date: string, days: number) =>
  new Date(utc(date).getTime() - days * DAY).toISOString().slice(0, 10);

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;
const firstName = (name: string) => name.split(" ")[0] ?? name;
const isOpen = (s: SongCheck) => s.must.length + s.should.length > 0;

// Everything from PCO goes through this: titles and names are typed by church volunteers.
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

// Inline styles and tables only: Gmail and Outlook drop most of the rest.
const C = {
  ground: "#f1f3ec",
  ink: "#1d2119",
  muted: "#5d6458",
  line: "#edefe8",
  green: "#3f6b1f",
  ready: "#7fa95a",
  must: "#b3261e",
  shouldBg: "#fbe7c2",
  shouldInk: "#6b4400",
  font: "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
};

const card = (inner: string, padding = "18px") =>
  `<tr><td style="padding:0 0 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px"><tr><td style="padding:${padding}">${inner}</td></tr></table></td></tr>`;

const page = (preheader: string, rows: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head>` +
  `<body style="margin:0;background:${C.ground};font-family:${C.font};color:${C.ink}">` +
  `<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>` +
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ground}"><tr><td align="center" style="padding:24px 12px 32px">` +
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">` +
  `<tr><td style="padding:0 4px 16px;font-size:15px;font-weight:700">Song check</td></tr>` +
  rows +
  `</table></td></tr></table></body></html>`;

const dateTile = (date: string, tone: "dark" | "red" | "light") => {
  const d = utc(date);
  const bg = { dark: C.ink, red: C.must, light: "#e6e9df" }[tone];
  const fg = tone === "light" ? C.ink : "#ffffff";
  return (
    `<td width="52" style="width:52px;background:${bg};color:${fg};border-radius:12px;text-align:center;padding:8px 0;line-height:1.1">` +
    `<div style="font-size:10px;font-weight:700;letter-spacing:1px">${WEEKDAYS[d.getUTCDay()]!.toUpperCase()}</div>` +
    `<div style="font-size:22px;font-weight:800">${d.getUTCDate()}</div>` +
    `<div style="font-size:10px;font-weight:700;letter-spacing:1px">${MONTHS[d.getUTCMonth()]!.toUpperCase()}</div></td>`
  );
};

const header = (date: string, tone: "dark" | "red" | "light", body: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>${dateTile(date, tone)}<td style="padding-left:14px">${body}</td></tr></table>`;

const bar = (songs: SongCheck[]) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:16px"><tr>` +
  songs
    .map((s) => {
      const color = s.must.length
        ? C.must
        : s.should.length
          ? "#f0c46e"
          : C.ready;
      return `<td style="padding-right:4px"><div style="height:8px;border-radius:4px;background:${color}"></div></td>`;
    })
    .join("") +
  `</tr></table>`;

const label = (kind: "MUST" | "SHOULD") =>
  kind === "MUST"
    ? `<span style="font-size:11px;font-weight:700;background:${C.must};color:#ffffff;padding:3px 7px;border-radius:6px">MUST</span>`
    : `<span style="font-size:11px;font-weight:700;background:${C.shouldBg};color:${C.shouldInk};padding:3px 7px;border-radius:6px">SHOULD</span>`;

const button = (href: string, text: string, solid?: string) =>
  `<a href="${esc(href)}" style="display:block;text-align:center;padding:12px;border-radius:10px;font-size:15px;font-weight:600;text-decoration:none;` +
  (solid
    ? `background:${solid};color:#ffffff`
    : `border:1.5px solid #c9d1bf;color:#2e5016`) +
  `">${text} &rsaquo;</a>`;

const songCard = (s: SongCheck, solid?: string) => {
  const findings = [
    ...s.must.map((t) => [label("MUST"), t] as const),
    ...s.should.map((t) => [label("SHOULD"), t] as const),
  ]
    .map(
      ([l, t]) =>
        `<tr><td style="padding:5px 10px 5px 0;white-space:nowrap;vertical-align:top">${l}</td><td style="padding:5px 0;font-size:14px">${esc(t)}</td></tr>`,
    )
    .join("");
  return card(
    `<div style="font-size:17px;font-weight:700">${esc(s.title)}</div>` +
      `<div style="font-size:13px;color:${C.muted}">${esc(s.arrangement)}</div>` +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0 14px">${findings}</table>` +
      button(s.url, solid ? "Fix it now" : "Open song", solid),
  );
};

const footnote = (text: string) =>
  `<tr><td style="padding:4px 6px 0;font-size:12px;line-height:1.5;color:${C.muted}">${text}</td></tr>`;

const songText = (s: SongCheck) =>
  [
    `${s.title}`,
    ...s.must.map((t) => `- Must: ${t}`),
    ...s.should.map((t) => `- Should: ${t}`),
    s.url,
  ].join("\n");

export function leaderEmail(plan: PlanCheck, email: Email): Mail {
  const open = plan.songs.filter(isOpen);
  const ready = plan.songs.length - open.length;
  const name = esc(firstName(plan.leaders[0]?.name ?? ""));
  const date = shortDate(plan.date);
  const sign = "Questions? Ask Levi or Mischa.";

  if (email === "noSongs") {
    const subject = `${date}: no songs planned yet`;
    const body = `${esc(plan.title)} has no songs yet. Plan them this week so there's time to fix anything before the service.`;
    return {
      subject,
      html: page(
        `${plan.title} is in ${plan.days} days`,
        card(
          header(
            plan.date,
            "light",
            `<div style="font-size:17px;font-weight:700">Hi ${name},</div><div style="font-size:14px;line-height:1.4">${body}</div>`,
          ) +
            `<div style="height:18px"></div>` +
            button(plan.url, "Open the plan", C.green),
          "20px",
        ) + footnote(sign),
      ),
      text: `Hi ${firstName(plan.leaders[0]?.name ?? "")},\n\n${plan.title} on ${date} has no songs yet. Plan them this week so there's time to fix anything before the service.\n\n${plan.url}\n\n${sign}`,
    };
  }

  const reminder = email === "reminder";
  const titles = open.map((s) => s.title);
  const needs = plural(open.length, "song needs", "songs need");
  const subject = reminder
    ? `${WEEKDAYS_LONG[utc(plan.date).getUTCDay()]}: ${open.length === 1 ? `${titles[0]} still needs` : `${open.length} songs still need`} work`
    : `${date}: ${needs} work`;
  const intro = reminder
    ? `<div style="font-size:17px;font-weight:700">${WEEKDAYS_LONG[utc(plan.date).getUTCDay()]} is in ${plural(plan.days, "day", "days")}</div><div style="font-size:14px;line-height:1.4">${open.length === 1 ? "One song still needs work before it can" : `${open.length} songs still need work before they can`} go on the screen.</div>`
    : `<div style="font-size:17px;font-weight:700">Hi ${name},</div><div style="font-size:14px;line-height:1.4">${needs} work before ${open.length === 1 ? "it goes" : "they go"} on the screen.</div>`;
  const fixed = (plan.state.openAtFirst ?? []).filter(
    (t) => !titles.includes(t),
  );
  const thanks = reminder
    ? fixed
        .map(
          (t) =>
            `<tr><td style="padding:0 0 16px"><div style="background:#e5eedb;border-radius:12px;padding:12px 16px;font-size:14px;color:#2e5016">&#10003; <strong>${esc(t)}</strong> is fixed. Thanks!</div></td></tr>`,
        )
        .join("")
    : "";
  const later = reminder
    ? `This is the last email for this service. Can't fix it in time? Ask Levi or Mischa.`
    : `<strong>Must</strong> = fix before the service. <strong>Should</strong> = fix when you can.<br>Still open on ${shortDate(minusDays(plan.date, 2))}? You get one reminder. ${sign}`;

  return {
    subject,
    html: page(
      `${titles.join(" and ")} · ${plural(plan.days, "day", "days")} to go`,
      card(
        header(plan.date, reminder ? "red" : "dark", intro) +
          bar(plan.songs) +
          `<div style="font-size:13px;color:${C.muted};padding-top:8px">${ready} of ${plural(plan.songs.length, "song", "songs")} ready</div>`,
        "20px",
      ) +
        open.map((s) => songCard(s, reminder ? C.must : undefined)).join("") +
        thanks +
        footnote(later),
    ),
    text: [
      `Hi ${firstName(plan.leaders[0]?.name ?? "")},`,
      `${needs} work before ${plan.title} on ${date}.`,
      ...open.map(songText),
      ...fixed.map((t) => `${t} is fixed. Thanks!`),
      sign,
    ].join("\n\n"),
  };
}

const count = (n: number, bg: string, fg: string) =>
  n
    ? `<span style="display:inline-block;min-width:24px;text-align:center;background:${bg};color:${fg};font-size:12px;font-weight:700;padding:3px 0;border-radius:999px;margin-left:5px">${n}</span>`
    : "";

// The line under each service: what the automation did or will do for it.
function nextEmail(plan: PlanCheck): string {
  const leader = plan.leaders[0];
  if (!leader) {
    return "No worship leader";
  }
  const who = esc(firstName(leader.name));
  const s = plan.state;
  if (s.reminder) {
    return `${who} got a reminder on ${shortDate(s.reminder)}`;
  }
  if (s.first || s.noSongs) {
    return `${who} was emailed on ${shortDate((s.first ?? s.noSongs)!)}`;
  }
  if (!plan.songs.length && plan.days > 7) {
    return `${who} gets an email on ${shortDate(minusDays(plan.date, 7))} if it's still empty`;
  }
  return "";
}

function serviceCard(plan: PlanCheck): string {
  const open = plan.songs.filter(isOpen);
  const clean = plan.songs.filter((s) => !isOpen(s));
  const status = !plan.songs.length
    ? `<span style="font-size:12px;font-weight:700;color:#4a5045;background:#eceee7;padding:4px 9px;border-radius:999px">No songs</span>`
    : open.length
      ? `<span style="font-size:12px;font-weight:700;color:${C.must};background:#fbe4e2;padding:4px 9px;border-radius:999px">${open.length} to fix</span>`
      : `<span style="font-size:12px;font-weight:700;color:${C.green};background:#e5eedb;padding:4px 9px;border-radius:999px">Ready</span>`;
  const leader = plan.leaders.map((l) => esc(firstName(l.name))).join(", ");
  const rows = open
    .map(
      (s) =>
        `<tr><td style="border-top:1px solid ${C.line};padding:12px 18px"><a href="${esc(s.url)}" style="text-decoration:none;color:${C.ink};display:block">` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td><div style="font-size:15px;font-weight:600">${esc(s.title)}</div><div style="font-size:13px;color:${C.muted}">${esc(s.arrangement)}</div></td>` +
        `<td align="right" style="white-space:nowrap">${count(s.must.length, C.must, "#ffffff")}${count(s.should.length, C.shouldBg, C.shouldInk)}</td></tr></table></a></td></tr>`,
    )
    .join("");
  const ready = clean.length
    ? `<tr><td style="border-top:1px solid ${C.line};padding:12px 18px;font-size:13px;line-height:1.45;color:${C.muted}"><span style="color:${C.green};font-weight:600">&#10003; ${clean.length} ready:</span> ${clean.map((s) => esc(s.title)).join(", ")}</td></tr>`
    : "";
  const note = nextEmail(plan);
  return card(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">` +
      `<tr><td style="padding:16px 18px 14px">${header(
        plan.date,
        plan.songs.length ? "dark" : "light",
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td><div style="font-size:16px;font-weight:700"><a href="${esc(plan.url)}" style="color:${C.ink};text-decoration:none">${esc(plan.title)}</a></div><div style="font-size:13px;color:${C.muted}">${leader ? `${leader} · ` : ""}in ${plural(plan.days, "day", "days")}</div></td><td align="right">${status}</td></tr></table>`,
      )}</td></tr>` +
      rows +
      ready +
      (note
        ? `<tr><td style="padding:10px 18px;background:#f7f8f4;font-size:12px;color:${C.muted};border-radius:0 0 16px 16px">${note}</td></tr>`
        : "") +
      `</table>`,
    "0",
  );
}

export function overviewEmail(plans: PlanCheck[]): Mail {
  const songs = plans.flatMap((p) => p.songs);
  const open = songs.filter(isOpen);
  const must = songs.reduce((n, s) => n + s.must.length, 0);
  const should = songs.reduce((n, s) => n + s.should.length, 0);
  const subject = open.length
    ? `${plural(open.length, "song", "songs")} to fix in the next 2 weeks`
    : "All songs ready for the next 2 weeks";
  const preheader = plans
    .map((p) => {
      const n = p.songs.filter(isOpen).length;
      return `${shortDate(p.date)}: ${p.songs.length ? (n ? plural(n, "song", "songs") : "ready") : "no songs yet"}`;
    })
    .join(" · ");
  const summary = card(
    `<div style="font-size:40px;font-weight:800;line-height:1">${open.length}</div>` +
      `<div style="font-size:16px;padding:6px 0 14px">${open.length === 1 ? "song" : "songs"} to fix before ${open.length === 1 ? "it goes" : "they go"} on the screen</div>` +
      `<span style="display:inline-block;background:${C.must};color:#ffffff;padding:5px 11px;border-radius:999px;font-size:13px;font-weight:600;margin-right:6px">${must} must fix</span>` +
      `<span style="display:inline-block;background:${C.shouldBg};color:${C.shouldInk};padding:5px 11px;border-radius:999px;font-size:13px;font-weight:600">${should} should fix</span>`,
    "20px",
  );
  const text = plans
    .map((p) =>
      [
        `${shortDate(p.date)} · ${p.title} · ${p.leaders.map((l) => l.name).join(", ") || "No worship leader"}`,
        ...(p.songs.length
          ? p.songs.map(
              (s) =>
                `  ${s.title}: ${s.must.length} must, ${s.should.length} should`,
            )
          : ["  No songs yet"]),
      ].join("\n"),
    )
    .join("\n\n");
  return {
    subject,
    html: page(
      preheader,
      summary +
        (plans.length
          ? plans.map(serviceCard).join("")
          : card(`No services in the next 2 weeks.`)) +
        footnote(
          `Red = must fix, yellow = should fix. Tap a song to open it in Planning Center. You get this every Monday.`,
        ),
    ),
    text,
  };
}
