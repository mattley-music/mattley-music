// The light around every key that does something. It is the same on all three objects, so that one learns it once.
import { Mesh, PlaneGeometry } from "three";
import { haloMaterial } from "./look.js";

const BEAT = 2.6; // seconds

/** A flat ring of light for a key of radius `r`, facing up. `room` is how far its glow reaches. */
export function createHalo(r, room, options) {
    const halo = new Mesh(new PlaneGeometry(2 * (r + room), 2 * (r + room)).rotateX(-Math.PI / 2), haloMaterial(r, room, options).material);
    return halo;
}

/**
 * `on` from 0 to 1 is the light as a whole, `rest(i)` how bright a key glows by itself, `hot(i)` whether it is pointed at.
 * The key number `calls` breathes and sends out waves, which asks for a press. -1: none does.
 */
export function lightHalos(halos, seconds, { on, rest, hot, calls = -1 }) {
    const beat = (seconds % BEAT) / BEAT;
    halos.forEach((halo, i) => {
        const { uLit, uWave } = halo.material.uniforms;
        const level = i === calls ? 0.72 + 0.28 * Math.cos(beat * Math.PI * 2) : rest(i);
        uLit.value += (on * (hot(i) ? 1.25 : level) - uLit.value) * 0.2;
        uWave.value = i === calls && on === 1 ? Math.min(1, beat * 1.7) : 0;
        halo.visible = uLit.value > 0.003;
    });
}

/** The keys that take turns calling: the first, the second, and again. */
export const inTurn = (count, seconds) => Math.floor(seconds / BEAT) % count;

/** Whether the mouse or the keyboard is on one of these elements. */
export const isHot = (...elements) => elements.some((e) => e.matches(":hover, :focus-visible"));
