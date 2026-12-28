// The links to Instagram & co. as small pieces of liquid chrome. They are drawn into the logo's own picture: no second canvas,
// and the same time, light and wave. The links themselves are normal <a> elements, their <svg> gives the shape.
import { CHROME } from "../../logo-3d/src/chrome.js";
import { finishProgram } from "../../logo-3d/src/logo3d.js";
import { distanceFields } from "./lettering.js";

const ICON = 24; // the svg's viewBox
const ROOM = 38; // with space around for turning
const TEXELS = 5; // per unit
const N = ROOM * TEXELS;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
uniform vec2 uFrom;
uniform float uSize, uLayer, uTime, uPhase, uLit, uHasVideo;
uniform vec3 uTint;
uniform mat3 uTurn;
uniform sampler2DArray uShapes;
uniform sampler2D uVideo;
out vec4 color;
const float TAN = .14, ROOM = ${ROOM}., TUBE = 1.25;

float map(vec3 p) {
    // The wave of the logo, on its way through the row
    p.y += .42 * sin(p.x * .19 - uTime * 1.15 - uPhase);
    p.x += .22 * sin(p.y * .24 + uTime * .9 + uPhase);
    float d = texture(uShapes, vec3(vec2(p.x, -p.y) / ROOM + .5, uLayer)).r;
    // Round like a tube at the edge, large areas bulge like the platter
    float thick = 1.45 + 1.5 * smoothstep(.6, 6.5, -d);
    return (length(vec2(max(d + TUBE, 0.) / TUBE, p.z / thick)) - 1.) * TUBE;
}
vec3 normalAt(vec3 p) {
    vec2 e = vec2(.09, -.09);
    return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}
float club(vec3 r) { return texture(uVideo, vec2(.5 + r.x * .45, .5 + r.y * .45)).r * uHasVideo; }
${CHROME}
void main() {
    float dist = ROOM * .5 / TAN, pixel = ROOM / uSize;
    vec3 rd = normalize(vec3(((gl_FragCoord.xy - uFrom) / uSize * 2. - 1.) * TAN, -1.));
    vec3 o = uTurn * vec3(0., 0., dist), d = uTurn * rd;
    float t = dist - 19., end = dist + 19., best = 1e3, at = t;
    for (int i = 0; i < 72 && t < end; i++) {
        float f = map(o + d * t);
        if (f < best) { best = f; at = t; }
        if (f < .01) break;
        t += f * .7;
    }
    // A soft shadow keeps them readable on bright club lights
    float cover = 1. - smoothstep(0., pixel * 1.2, best - .01), shadow = .5 * exp(-max(best, 0.) * .9) * step(best, 6.);
    if (cover <= 0.) { color = vec4(0., 0., 0., shadow * smoothstep(6., 4., best)); return; }
    vec3 p = o + d * at, n = normalAt(p);
    // Broad faces are shaded as if they bulged like a droplet
    n = normalize(n + vec3(p.xy * vec2(.030, .050), 0.) * abs(n.z));
    vec3 c = shade(n * uTurn, rd, .75) * mix(.92, 1.12, uLit) + uTint * uLit * .16;
    color = vec4(min(c, 1.), 1.) * cover + vec4(0., 0., 0., shadow * (1. - cover));
}`;

/** The shape of an icon as a distance field. Its paths are filled or stroked, those with the class "cut" are taken away. */
function shapeOf(svg) {
    const canvas = Object.assign(document.createElement("canvas"), { width: N, height: N });
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const edge = ((ROOM - ICON) / 2) * TEXELS;
    g.setTransform(TEXELS, 0, 0, TEXELS, edge, edge);
    g.lineCap = g.lineJoin = "round";
    for (const e of svg.querySelectorAll("path")) {
        const path = new Path2D(e.getAttribute("d"));
        g.globalCompositeOperation = e.classList.contains("cut") ? "destination-out" : "source-over";
        g.lineWidth = +e.getAttribute("stroke-width");
        if (g.lineWidth && e.hasAttribute("stroke-width")) g.stroke(path);
        else g.fill(path);
    }
    const [fine, calm] = distanceFields(g, N, N, [2, 7]);
    // The middle of broad areas is melted more, or folds would show where the distances from two sides meet
    return fine.map((d, i) => {
        const deep = Math.min(1, Math.max(0, (-d / TEXELS - 0.9) / 1.4));
        return (d + (calm[i] - d) * deep) / TEXELS;
    });
}

/** For createLogo3D's `extra`. `links` are the <a> elements, each with an <svg>. */
export const createSocial = (nav) => ({ fragment: FRAGMENT, draw: (gl, { canvas, program, tint, videoUnit }) => {
    const links = [...nav.querySelectorAll("a")];
    // The shapes first: meanwhile the browser finishes the program
    const drawn = links.map((a) => shapeOf(a.querySelector("svg")));
    gl.useProgram(finishProgram(gl, program));
    const u = Object.fromEntries(["uFrom", "uSize", "uLayer", "uTime", "uPhase", "uLit", "uHasVideo", "uTint", "uTurn", "uShapes", "uVideo"].map((n) => [n, gl.getUniformLocation(program, n)]));
    const shapes = new Float32Array(N * N * links.length);
    links.forEach((a, i) => shapes.set(drawn[i], i * N * N));
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R16F, N, N, links.length, 0, gl.RED, gl.FLOAT, shapes);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.LINEAR);
    gl.uniform1i(u.uShapes, 2);
    gl.uniform1i(u.uVideo, videoUnit);
    gl.uniform3fv(u.uTint, [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255));

    const icons = links.map((link) => {
        const icon = { link, lit: 0, goal: 0, spin: 0, box: null };
        const on = () => {
            if (icon.goal) return;
            icon.goal = 1;
            icon.spin += Math.PI * 2; // one turn, like a coin
        };
        const off = () => (icon.goal = link.matches(":hover, :focus-visible") ? 1 : 0);
        link.addEventListener("pointerenter", on);
        link.addEventListener("focus", () => link.matches(":focus-visible") && on());
        for (const name of ["pointerleave", "blur", "pointercancel"]) link.addEventListener(name, off);
        return icon;
    });
    nav.classList.add("is-chrome");
    let last = performance.now();

    return {
        layout(ratio) {
            const o = canvas.getBoundingClientRect();
            for (const icon of icons) {
                const r = icon.link.getBoundingClientRect();
                const size = Math.round(((r.width * ROOM) / ICON) * ratio);
                icon.box = [Math.round((r.left + r.width / 2 - o.left) * ratio - size / 2), Math.round((o.bottom - r.top - r.height / 2) * ratio - size / 2), size];
            }
        },
        draw({ time, hasVideo, still }) {
            const now = performance.now();
            const dt = Math.min((now - last) / 1000, 0.05);
            last = now;
            gl.useProgram(program);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(u.uTime, time);
            gl.uniform1f(u.uHasVideo, hasVideo ? 1 : 0);
            icons.forEach((icon, i) => {
                if (!icon.box) return;
                icon.lit += (icon.goal - icon.lit) * (1 - Math.exp(-dt * 9));
                icon.spin = still ? 0 : icon.spin * Math.exp(-dt * 3.4);
                const [x, y, size] = icon.box;
                // Each one sways a moment after its neighbour, so a wave seems to pass through the row
                const phase = i * 0.8;
                const yaw = icon.spin + (still ? -0.25 : 0.38 * Math.sin(time * 0.85 - phase));
                const pitch = still ? 0.08 : 0.13 * Math.sin(time * 0.62 - phase + 1);
                const lift = still ? 0 : Math.sin(time * 1.15 - phase) * size * 0.022;
                const [c, s, a, b] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
                gl.viewport(x, y, size, size);
                gl.uniform2f(u.uFrom, x, y + lift);
                gl.uniform1f(u.uSize, size);
                gl.uniform1f(u.uLayer, i);
                gl.uniform1f(u.uPhase, phase);
                gl.uniform1f(u.uLit, icon.lit);
                gl.uniformMatrix3fv(u.uTurn, false, [c, b * s, -a * s, 0, a, b, s, -b * c, a * c]);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            });
            gl.disable(gl.BLEND);
        },
    };
} });
