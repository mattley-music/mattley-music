// The part of the disc that can be touched: a drag around the waveform moves through the track, the name leads to SoundCloud.
// It is invisible and lies on what print.js draws. SoundCloud's rules ask for name, source and link wherever a track is played.
import { createPrint, MIDDLE } from "./print.js";

/** `link` is the plain link in the page, which this replaces. `track` comes from soundcloud.js. `mesh` belongs on the disc. */
export function createRing(box, link, track) {
    const name = `${link.dataset.by} – ${link.textContent.trim()}`;
    const { mesh, uniforms, setWave } = createPrint(name, "Listen on SoundCloud");
    // A waveform that the page brings along is simply there, one that comes later grows
    if (link.dataset.wave) {
        track.wave = link.dataset.wave.match(/../g).map((n) => n / 99);
        uniforms.uGrown.value = 1;
        setWave(track.wave);
    }
    box.insertAdjacentHTML("beforeend", `<svg class="disc-ring" viewBox="-100 -100 200 200">
<a target="_blank" rel="noopener"><circle r="55.5" fill="none" stroke="transparent" stroke-width="13"/></a>
<circle class="disc-seek" r="${MIDDLE}" fill="none" stroke="transparent" stroke-width="32" role="slider" tabindex="0" aria-label="Position in the track" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"/></svg>`);
    const svg = box.lastElementChild;
    const slider = svg.querySelector(".disc-seek");
    const out = svg.querySelector("a");
    out.setAttribute("href", link.href);
    out.setAttribute("aria-label", `${name}, listen on SoundCloud`);
    link.remove();

    let drawn = track.wave;
    let hold = null;

    const partAt = (e) => {
        const r = svg.getBoundingClientRect();
        const a = Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) / (Math.PI * 2);
        return Math.min(0.999, (a + 1) % 1);
    };
    slider.addEventListener("pointerdown", (e) => {
        hold = partAt(e);
        slider.setPointerCapture(e.pointerId);
    });
    slider.addEventListener("pointermove", (e) => hold !== null && (hold = partAt(e)));
    slider.addEventListener("pointerup", () => {
        if (hold !== null) track.seek(hold);
        hold = null;
    });
    slider.addEventListener("pointercancel", () => (hold = null));
    slider.addEventListener("keydown", (e) => {
        const by = { ArrowLeft: -30, ArrowDown: -30, ArrowRight: 30, ArrowUp: 30 }[e.key];
        if (!by) return;
        e.preventDefault();
        track.skip(by);
    });

    return {
        mesh,
        /** The spot a finger or mouse is holding right now, 0 to 1, or null. */
        get hold() { return hold; },
        draw(dt, label) {
            if (drawn !== track.wave) setWave((drawn = track.wave));
            if (drawn) uniforms.uGrown.value = Math.min(1, uniforms.uGrown.value + dt / 1.4);
            uniforms.uLit.value = out.matches(":hover, :focus-visible") ? 1 : 0;
            const part = hold ?? (track.duration ? track.position / track.duration : 0);
            if (part === uniforms.uPlayed.value) return;
            uniforms.uPlayed.value = part;
            slider.setAttribute("aria-valuenow", Math.round(part * 100));
            slider.setAttribute("aria-valuetext", label);
        },
    };
}
