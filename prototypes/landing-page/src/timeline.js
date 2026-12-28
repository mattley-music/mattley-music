// The whole choreography in one place. Progress runs from 0 (section enters) to 1 (disc exposed).

/** Layers from bottom to top: gap to the layer below when exploded (cm), and when that gap closes. */
export const LAYERS = [
    { part: "core", gap: 4.2, from: 0.03, to: 0.2 },
    { part: "deck", gap: 5.4, from: 0.11, to: 0.29 },
    { part: "disc", gap: 4.4, from: 0.21, to: 0.38 },
    { part: "lid", gap: 4.8, from: 0.3, to: 0.48 },
];
export const PLUG = { gap: 5.5, from: 0.42, to: 0.55 };
export const LID = { from: 0.58, to: 0.8, angle: 1.72 };
export const POWER = 0.36;
export const PLAY = 0.48;
export const CONTENT = 0.85;

/**
 * Camera stops. az, el, roll in degrees. While parts are still apart (`stack`), the camera finds its own distance and
 * tilt, so that the whole remaining stack fills the screen, whatever its shape. Later stops look at a fixed point `at`
 * and keep a width and height of `fit` centimetres in view.
 */
const START = [
    { p: 0, az: -34, el: 21, stack: 1 },
    { p: 0.04, az: -31, el: 21, stack: 1 },
    { p: 0.1, az: -20, el: 23, stack: 0.95 },
    { p: 0.17, az: -8, el: 26, stack: 0.8 },
    { p: 0.24, az: 5, el: 28, stack: 0.6 },
    { p: 0.3, az: 16, el: 30, stack: 0.4 },
    { p: 0.4, az: 25, el: 31, stack: 0.1 },
];
export const CAMERA = {
    wide: [
        ...START,
        { p: 0.56, az: 27, el: 27, roll: 0, at: [4.6, 0.8, 1], fit: [34, 17.5] },
        { p: 0.6, az: 25, el: 30, roll: 0, at: [4.2, 1.2, 1], fit: [33, 17.5] },
        { p: 0.82, az: 0, el: 90, roll: 0, at: [0, 2.2, -0.2], fit: [19, 19.4] },
        { p: 1, az: 0, el: 90, roll: 0, at: [0, 2.2, -0.2], fit: [19, 19] },
    ],
    tall: [
        ...START,
        { p: 0.56, az: 24, el: 40, roll: 0, at: [0, 0.9, 0.6], fit: [20, 20] },
        { p: 0.6, az: 22, el: 43, roll: 0, at: [0, 1.2, 0.5], fit: [20, 20] },
        { p: 0.82, az: 0, el: 90, roll: 0, at: [0, 2.2, 0], fit: [14.8, 18] },
        { p: 1, az: 0, el: 90, roll: 0, at: [0, 2.2, 0], fit: [14.4, 18] },
    ],
};

/** How far each layer floats above its place at a given moment. */
export function lifts(p) {
    let y = 0;
    const out = { bottom: 0 };
    for (const l of LAYERS) out[l.part] = y += l.gap * (1 - ease(span(p, l.from, l.to)));
    return out;
}

/** Finds the view of the stack that fills a screen of this shape best. `stack` limits how far it may tilt sideways. */
export function frameStack({ p, az, el, stack }, aspect, tan) {
    const up = lifts(p);
    const r = Math.PI / 180;
    const [ca, sa, ce, se] = [Math.cos(az * r), Math.sin(az * r), Math.cos(el * r), Math.sin(el * r)];
    const points = [];
    for (const y of [-0.4, 1.3, up.core + 1, up.deck + 2.2, up.disc + 2.2, up.lid + 3.2]) {
        for (let a = 0; a < 6.28; a += 0.39) {
            // Round at the back, nearly square in front
            const square = Math.sin(a) > 0 && y < up.disc ? 1.22 : 1;
            const [x, z] = [Math.max(-6.9, Math.min(6.9, Math.cos(a) * 6.9 * square)), Math.min(8.7, Math.sin(a) * 6.9 * square * square)];
            points.push([x * ca - z * sa, y * ce - (x * sa + z * ca) * se, y * se + (x * sa + z * ca) * ce, x, y, z]);
        }
    }
    let best;
    for (let roll = 0; roll <= 66 * stack; roll += 2) {
        const [c, s] = [Math.cos(roll * r), Math.sin(roll * r)];
        let [d, cx, cy] = [90, 0, 0];
        // Nearer parts look larger, which again changes the distance: a few rounds settle it
        for (let i = 0; i < 6; i++) {
            const at = points.map(([x, y, z]) => [(x * c + y * s - cx) / (1 - z / d), (y * c - x * s - cy) / (1 - z / d)]);
            const [l, h, b, t] = [0, 0, 1, 1].map((i, k) => (k % 2 ? Math.max : Math.min)(...at.map((q) => q[i])));
            [d, cx, cy] = [(Math.max((h - l) / aspect, t - b) / 2 / tan) * 1.1, cx + (l + h) / 2, cy + (b + t) / 2];
        }
        if (!best || d < best.d) best = { d, roll, cx, cy, c, s };
    }
    // Middle of the picture, turned back into the room
    const [x, y] = [best.cx * best.c - best.cy * best.s, best.cx * best.s + best.cy * best.c];
    return { roll: best.roll, d: best.d, at: [x * ca - y * se * sa, y * ce, -x * sa - y * se * ca] };
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const span = (p, from, to) => clamp((p - from) / (to - from));
/** Starts gently, arrives gently. */
export const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

/** Smooth track through all stops without overshooting any of them. */
export function track(xs, ys) {
    const n = xs.length;
    const d = [];
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    const m = ys.map((_, i) => {
        if (i === 0 || i === n - 1) return 0;
        if (d[i - 1] * d[i] <= 0) return 0;
        const [h0, h1] = [xs[i] - xs[i - 1], xs[i + 1] - xs[i]];
        const [w0, w1] = [2 * h1 + h0, h1 + 2 * h0];
        return (w0 + w1) / (w0 / d[i - 1] + w1 / d[i]);
    });
    return (x) => {
        x = clamp(x, xs[0], xs[n - 1]);
        let i = 0;
        while (i < n - 2 && x > xs[i + 1]) i++;
        const h = xs[i + 1] - xs[i];
        const t = (x - xs[i]) / h;
        const [t2, t3] = [t * t, t * t * t];
        return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    };
}
