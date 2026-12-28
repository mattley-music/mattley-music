// Turns the entries of the Google Calendar, as scripts/get-events.js saves them, into what the page shows.
const COUNTRY = /^(germany|deutschland|austria|österreich|switzerland|schweiz|suisse|france|frankreich|italy|italien|italia|spain|spanien|españa|netherlands|niederlande|nederland|belgium|belgien|luxembourg|luxemburg|poland|polen|czechia|tschechien|denmark|dänemark|uk|united kingdom|vereinigtes königreich|usa)$/i;
const ZONE = "Europe/Berlin";

/** "TBA", "Location folgt", "?": something that is not known yet counts as not there. */
const OPEN = /\b(tb[acd]|to be (announced|confirmed)|folgt|noch offen|unbekannt|unknown)\b|\bt\.\s?b\.\s?[acd]\b|^[\s?.–-]*$/i;
const LINK = /https?:\/\/[^\s"'<>]+/;

/**
 * Finds club and city in a location as Google writes it, "Club, Street 1, 89077 Ulm, Germany", or typed by hand,
 * "Club, Ulm", "Club | Ulm" or "Club - Ulm". Text without any of these signs is taken as one name, "Uni Ulm".
 * Whatever is missing or not known yet comes back empty.
 */
export function readPlace(text = "") {
    const parts = text.split(/\s*[,|\n]\s*|\s+[–-]\s*|[–-]\s+/).filter((p) => !OPEN.test(p) && !LINK.test(p));
    if (parts.length && COUNTRY.test(parts.at(-1))) parts.pop();
    // Without the postal code: 89077 Ulm, A-1020 Wien, 1012 AB Amsterdam
    const city = (parts.at(-1) ?? "").replace(/^([a-z]{1,2}-)?\d{4,5}\s+([A-Z]{2}\s+)?/i, "");
    return { city, venue: parts.length > 1 ? parts[0] : "" };
}

/**
 * Many entries have club and city in their notes instead: "Gleis 44 - Ulm", "Roxy | Ulm", "Uni Ulm". Any other note, such as
 * "Hotel is booked", is not meant for the page, so only a short line that is built like this counts.
 */
function isPlace(line) {
    if (line.length > 60 || LINK.test(line) || /[:€$!?]|\d\s*(uhr|h|pm|am|min|euro)\b/i.test(line)) return false;
    const parts = line.split(/\s*\|\s*|\s+[–-]\s*|[–-]\s+/);
    // A city: one to three words with capital letters
    return parts.length > 1 ? /^\p{Lu}[\p{L}.]*([\s-]\p{Lu}[\p{L}.]*){0,2}$/u.test(parts.at(-1)) : /^\p{Lu}.*[\s-]Ulm$/u.test(line);
}

/** Reads "Playtime: 00:00 – 02:00", also "Set time 0-2 Uhr" or only a start. Gives "00:00 – 02:00", or nothing. */
export function readSet(line) {
    const found = line.match(/^(?:play\s?time|set\s?time|set|spielzeit)\s*:?\s*(?:ca\.?|ab|from|um)?\s*(\d.*)$/i)?.[1];
    const times = [...(found ?? "").matchAll(/(\d{1,2})(?:[:.](\d\d))?/g)].slice(0, 2).filter(([, h, m = 0]) => h <= 24 && m < 60);
    return times.map(([, h, m = "00"]) => `${h.padStart(2, "0")}:${m}`).join(" – ");
}

/** The link behind the word "Tickets", in the same line or the next. Other links in the notes are not for the page. */
function readTicket(lines) {
    const at = lines.findIndex((l) => /ticket|vvk|vorverkauf/i.test(l));
    if (at < 0) return;
    const text = [lines[at], lines[at + 1] ?? ""];
    const link = text.map((l) => l.match(LINK)?.[0]).find(Boolean) ?? text[0].match(/(?<![\w@.])([a-z\d-]+\.)+[a-z]{2,}(\/\S*)?/i)?.[0];
    return link && (/^http/.test(link) ? link : `https://${link}`).replace(/[).,;]+$/, "");
}

/** Notes as plain lines. Google sends them with some HTML in them. */
const readNotes = (text) => (text === "No notes available" ? "" : text)
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, "$2 $1")
    .replace(/<br\s*\/?>|<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .split("\n").map((l) => l.trim()).filter(Boolean);

/** Only the start is needed. Everything else may be missing: then it is empty here and simply not on the page. */
export function readEvent(entry, lang = "en-GB") {
    const { start, end } = entry;
    const [name, location, description] = ["summary", "location", "description"].map((k) => (entry[k] ?? "").trim());
    const wholeDay = !start.includes("T");
    const day = new Date(wholeDay ? `${start}T12:00:00Z` : start);
    const berlin = new Intl.DateTimeFormat("sv-SE", { timeZone: ZONE }).format(day); // 2027-01-06
    // Only the day counts. The times in the calendar are for planning, so a date stays until the following morning.
    const over = Math.max(end ? new Date(end) : 0, +new Date(`${berlin}T00:00:00Z`) + 32 * 3600e3);
    const say = (options) => new Intl.DateTimeFormat(lang, { timeZone: ZONE, ...options }).format(day);
    const far = day - Date.now() > 300 * 86400e3;
    const notes = readNotes(description);
    const known = readPlace(location);
    const place = known.city ? known : readPlace(notes.find(isPlace));
    return {
        over, iso: berlin, name: OPEN.test(name) ? "" : name, ticket: readTicket(notes), ...place,
        // A map only helps with more than the name of a city
        map: known.venue && `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`,
        weekday: say({ weekday: "short" }),
        date: say({ day: "numeric", month: "short", ...(far && { year: "numeric" }) }),
        set: notes.map(readSet).find(Boolean),
    };
}

/** All dates that are not over yet, the next one first. */
export async function loadEvents(url, lang) {
    const answer = await fetch(url, { cache: "no-cache" });
    if (!answer.ok) throw new Error(`No dates: ${answer.status}`);
    // One entry that cannot be read must not take the others with it
    const read = (e) => {
        try {
            return [readEvent(e, lang)];
        } catch (error) {
            console.warn("Skipped a date:", error);
            return [];
        }
    };
    return (await answer.json()).flatMap(read).filter((e) => e.over > Date.now()).sort((a, b) => new Date(a.iso) - new Date(b.iso));
}
