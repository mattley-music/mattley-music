import { createLogo3D } from "../../logo-3d/src/logo3d.js";
import { ownClips, playClips } from "./clips.js";
import { createDates, listDates } from "./dates.js";
import { createDigicam } from "./digicam.js";
import { createDiscMan } from "./discman.js";
import { createFlipPhone } from "./flipphone.js";
import { unpackField } from "./field-pack.js";
import { reflectVideo } from "./look.js";
import { createSocial } from "./social.js";
import { prepareSurfaces } from "./surfaces.js";

const video = document.querySelector(".hero video");
const clips = [...document.querySelectorAll("video.lofi")];
// Worked out in the background while the logo starts, in the order they are needed
prepareSurfaces(["bottom", "slate", "splash", "deck", "lid", "headband", "pad", innerWidth / innerHeight > 0.95 ? "wide" : "tall", "flash", "phoneBody", "phoneLid"]);
await ownClips(clips).catch(console.warn);
/** Without 3D, a section shows its plain version from the style sheet. */
const build = async (section, make) => {
    try {
        return await make(section);
    } catch {
        section.classList.add("is-static");
        for (const e of section.querySelectorAll("[inert]")) e.inert = false;
    }
};

build(document.querySelector(".hero"), (hero) => (window.logo = createLogo3D(hero.querySelector(".logo canvas"), { video, tint: "#7833BA", field: unpackField(WORD_FIELD), extra: createSocial(hero.querySelector(".social")) }))).then(() => document.querySelector(".hero").classList.add("is-ready"));
reflectVideo(video);
// Visitors who prefer less motion keep the still poster images
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) playClips(clips, reflectVideo);

// The other objects are built one by one once the first screen is up and the browser has a quiet moment
const later = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 50);
const add = async (name, create) => {
    window[name] = await build(document.querySelector(`.${name}`), create);
    window[name]?.stage.start();
};
const listed = listDates(document.querySelector(".dates"));
later(async () => {
    await listed;
    await add("dates", createDates);
    await add("discman", createDiscMan);
    later(async () => {
        await add("digicam", createDigicam);
        later(() => add("flipphone", createFlipPhone));
    });
});
