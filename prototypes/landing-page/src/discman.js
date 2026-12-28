import { Euler, Group, OrthographicCamera, PerspectiveCamera, Scene, Vector3, WebGLRenderTarget } from "three";
import { isHot, lightHalos } from "./halos.js";
import { createKeys } from "./keys.js";
import { bulge, createMaterials } from "./look.js";
import { createPlayer } from "./player.js";
import { createRing } from "./ring.js";
import { DISC } from "./shapes.js";
import { createTrack } from "./soundcloud.js";
import { createStage } from "./stage.js";
import { loadSurfaces } from "./surfaces.js";
import { CAMERA, CONTENT, ease, frameStack, LAYERS, LID, lifts, PLAY, POWER, span, track } from "./timeline.js";

const FOV = 22;
const RAD = Math.PI / 180;
const FADE = 500; // ms until the note is fully visible, as in sections.css
const LAMPS = [[-10, 24, 16], [18, 20, 4], [2, 26, -22]];

/**
 * Fills a `.discman` section with the player and ties it to scrolling. Its keys play the SoundCloud track that the link
 * `.disc-track` in the section points to.
 * `calm` (0 to 1) says how far the disc's reflections step back at the end, so that content on it stays readable.
 */
export async function createDiscMan(section, { calm = 0.55 } = {}) {
    const surfaces = await loadSurfaces(["bottom", "slate", "splash", "deck", "lid"]);
    const scene = new Scene();
    const camera = new PerspectiveCamera(FOV, 1, 1, 400);
    const m = createMaterials({ dome: bulge(13.8, 15.6), face: 0.85 });
    const { parts, display, shine } = createPlayer(m, surfaces);
    const player = new Group().add(...Object.values(parts));
    scene.add(player);

    const stage = createStage(section, { label: "A portable CD player that comes together from five pieces, then opens with the disc visible", layout, step, above, clear: true });
    const content = stage.box.querySelector(".disc-content");
    const buttons = ["back", "play", "next"].map((k) => section.querySelector(`.disc-${k}`));
    const keys = createKeys(stage, buttons, 0.14);
    const link = content.querySelector(".disc-track");
    const music = createTrack(link.dataset.track || link.href, content.querySelector(".disc-soundcloud"), showState, noticed);
    const ring = createRing(content, link, music);
    parts.disc.add(ring.mesh);
    const mini = section.querySelector(".disc-mini");
    const note = section.querySelector(".disc-note");
    const ask = note.querySelector(".disc-ask");
    const { signs, halos } = parts.deck.userData;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const v = new Vector3();
    const euler = new Euler(0, 0, 0, "YXZ");
    let view;
    let wide = true;
    let progress = 0;
    let opened = false;
    let angle = 0;
    let spin = 0; // 0 stands still, 1 is full speed
    let sweep = 0;
    let inView = true;
    let shownAt = 0;

    /** The open lid stands out above the section. How far, so that it is not cut off when somebody scrolls back up. */
    function above(size) {
        frame(size);
        camera.clearViewOffset();
        aim(1);
        const { swing } = parts.lid.userData;
        swing.rotation.x = -LID.angle;
        parts.lid.position.y = 0;
        swing.updateWorldMatrix(true, true);
        let top = 1;
        for (let a = 0; a < 6.28; a += 0.2) for (const y of [2.1, 3.5]) {
            top = Math.max(top, v.set(Math.cos(a) * 7, y, Math.sin(a) * 7).applyMatrix4(swing.children[0].matrixWorld).project(camera).y);
        }
        return ((top - 1) / 2) * size.h + (top > 1 ? 12 : 0);
    }

    function layout({ w, h, above }) {
        camera.setViewOffset(w, h, 0, -above, w, h + above);
    }

    function frame({ w, h }) {
        wide = w / h > 1;
        camera.aspect = w / h;
        const tan = Math.tan((FOV / 2) * RAD);
        const stops = CAMERA[wide ? "wide" : "tall"].map((s) => ({
            ...s, ...(s.stack === undefined ? { d: Math.max(s.fit[1], s.fit[0] / camera.aspect) / 2 / tan } : frameStack(s, camera.aspect, tan)),
        }));
        const on = (f) => track(stops.map((s) => s.p), stops.map(f));
        view = { az: on((s) => s.az), el: on((s) => s.el), roll: on((s) => s.roll), x: on((s) => s.at[0]), y: on((s) => s.at[1]), z: on((s) => s.at[2]), d: on((s) => s.d) };
    }

    function aim(p) {
        const [az, el, d] = [view.az(p) * RAD, view.el(p) * RAD, view.d(p)];
        euler.set(-el, az, view.roll(p) * RAD);
        camera.quaternion.setFromEuler(euler);
        camera.position.set(view.x(p) + Math.sin(az) * Math.cos(el) * d, view.y(p) + Math.sin(el) * d, view.z(p) + Math.cos(az) * Math.cos(el) * d);
        camera.near = d * 0.3;
        camera.far = d * 2.5;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
    }

    function pose(p, seconds) {
        const lift = lifts(p);
        // Loose pieces drift on the same slow wave that runs through the logo
        LAYERS.forEach(({ part, gap, from, to }, i) => {
            const loose = still.matches ? 0 : 1 - ease(span(p, from, to));
            const o = parts[part];
            o.position.y = lift[part] + loose * gap * 0.07 * Math.sin(seconds * 1.1 - i * 0.9);
            o.rotation.z = loose * 0.035 * Math.sin(seconds * 0.8 - i * 1.1);
            o.rotation.x = loose * 0.035 * Math.cos(seconds * 0.7 - i * 0.8);
        });
        // One full turn while it drops in, so the print ends upright. The print then stays put while the disc plays.
        const turn = Math.PI * 2 * ease(span(p, 0.2, 0.42));
        parts.disc.rotation.y = -angle - turn;
        ring.mesh.rotation.z = angle;
        parts.lid.userData.swing.rotation.x = -LID.angle * ease(span(p, LID.from, LID.to));
        m.glow.uniforms.uGlow.value = span(p, POWER - 0.12, POWER);

        lightKeys(p, seconds);
        // Like the real thing, it reads the disc before it plays: that is when SoundCloud loads
        const blink = still.matches || seconds % 1.2 < 0.75;
        if (p < POWER) display.draw({ on: false });
        else if (p < PLAY || music.state === "loading") display.draw({ on: true, text: "read", battery: 3 });
        else if (music.state === "error") display.draw({ on: true, text: "error", battery: 3 });
        else {
            const text = ring.hold === null && music.state === "paused" && !blink ? "" : clock();
            display.draw({ on: true, track: "01", text, sign: music.state === "playing" ? "play" : music.state === "paused" ? "pause" : blink && "play", battery: 3 });
        }
    }

    /** The light around the keys is on when they can be pressed. Until music plays, play asks to be pressed. */
    function lightKeys(p, seconds) {
        const waits = music.state !== "playing" && !still.matches;
        lightHalos(halos, seconds, { on: ready(p) ? 1 : 0, rest: (i) => (i === 1 ? 1 : 0.62), hot: (i) => isHot(buttons[i]), calls: waits ? 1 : -1 });
    }

    const two = (n) => String(n).padStart(2, "0");
    /** The time on the display: where the track is, or where a finger on the ring would jump to. */
    function clock() {
        const t = Math.floor((ring.hold === null ? music.position : ring.hold * music.duration) / 1000);
        return t < 6000 ? `${two(Math.floor(t / 60))}:${two(t % 60)}` : `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
    }

    /** Signs and labels that follow the track. */
    function showState({ state }) {
        const on = state === "playing" || state === "loading";
        signs.pause.visible = on;
        signs.play.visible = !on;
        for (const b of [buttons[1], mini]) {
            b.setAttribute("aria-label", on ? "Pause" : "Play");
            b.classList.toggle("is-playing", on);
        }
        ask.hidden = connected();
        note.querySelector(".disc-connected").hidden = !connected();
        showMini();
    }

    /** The music goes on while the visitor scrolls on. Then a small copy of the play key stays in the corner. */
    function showMini() {
        mini.hidden = !connected() || (inView && progress > PLAY);
    }

    /** Takes a picture of the play key for that copy, so it is made of the same metal. */
    function paintMini() {
        const size = 192;
        const target = new WebGLRenderTarget(size, size, { samples: 4 });
        const alone = new Scene();
        const key = parts.deck.userData.keys[1].children[0].clone();
        const { hit } = parts.deck.userData.keys[1].userData;
        const eye = new OrthographicCamera(-hit, hit, hit, -hit, 0.1, 10);
        eye.position.y = 5;
        eye.lookAt(0, 0, 0);
        alone.add(key);
        const { renderer } = stage;
        renderer.setRenderTarget(target);
        renderer.render(alone, eye);
        const data = new Uint8ClampedArray(size * size * 4);
        renderer.readRenderTargetPixels(target, 0, 0, size, size, data);
        renderer.setRenderTarget(null);
        target.dispose();
        const c = Object.assign(document.createElement("canvas"), { width: size, height: size });
        const g = c.getContext("2d");
        g.putImageData(new ImageData(data, size, size), 0, 0);
        // The picture arrives upside down
        g.globalCompositeOperation = "copy";
        g.setTransform(1, 0, 0, -1, 0, size);
        g.drawImage(c, 0, 0);
        mini.style.backgroundImage = `url(${c.toDataURL()})`;
    }

    function draw(p, seconds) {
        aim(p);
        pose(p, seconds);
        const quiet = 1 - calm * ease(span(p, 0.5, 0.7));
        // A disc looks the same from every side, so what shows its spin is the light running around on it
        shine.uColour.value = quiet * (0.8 + 0.5 * spin);
        shine.uShine.value = quiet * quiet;
        const [c, s] = [Math.cos(sweep), Math.sin(sweep)];
        LAMPS.forEach(([x, y, z], i) => shine.uLamps.value[i].set(x * c - z * s, y + parts.disc.position.y, x * s + z * c));
        stage.render(scene, camera);
        if (content) place(p);
        keys.place(parts.deck.userData.keys, camera, ready(p));
    }

    /** Keeps the content area exactly on the disc and hands its size to CSS. */
    function place(p) {
        const y = DISC.y + parts.disc.position.y;
        const [x0, y0] = stage.toScreen(v.set(0, y, 0), camera);
        const [x1] = stage.toScreen(v.set(DISC.radius, y, 0), camera);
        const st = content.style;
        st.setProperty("--disc", `${((x1 - x0) * 2).toFixed(1)}px`);
        st.setProperty("--hub", `${(((x1 - x0) * 2 * DISC.hole) / DISC.radius).toFixed(1)}px`);
        st.left = `${x0}px`;
        st.top = `${y0}px`;
        // On upright screens the note about SoundCloud hangs just below the player and never on its keys. No room there: on the lid.
        if (!wide) {
            const [, edge] = stage.toScreen(v.set(0, 0.9, 8.75), camera);
            const fits = edge + 10 + note.offsetHeight <= stage.size.h;
            note.style.transform = `translateY(${fits ? edge + 10 : 12}px)`;
        } else note.style.transform = "";
        const shown = p >= CONTENT;
        if (content.classList.contains("is-on") !== shown) {
            content.classList.toggle("is-on", shown);
            content.inert = !shown;
            note.classList.toggle("is-on", shown);
            note.inert = !shown;
            shownAt = performance.now();
        }
    }

    /** Whether the note about SoundCloud can be read right now. Coming back from below, the keys appear before a note on the lid does. */
    function noticed() {
        if (!note.classList.contains("is-on") || performance.now() - shownAt < FADE) return false;
        const { top, bottom, height } = ask.getBoundingClientRect();
        return height > 0 && top > -2 && bottom < innerHeight + 2;
    }

    /** Pressing a key is the consent to load SoundCloud. So until that has happened, they only work while the note can be read. */
    const connected = () => music.state !== "idle" && music.state !== "error";
    const ready = (p) => (connected() ? p > PLAY : noticed());

    function step(dt, seconds) {
        // Without motion the section is one screen high and shows the finished player
        const r = section.getBoundingClientRect();
        const h = stage.box.clientHeight;
        // It starts to come together just before the section has fully slid in
        const target = still.matches || opened ? 1 : span(-r.top, -h * 0.15, Math.max(1, r.height - h));
        // Follow the scroll with a little weight, like something that has mass
        progress = still.matches ? 1 : progress + (target - progress) * (1 - Math.exp(-dt * 7));
        // Coming together is a reveal, seen once. From then on it stays open and ready to play, also when somebody scrolls back up.
        if (progress > CONTENT) opened = true;
        // Spins up when the music starts and runs out slowly when it stops
        spin += ((music.state === "playing" ? 1 : 0) - spin) * (1 - Math.exp(-dt * 1.4));
        if (!still.matches) {
            angle += spin * 7 * dt;
            sweep += spin * 0.9 * dt;
        }
        keys.step(dt);
        ring.draw(still.matches ? 9 : dt, clock());
        showMini();
        draw(progress, seconds);
    }

    [() => music.skip(-30), music.toggle, () => music.skip(30)].forEach((act, i) => buttons[i].addEventListener("click", () => {
        keys.press(i);
        act();
    }));
    mini.addEventListener("click", music.toggle);
    note.querySelector("button").addEventListener("click", () => {
        music.close();
        buttons[1].focus({ preventScroll: true });
    });
    // Out of view the section rests, so this has to be noticed separately
    new IntersectionObserver(([e]) => {
        inView = e.isIntersecting;
        showMini();
    }, { threshold: 0.45 }).observe(stage.box);
    showState(music);
    paintMini();

    return { stage, scene, music, renderAt: draw };
}
