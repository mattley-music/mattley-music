// Distance fields of anything drawn on a 2D canvas. Needs no three.js, so the start screen can use it before that has loaded.

/** Squared distance to the nearest marked cell along one line (Felzenszwalb). */
function line(f, from, step, n, v, z, g) {
    for (let i = 0; i < n; i++) g[i] = f[from + i * step];
    let k = 0;
    v[0] = 0;
    z[0] = -1e20;
    z[1] = 1e20;
    for (let q = 1, s; q < n; q++) {
        do s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (q - v[k]) / 2;
        while (s <= z[k] && --k > -1);
        v[++k] = q;
        z[k] = s;
        z[k + 1] = 1e20;
    }
    for (let q = 0, k = 0; q < n; q++) {
        while (z[k + 1] < q) k++;
        f[from + q * step] = g[v[k]] + (q - v[k]) ** 2;
    }
}

function distances(f, w, h) {
    const n = Math.max(w, h);
    const [v, z, g] = [new Uint16Array(n), new Float64Array(n + 1), new Float64Array(n)];
    for (let x = 0; x < w; x++) line(f, x, w, h, v, z, g);
    for (let y = 0; y < h; y++) line(f, y * w, 1, w, v, z, g);
    return f;
}

/** Two soft passes, which melt sharp corners and the ridge along the middle of each stroke. */
function soften(d, w, h, r) {
    const t = new Float64Array(d.length);
    for (let pass = 0; pass < 2; pass++) {
        for (const [from, to, step, n, m, other] of [[d, t, 1, w, h, w], [t, d, w, h, w, 1]]) {
            for (let j = 0; j < m; j++) {
                // The sum over 2r + 1 neighbours moves along: one comes in, one goes out. Beyond the ends the outermost value counts.
                const first = j * other;
                const end = first + (n - 1) * step;
                let sum = from[first] * (r + 1);
                for (let k = 1; k <= r; k++) sum += from[Math.min(end, first + k * step)];
                for (let i = 0, at = first; i < n; i++, at += step) {
                    to[at] = sum / (2 * r + 1);
                    sum += from[i + r + 1 < n ? at + (r + 1) * step : end] - from[i >= r ? at - r * step : first];
                }
            }
        }
    }
    return d;
}

/** Distance to the outline of what is drawn on a 2D canvas, in its pixels, negative inside. Each of `melts` gives one version of it, with its corners rounded that much. */
export function distanceFields(g, w, h, melts) {
    const { data } = g.getImageData(0, 0, w, h);
    const [outside, inside] = [new Float64Array(w * h), new Float64Array(w * h)];
    for (let i = 0; i < w * h; i++) {
        const a = data[i * 4 + 3] / 255;
        outside[i] = a >= 1 ? 0 : a <= 0 ? 1e20 : Math.max(0, 0.5 - a) ** 2;
        inside[i] = a <= 0 ? 0 : a >= 1 ? 1e20 : Math.max(0, a - 0.5) ** 2;
    }
    distances(outside, w, h);
    distances(inside, w, h);
    const d = outside.map((o, i) => Math.sqrt(o) - Math.sqrt(inside[i]));
    return melts.map((r) => soften(d.slice(), w, h, r));
}
