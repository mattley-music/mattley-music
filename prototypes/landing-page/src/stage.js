// What every 3D section needs: a sharp canvas that follows its section, and a loop that rests while it is out of view.
import { WebGLRenderer } from "three";
import { setTime } from "./look.js";

/** `clear` lets what lies behind the canvas show through. `smooth` is for models with hard edges and costs a lot of graphics memory. `layout(size)` runs after every change of size, `step(dt, seconds)` before every picture. */
export function createStage(section, { label, layout, step, clear = false, smooth = true }) {
    const box = section.querySelector(".stage");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label);
    const renderer = new WebGLRenderer({ canvas, antialias: smooth, alpha: clear });
    box.prepend(canvas);
    const size = { w: 1, h: 1 };
    let quality = 1;
    let awake = true;
    let slow = 0;

    function resize() {
        const { clientWidth: w, clientHeight: h } = box;
        if (!w || !h || !awake) return;
        Object.assign(size, { w, h });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(4e6 / (w * h))) * quality);
        renderer.setSize(w, h);
        layout(size);
    }

    let frame = 0;
    let last = 0;
    let seconds = 0;
    const loop = (now) => {
        frame = requestAnimationFrame(loop);
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        seconds += dt;
        setTime(seconds);
        step(dt, seconds);
        // Weak graphics chip: lower the resolution step by step until it runs smoothly
        slow = Math.max(0, slow + (dt > 0.024 ? 1 : -1));
        if (slow > 40 && quality > 0.55) {
            quality *= 0.82;
            slow = 0;
            resize();
        }
    };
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
            renderer.setSize(1, 1, false);
            return;
        }
        if (!awake) {
            awake = true;
            resize();
            step(0, seconds);
        }
        last = performance.now();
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
            return [((v.x + 1) / 2) * size.w, ((1 - v.y) / 2) * size.h];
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
