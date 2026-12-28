// What is printed on the disc: the track's waveform as a ring, one lap for the whole track, and its name around the hub.
// It is part of the 3D disc, so it tilts, turns and disappears under the lid with it. All measures: the disc's edge is at 100.
import { CanvasTexture, DataTexture, Mesh, RedFormat, RingGeometry, ShaderMaterial } from "three";
import { DISC } from "./shapes.js";

export const BARS = 180;
export const MIDDLE = 80; // where the waveform runs
const TEXT = 64; // the lettering lies within this radius
const SIZE = 6.4;

/** Writes along a circle: over the top, or along the bottom, where the letters point inwards. */
function arc(g, text, r, bottom, room) {
    g.font = `600 ${SIZE}px Poppins, system-ui, sans-serif`;
    // A long name gets smaller letters instead of running into the line below
    const small = Math.min(1, (room * 2 * Math.PI * r) / g.measureText(text).width);
    g.font = `600 ${SIZE * small}px Poppins, system-ui, sans-serif`;
    const all = g.measureText(text).width;
    const way = bottom ? -1 : 1;
    [...text].reduce((before, letter) => {
        const upTo = g.measureText(before + letter).width;
        const width = g.measureText(letter).width;
        g.save();
        g.rotate((way * (upTo - width / 2 - all / 2)) / r);
        g.fillText(letter, -width / 2, bottom ? r : -r);
        g.restore();
        return before + letter;
    }, "");
}

/** Returns the mesh to put on the disc, and what can change about it. */
export function createPrint(top, bottom) {
    const canvas = Object.assign(document.createElement("canvas"), { width: 2048, height: 2048 });
    const letters = new CanvasTexture(canvas);
    letters.flipY = false;
    letters.anisotropy = 8;
    const write = () => {
        const g = canvas.getContext("2d");
        const k = canvas.width / 2 / TEXT;
        g.setTransform(k, 0, 0, k, canvas.width / 2, canvas.width / 2);
        g.clearRect(-TEXT, -TEXT, TEXT * 2, TEXT * 2);
        g.fillStyle = "#fff";
        arc(g, top, 53.5, false, 0.62);
        arc(g, bottom, 58, true, 0.3);
        letters.needsUpdate = true;
    };
    document.fonts.load(`600 ${SIZE}px Poppins`).then(write, write);

    const wave = new DataTexture(new Uint8Array(BARS), BARS, 1, RedFormat);
    const uniforms = { uLetters: { value: letters }, uWave: { value: wave }, uPlayed: { value: 0 }, uGrown: { value: 0 }, uLit: { value: 0 } };
    const material = new ShaderMaterial({
        uniforms, transparent: true, depthWrite: false,
        vertexShader: `
varying vec2 vAt;
void main() {
    vAt = position.xy * vec2(1., -1.) * ${(100 / DISC.radius).toFixed(4)};
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
        fragmentShader: `
varying vec2 vAt;
uniform sampler2D uLetters, uWave;
uniform float uPlayed, uGrown, uLit;
void main() {
    float r = length(vAt), lap = fract(atan(vAt.x, -vAt.y) / 6.2831853);
    float soft = max(length(dFdx(vAt)), length(dFdy(vAt)));
    float i = floor(lap * ${BARS}.), off = (lap - (i + .5) / ${BARS}.) * 6.2831853;
    // The waveform rises out of a row of dots, running once around the disc
    float up = smoothstep(0., 1., uGrown * 2.2 - i / ${BARS}. * 1.2);
    float tall = .4 + texture2D(uWave, vec2((i + .5) / ${BARS}., .5)).r * 13. * up;
    float d = length(vec2(r * sin(off), max(0., abs(r - ${MIDDLE}.) - tall)));
    float bar = clamp((.575 - d) / soft + .5, 0., 1.) * min(1., 1.6 / soft) * (lap < uPlayed ? 1. : .36);
    vec2 uv = vAt / ${TEXT * 2}. + .5;
    float text = r < ${TEXT}. ? texture2D(uLetters, uv).a : 0.;
    gl_FragColor = vec4(mix(vec3(1.), vec3(.753, .541, .906), text * uLit), max(bar, text));
}`,
    });
    const mesh = new Mesh(new RingGeometry(DISC.hole + 0.1, 5.84, 128), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = DISC.y + 0.015;
    mesh.renderOrder = -1; // before the clear window of the lid above it
    return {
        mesh, uniforms,
        /** Loudness of the track in BARS steps from 0 to 1. */
        setWave(steps) {
            wave.image.data.set(steps.map((s) => s * 255));
            wave.needsUpdate = true;
        },
    };
}
