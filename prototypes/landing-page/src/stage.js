// What every 3D section needs: a sharp canvas that follows its section, and a loop that rests while it is out of view.
import { WebGLRenderer } from "three";
import { setTime } from "./look.js";

/**
 * Pictures that take longer than this (in ms) are too slow. An iPhone in Low Power Mode shows only 30 a second, however little
 * there is to draw. Then a lower resolution helps nothing, and the limit moves up for all sections instead.
 */
let limit = 24;
let weak = false; // a test has shown that a lower resolution helps on this device
const LOWEST = 0.55;
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** `clear` lets what lies behind the canvas show through. `smooth` is for models with hard edges and costs a lot of graphics memory. `layout(size)` runs after every change of size, `step(dt, seconds)` before every picture. `above(size)` gives the height in pixels that the canvas reaches out above its section. */
export function createStage(section, { label, layout, step, above = () => 0, clear = false, smooth = true }) {
    const box = section.querySelector(".stage");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label);
    const renderer = new WebGLRenderer({ canvas, antialias: smooth, alpha: clear });
    box.prepend(canvas);
    const size = { w: 1, h: 1, above: 0 };
    let quality = 1;
    let awake = true;
    let times = [];
    let test = null;

    function resize() {
        const { clientWidth: w, clientHeight: h } = box;
        if (!w || !h || !awake) return;
        Object.assign(size, { w, h });
        size.above = Math.ceil(above(size));
        const full = h + size.above;
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(4e6 / (w * full))) * quality);
        renderer.setSize(w, full);
        canvas.style.top = `${-size.above}px`;
        layout(size);
    }

    let frame = 0;
    let last = 0;
    let seconds = 0;
    const loop = (now) => {
        frame = requestAnimationFrame(loop);
        adapt(now - last);
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        seconds += dt;
        setTime(seconds);
        step(dt, seconds);
    };
    const setQuality = (q) => {
        quality = q;
        times = [];
        resize();
    };
    /** Weak graphics chip: a short test at the lowest resolution shows whether that helps. If so, it goes down step by step. */
    function adapt(ms) {
        times.push(ms);
        if (test) {
            // The first pictures after a change of size take longer
            if (times.length < 18) return;
            const helps = middle(times.slice(6)) < test.before * 0.85;
            const { quality: from, before } = test;
            test = null;
            if (helps) weak = true;
            else limit = before * 1.3;
            return setQuality(helps ? Math.max(LOWEST, from * 0.82) : from);
        }
        if (times.length < 48) return;
        const before = middle(times);
        if (before > limit && quality > LOWEST) {
            if (weak) return setQuality(Math.max(LOWEST, quality * 0.82));
            test = { quality, before };
            return setQuality(LOWEST);
        }
        times = [];
    }
    const watch = new ResizeObserver(() => {
        if (!awake) return;
        resize();
        step(0, seconds);
    });
    const seen = new IntersectionObserver(([e]) => {
        cancelAnimationFrame(frame);
        if (!e.isIntersecting) {
            // A full-size canvas holds up to 200 MB of graphics memory. Several of them at once can make a browser give up on the page.
            awake = false;
            if (test) quality = test.quality;
            test = null;
            renderer.setSize(1, 1, false);
            return;
        }
        if (!awake) {
            awake = true;
            resize();
            step(0, seconds);
        }
        last = performance.now();
        times = [];
        frame = requestAnimationFrame(loop);
    }, { rootMargin: "-1px" }); // the neighbour below the edge of the screen may rest too

    return {
        canvas, renderer, size, box,
        resize,
        start() {
            resize();
            watch.observe(box);
            seen.observe(section);
        },
        render: (scene, camera) => renderer.render(scene, camera),
        /** Screen position of a point in the scene, in CSS pixels. Changes the vector it is given. */
        toScreen(v, camera) {
            v.project(camera);
            return [((v.x + 1) / 2) * size.w, ((1 - v.y) / 2) * (size.h + size.above) - size.above];
        },
        destroy() {
            cancelAnimationFrame(frame);
            watch.disconnect();
            seen.disconnect();
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.remove();
        },
    };
}
