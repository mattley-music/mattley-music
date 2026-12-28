// Fills this draft with the real dates: reads the public feed of the Google Calendar, which needs no key, and saves the
// upcoming entries in the same form as scripts/get-events.js does for the website. Run it with: npm run dates
import { readFileSync, writeFileSync } from "node:fs";

const id = readFileSync("../../scripts/get-events.js", "utf8").match(/calendarId: "([^"]+)"/)[1];
const answer = await fetch(`https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`);
if (!answer.ok) throw new Error(`Calendar: ${answer.status}`);
// Long lines are folded: a line break followed by a space
const feed = (await answer.text()).replace(/\r?\n[ \t]/g, "");

const events = [];
for (const [, entry] of feed.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)) {
    // Reminders inside an entry have a description of their own
    const own = entry.replace(/BEGIN:VALARM[\s\S]*?END:VALARM/g, "");
    const text = (name) => (own.match(new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*)$`, "m"))?.[1] ?? "").trim().replace(/\\n/gi, "\n").replace(/\\(.)/g, "$1");
    const time = (name) => {
        const [, y, m, d, h, min, s, z] = text(name).match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?/) ?? [];
        if (!h) return y && `${y}-${m}-${d}`;
        if (z) return `${y}-${m}-${d}T${h}:${min}:${s}Z`;
        throw new Error(`"${text("SUMMARY")}" has a time without a time zone this script knows`);
    };
    if (text("RRULE")) console.warn(`"${text("SUMMARY")}" repeats. Only its first date is read here, the website's script reads all.`);
    events.push({ start: time("DTSTART"), end: time("DTEND"), summary: text("SUMMARY"), location: text("LOCATION"), description: text("DESCRIPTION") || "No notes available" });
}
const upcoming = events.filter((e) => (e.end ?? e.start).slice(0, 10) >= new Date().toISOString().slice(0, 10)).sort((a, b) => new Date(a.start) - new Date(b.start)).slice(0, 10);
writeFileSync("src/media/dates.json", `${JSON.stringify(upcoming, null, 2)}\n`);
console.log(`${upcoming.length} upcoming of ${events.length} entries:`, upcoming.map((e) => `${e.start.slice(0, 10)} ${e.summary}`).join(", ") || "none");
