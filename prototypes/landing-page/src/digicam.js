import { Group, PerspectiveCamera, Scene } from "three";
import { createDigicamModel } from "./digicam-model.js";
import { bulge, createMaterials } from "./look.js";
import { isHot, lightHalos } from "./halos.js";
import { createKeys } from "./keys.js";
import { CAMERAS } from "./shapes.js";
import { createStage } from "./stage.js";
import { loadSurfaces } from "./surfaces.js";
import { clamp, ease, span } from "./timeline.js";
import { createViewer } from "./viewer.js";

const FOV = 24;
const TAN = Math.tan((FOV * Math.PI) / 360);

/**
 * Fills a `.digicam` section with the camera. It turns from its lens to its display while it scrolls in, then its left and
 * right buttons flip through the pictures listed in `.digicam-photos`: an <li> with an <img> is a photo, an empty one a blank.
 */
export async function createDigicam(section) {
    const list = [...section.querySelectorAll(".digicam-photos li")];
    const viewer = createViewer(list.map((li) => li.querySelector("img")));
    // They are hidden behind the 3D picture, where a browser would never load them by itself. So: when the camera is one screen away.
    const near = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        for (const img of section.querySelectorAll("img")) img.loading = "eager";
    }, { rootMargin: "100%" });
    near.observe(section);
    const buttons = [section.querySelector(".digicam-back"), section.querySelector(".digicam-next")];
    const status = section.querySelector(".digicam-status");

    const scene = new Scene();
    const camera = new PerspectiveCamera(FOV, 1, 1, 200);
    const m = createMaterials({ dome: [0, 0] });
    const holder = new Group();
    scene.add(holder);
    const stage = createStage(section, { label: "A silver digital camera from the early 2000s showing pictures on its display", layout, step });
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const keys = createKeys(stage, buttons, 0.17);
    const models = {};
    const pointer = { x: 0, y: 0 };
    const sway = { x: 0, y: 0 };
    let model;
    let turn = 0;
    let used = false;

    const kindFor = (w, h) => (w / h > 0.95 ? "wide" : "tall");
    async function prepare(kind) {
        const made = createDigicamModel(m, kind, await loadSurfaces([kind, "flash"]), viewer.texture);
        made.group.rotation.x = Math.PI / 2;
        models[kind] = { ...made, kind };
    }

    function layout({ w, h }) {
        const kind = kindFor(w, h);
        // After turning a phone, the other version has to be made first. Until it is there, the old one stays.
        if (!models[kind]) prepare(kind).then(stage.resize);
        else if (model !== models[kind]) {
            model = models[kind];
            holder.clear().add(model.group);
        }
        const { w: bw, h: bh } = CAMERAS[model.kind];
        for (const k of [m.chrome, m.black]) k.uniforms.uDome.value.set(...bulge(bw, bh));
        camera.aspect = w / h;
        // Almost fills the screen, with a little air for the sway
        camera.position.z = Math.max(bh * 1.13, (bw * 1.09) / camera.aspect) / 2 / TAN + 1.3;
        camera.near = camera.position.z - 9;
        camera.far = camera.position.z + 9;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
    }

    function flip(side) {
        used = true;
        keys.press(side < 0 ? 0 : 1);
        viewer.turn(side);
        const alt = list[viewer.index].querySelector("img")?.alt;
        status.textContent = `Picture ${viewer.index + 1} of ${list.length}${alt ? `: ${alt}` : ""}`;
    }

    function draw(p, seconds) {
        const t = ease(p);
        const calm = still.matches ? 0 : 1;
        // Turns from lens to display, then only sways like something floating in water
        holder.rotation.set(sway.y * 0.05 * t + 0.1 * (1 - t) + calm * 0.012 * Math.sin(seconds * 0.9), Math.PI * 1.12 * (1 - t) + sway.x * 0.07 * t + calm * 0.02 * Math.sin(seconds * 0.6), calm * 0.006 * Math.sin(seconds * 0.7));
        holder.position.set(0, calm * 0.05 * Math.sin(seconds * 1.1) - 0.15 - 0.15 * t, 0);
        holder.scale.setScalar(1 - 0.07 * (1 - t) - 0.18 * Math.sin(Math.PI * clamp(p * 1.05)));
        // Until the first picture has been turned, "next" asks to be pressed
        lightHalos(model.halos, seconds, { on: span(p, 0.8, 0.95), rest: () => 0.8, hot: (i) => isHot(buttons[i]), calls: used || still.matches ? -1 : 1 });
        keys.place(model.keys, camera, p > 0.93);
        stage.render(scene, camera);
    }

    function step(dt, seconds) {
        const r = section.getBoundingClientRect();
        const h = stage.box.clientHeight;
        // Starts when the section is a third in view and is done shortly after it has settled
        const target = still.matches ? 1 : span(-r.top, -h * 0.65, Math.max(1, r.height - h) * 0.6);
        turn = still.matches ? 1 : turn + (target - turn) * (1 - Math.exp(-dt * 7));
        if (target === 1 && turn > 0.995) turn = 1;
        keys.step(dt);
        for (const k of ["x", "y"]) sway[k] += ((still.matches ? 0 : pointer[k]) - sway[k]) * (1 - Math.exp(-dt * 4));
        viewer.step(still.matches ? 1 : dt);
        draw(turn, seconds);
    }

    buttons.forEach((b, i) => b.addEventListener("click", () => flip(i ? 1 : -1)));
    section.addEventListener("keydown", (e) => {
        const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!side) return;
        e.preventDefault();
        flip(side);
    });
    stage.box.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const r = stage.box.getBoundingClientRect();
        pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
        pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    });
    stage.box.addEventListener("pointerleave", () => (pointer.x = pointer.y = 0));
    // On touch screens, a swipe across the camera flips pictures too
    let start = null;
    stage.canvas.style.touchAction = "pan-y";
    stage.canvas.addEventListener("pointerdown", (e) => (start = e.pointerType === "mouse" || turn < 0.93 ? null : e.clientX));
    stage.canvas.addEventListener("pointerup", (e) => {
        if (start !== null && Math.abs(e.clientX - start) > 40) flip(e.clientX < start ? 1 : -1);
        start = null;
    });

    await prepare(kindFor(stage.box.clientWidth, stage.box.clientHeight));
    return { stage, scene, viewer, flip, renderAt: draw };
}
