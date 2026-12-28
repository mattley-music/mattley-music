// The upcoming dates as a plain list in the page. Needs no three.js, so it stands there before the 3D parts have loaded.
import { loadEvents } from "./events.js";

const el = (tag, className, text, more) => Object.assign(document.createElement(tag), { className, textContent: text, ...more });
const link = (className, text, href) => el("a", className, text, { href, target: "_blank", rel: "noopener" });

/** One date as a list entry. All text comes from the calendar and is only ever inserted as text. */
function entry(e) {
    const li = el("li", "date", "");
    const when = el("time", "date-when", "", { dateTime: e.iso });
    when.append(el("span", "", e.weekday), " ", el("span", "", e.date));
    // Without a city the name of the event is the large word. Emojis cannot be drawn in chrome.
    const big = (e.city || e.name).replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]/gu, "").trim() || "TBA";
    const what = el("div", "date-what", "");
    if (e.venue) what.append(e.map ? link("date-venue", e.venue, e.map) : el("span", "date-venue", e.venue));
    if (e.city && e.name && e.name !== e.city) what.append(el("span", "date-name", e.name));
    if (e.set) what.append(el("span", "date-set", `Set time ${e.set}`));
    li.append(when, el("h3", "date-city", big));
    // Nothing to say beside the large word: then it gets that space too
    if (what.childNodes.length) li.append(what);
    else li.classList.add("is-bare");
    if (e.ticket) li.append(link("date-ticket", "Tickets", e.ticket));
    return li;
}

/** Writes the list. Works without 3D. Without an answer from the calendar the section disappears. */
export async function listDates(section) {
    const list = section.querySelector(".dates-list");
    try {
        const events = await loadEvents(section.dataset.src, section.dataset.lang);
        list.replaceChildren(...events.map(entry));
        if (!events.length) {
            const li = el("li", "date is-empty", "");
            li.append(el("h3", "date-city", "Soon"), el("p", "date-what", "No dates announced right now."));
            list.append(li);
        }
    } catch (e) {
        console.warn(e);
        section.hidden = true;
    }
}
