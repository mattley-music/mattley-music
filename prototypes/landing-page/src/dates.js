// The upcoming dates: a plain list in the page, whose cities are drawn over in the logo's liquid chrome.
import { OrthographicCamera, Scene } from "three";
import { loadEvents } from "./events.js";
import { createWord } from "./lettering.js";
import { createStage } from "./stage.js";
import { clamp, ease } from "./timeline.js";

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

/** Draws the cities in chrome. Call it once the list is there. */
export async function createDates(section) {
    if (section.hidden) return;
    await document.fonts.load("600 84px Poppins").catch(() => {});
    const scene = new Scene();
    const camera = new OrthographicCamera(0, 1, 0, -1, -10, 10);
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const rows = [...section.querySelectorAll(".date")].map((li) => {
        const city = li.querySelector(".date-city");
        const word = createWord(city.textContent.toUpperCase());
        scene.add(word.mesh);
        return { li, city, word, grown: 0, lit: 0, y: 0 };
    });
    const stage = createStage(section, { smooth: false, label: "", layout, step });
    stage.canvas.removeAttribute("role");
    stage.canvas.removeAttribute("aria-label");
    stage.canvas.setAttribute("aria-hidden", "true");
    section.classList.add("is-chrome");

    function layout({ w, h }) {
        Object.assign(camera, { right: w, bottom: -h });
        camera.updateProjectionMatrix();
        const box = stage.box.getBoundingClientRect();
        for (const row of rows) {
            // A long name gets smaller letters
            row.city.style.fontSize = "";
            const range = document.createRange();
            range.selectNodeContents(row.city);
            const full = parseFloat(getComputedStyle(row.city).fontSize);
            const size = full * Math.min(1, row.city.clientWidth / range.getBoundingClientRect().width);
            if (size < full) row.city.style.fontSize = `${size}px`;
            const r = row.city.getBoundingClientRect();
            row.y = r.top - box.top + r.height / 2;
            row.word.place(r.left - box.left, row.y, size);
        }
    }

    function step(dt) {
        const top = stage.box.getBoundingClientRect().top;
        const screen = innerHeight;
        // The one that is pointed at lights up, otherwise the one nearest to the middle of the screen
        const middle = (row) => Math.abs(top + row.y - screen * 0.5);
        const chosen = rows.find(({ li }) => li.matches(":hover, :focus-within")) ?? rows.reduce((a, b) => (middle(b) < middle(a) ? b : a));
        for (const row of rows) {
            const at = (top + row.y) / screen;
            row.word.mesh.visible = at > -0.2 && at < 1.2;
            // Swells from drops to letters while it scrolls in, and stays like that
            row.grown = still.matches ? 1 : Math.max(row.grown, ease(clamp((1.05 - at) / 0.27)));
            const goal = row === chosen ? 1 : 0;
            row.lit = still.matches || dt === 0 ? goal : row.lit + (goal - row.lit) * (1 - Math.exp(-dt * 6));
            row.word.uniforms.uGrown.value = row.grown;
            row.word.uniforms.uLit.value = row.lit;
            row.li.classList.toggle("is-lit", row === chosen);
        }
        stage.render(scene, camera);
    }

    return { stage, rows };
}
