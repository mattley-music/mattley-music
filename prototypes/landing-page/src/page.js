import { createLogo3D } from "../../logo-3d/src/logo3d.js";
import { ownClips, playClips } from "./clips.js";
import { listDates } from "./dates-list.js";
import { unpackField } from "./field-pack.js";
import { createSocial } from "./social.js";

const hero = document.querySelector(".hero");
const video = hero.querySelector("video");
const clips = [...document.querySelectorAll("video.lofi")];
const REST = 400; // ms, as long as the live logo takes to fade in over its still picture, see page.html
/** Without 3D, a section shows its plain version from the style sheet. */
const build = async (section, make) => {
    try {
        return await make(section);
    } catch {
        section.classList.add("is-static");
        for (const e of section.querySelectorAll("[inert]")) e.inert = false;
    }
};

// First the logo, which starts in the pose of its still picture. While the graphics chip gets ready for it, the rest begins to load.
const listed = listDates(document.querySelector(".dates"));
const logo = build(hero, async () => {
    window.logo = await createLogo3D(hero.querySelector(".logo canvas"), { video, tint: "#7833BA", field: unpackField(WORD_FIELD), extra: createSocial(hero.querySelector(".social")), rest: REST });
    hero.classList.add("is-ready");
});
const objects = import("./objects.js");
const reflect = (clip) => objects.then((o) => o.reflectVideo(clip)).catch(() => {});

await ownClips(clips).catch(console.warn);
reflect(video);
// Visitors who prefer less motion keep the still poster images
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) playClips(clips, reflect);

// The other objects are built one by one once the first screen is up and the browser has a quiet moment
const later = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 50);
const add = async (name, create) => {
    window[name] = await build(document.querySelector(`.${name}`), async (section) => (await objects)[create](section));
    window[name]?.stage.start();
};
// Their shapes are worked out in the background, in the order they are needed
objects.then((o) => o.prepareSurfaces(["bottom", "slate", "splash", "deck", "lid", innerWidth / innerHeight > 0.95 ? "wide" : "tall", "flash", "phoneBody", "phoneLid"])).catch(console.warn);
await Promise.all([logo, listed]);
later(async () => {
    await add("dates", "createDates");
    await add("discman", "createDiscMan");
    later(async () => {
        await add("digicam", "createDigicam");
        later(() => add("flipphone", "createFlipPhone"));
    });
});
