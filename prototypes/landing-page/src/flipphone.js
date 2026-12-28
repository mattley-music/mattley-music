import { CanvasTexture, Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { createFlipPhoneModel } from "./flipphone-model.js";
import { inTurn, isHot, lightHalos } from "./halos.js";
import { createKeys } from "./keys.js";
import { bulge, createMaterials } from "./look.js";
import { PHONE } from "./shapes.js";
import { createStage } from "./stage.js";
import { loadSurfaces } from "./surfaces.js";
import { clamp, ease, span } from "./timeline.js";

const FOV = 24;
const TAN = Math.tan((FOV * Math.PI) / 360);
const HALF = -PHONE.hinge.z + PHONE.h / 2; // from the hinge to either end
const OPEN = 0.2; // the lid leans towards the visitor a little
const W = 980;
const H = 1040;
/** Where the two entries lie on the display, in its pixels: top and height. */
const ROWS = [[250, 250], [530, 250]];

/** The display: the same light and ink as on the Disc Man. `rows` are { label, text }. */
function createScreen(rows) {
    const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const g = c.getContext("2d");
    const texture = new CanvasTexture(c);
    texture.anisotropy = 8;
    let shown = "";
    const font = (size) => (g.font = `600 ${size}px Poppins, system-ui, sans-serif`);
    /** `light` from 0 (off) to 1, `active` is the entry that is pointed at. */
    const draw = (light, active) => {
        const time = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        const step = Math.round(light * 12) / 12;
        const key = `${step} ${active} ${time}`;
        if (key === shown) return;
        shown = key;
        g.globalAlpha = 1;
        g.fillStyle = "#0c0c12";
        g.fillRect(0, 0, W, H);
        g.globalAlpha = step;
        const glow = g.createLinearGradient(0, 0, W, H);
        glow.addColorStop(0, "#b6c3f8");
        glow.addColorStop(0.55, "#95AAEE");
        glow.addColorStop(1, "#8a92e6");
        g.fillStyle = glow;
        g.fillRect(0, 0, W, H);
        const ink = "#14122b";
        g.fillStyle = g.strokeStyle = ink;
        // Reception, time and battery
        for (let i = 0; i < 4; i++) g.fillRect(48 + i * 24, 104 - i * 15 - 18, 15, i * 15 + 18);
        font(62);
        g.textAlign = "center";
        g.fillText(time, W / 2, 106);
        g.lineWidth = 7;
        g.strokeRect(824, 50, 92, 50);
        g.fillRect(921, 64, 10, 22);
        for (let i = 0; i < 3; i++) g.fillRect(836 + i * 25, 62, 18, 26);
        g.fillRect(40, 150, W - 80, 5);
        g.textAlign = "left";
        rows.forEach(({ label, text }, i) => {
            const [y, h] = ROWS[i];
            if (i === active) g.beginPath(), g.roundRect(24, y, W - 48, h, 36), g.fill();
            g.fillStyle = i === active ? "#b6c3f8" : ink;
            font(52);
            g.fillText(label, 62, y + 90);
            // As large as the width allows
            font(100);
            font(Math.min(84, (100 * (W - 124)) / g.measureText(text).width));
            g.fillText(text, 62, y + 190);
            g.fillStyle = ink;
        });
        // What the two keys below do
        g.fillRect(0, H - 150, W, 150);
        g.fillStyle = "#b6c3f8";
        font(66);
        g.fillText("Write", 62, H - 52);
        g.textAlign = "right";
        g.fillText("Follow", W - 62, H - 52);
        texture.needsUpdate = true;
    };
    draw(0);
    return { texture, draw };
}

/** Fills the `.flipphone` section: a phone that flips open while it scrolls in and shows the contact details from the page. */
export async function createFlipPhone(section) {
    const links = [section.querySelector(".phone-mail"), section.querySelector(".phone-insta")];
    const buttons = [section.querySelector(".phone-key-mail"), section.querySelector(".phone-key-insta")];
    await document.fonts.load("600 84px Poppins").catch(() => {});
    const screen = createScreen(links.map((a) => ({ label: a.dataset.label, text: a.textContent })));
    const surfaces = await loadSurfaces(["phoneBody", "phoneLid"]);

    const scene = new Scene();
    const camera = new PerspectiveCamera(FOV, 1, 1, 200);
    const m = createMaterials({ dome: bulge(PHONE.w, PHONE.h) });
    const { group, swing, upper, keys: models, halos } = createFlipPhoneModel(m, surfaces, screen.texture);
    group.rotation.x = Math.PI / 2;
    const holder = new Group().add(group);
    scene.add(holder);
    const stage = createStage(section, { label: "A silver flip phone from the early 2000s that opens and shows the contact details", layout, step, clear: true });
    const keys = createKeys(stage, buttons, 0.12);
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0, y: 0 };
    const sway = { x: 0, y: 0 };
    const v = new Vector3();
    let turn = 0;
    let lift = 0;
    let closer = 0.3;

    function layout({ w, h }) {
        camera.aspect = w / h;
        // The links to the legal pages stay free: beside the phone on wide screens, below it on upright ones
        const free = w / h > 1 ? 0 : 64;
        const tall = (HALF * 2 * 1.06 * h) / (h - free);
        const d = Math.max(tall, (PHONE.w * 1.2) / camera.aspect) / 2 / TAN;
        closer = clamp(camera.aspect - 0.4, 0, 0.3);
        lift = (free / 2 / h) * d * TAN * 2;
        camera.position.z = d + 0.8;
        camera.near = d - 12;
        camera.far = d + 12;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
    }

    /** Lays the real links exactly over their lines on the display. */
    function place() {
        links.forEach((a, i) => {
            const [top, height] = ROWS[i];
            const at = (px, py) => {
                const [w, h] = [PHONE.screen.w - 0.3, PHONE.screen.h - 0.3];
                return stage.toScreen(v.set((px / W - 0.5) * w, PHONE.lidFace, PHONE.screen.z + (py / H - 0.5) * h).applyMatrix4(upper.matrixWorld), camera);
            };
            const [x0, y0] = at(24, top);
            const [x1, y1] = at(W - 24, top + height);
            a.style.cssText = `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px;padding:0 0 ${(y1 - y0) * 0.17}px ${(x1 - x0) * 0.04}px;font-size:${(x1 - x0) * 0.072}px`;
        });
    }

    function draw(p, seconds) {
        const t = ease(span(p, 0.12, 0.85));
        const calm = still.matches ? 0 : 1;
        // Closed it is half as long, so it may come closer
        const near = 1 + closer * (1 - t);
        const middle = PHONE.hinge.z * (1 - t);
        holder.rotation.set(sway.y * 0.05 * t + 0.16 * (1 - t) + calm * 0.012 * Math.sin(seconds * 0.9), sway.x * 0.08 * t - 0.5 * (1 - t) + calm * 0.02 * Math.sin(seconds * 0.6), 0.14 * (1 - t) + calm * 0.006 * Math.sin(seconds * 0.7));
        holder.scale.setScalar(near);
        holder.position.set(0, lift - middle * near + calm * 0.05 * Math.sin(seconds * 1.1), 0);
        // Flicks open and settles with a small bounce
        const bounce = Math.sin(clamp((t - 0.86) / 0.14) * Math.PI) * 0.06;
        swing.rotation.x = Math.PI + (OPEN - Math.PI) * t + bounce;
        const open = p > 0.88;
        section.classList.toggle("is-open", open);
        const active = links.findIndex((a, i) => isHot(a, buttons[i]));
        screen.draw(span(p, 0.6, 0.82), active);
        // The two take turns asking to be pressed
        lightHalos(halos, seconds, { on: span(p, 0.75, 0.9), rest: () => 0.8, hot: (i) => i === active, calls: still.matches ? -1 : inTurn(2, seconds) });
        keys.place(models, camera, open);
        if (open) place();
        stage.render(scene, camera);
    }

    function step(dt, seconds) {
        const r = section.getBoundingClientRect();
        const h = stage.box.clientHeight;
        // Starts when most of the section is in view and is done a little before the end of the page
        const target = still.matches ? 1 : span(-r.top, -h * 0.4, Math.max(1, r.height - h) * 0.75);
        turn = still.matches ? 1 : turn + (target - turn) * (1 - Math.exp(-dt * 7));
        if (target === 1 && turn > 0.995) turn = 1;
        keys.step(dt);
        for (const k of ["x", "y"]) sway[k] += ((still.matches ? 0 : pointer[k]) - sway[k]) * (1 - Math.exp(-dt * 4));
        draw(turn, seconds);
    }

    [...links, ...buttons].forEach((a, i) => a.addEventListener("click", () => keys.press(i % 2)));
    stage.box.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const r = stage.box.getBoundingClientRect();
        pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
        pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    });
    stage.box.addEventListener("pointerleave", () => (pointer.x = pointer.y = 0));

    return { stage, scene, renderAt: draw };
}
