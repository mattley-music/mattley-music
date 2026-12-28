// The letters, taken 1:1 from the original artwork: client/src/assets/img/mattley.svg
export const LETTERS = [
    // M
    [[0, 0], [45.757, 0], [145.535, 173.274], [245.26, 0], [291.017, 0], [291.017, 225.837], [245.26, 225.837], [245.26, 92.107], [167.922, 225.946], [123.095, 225.946], [45.757, 92.107], [45.757, 225.837], [0, 225.837]],
    // A (no crossbar)
    [[338.032, 225.837], [468.133, 0], [514.766, 0], [645.25, 225.837], [592.871, 225.837], [491.449, 51.0855], [390.85, 225.837]],
    // T
    [[605.952, 0], [862.541, 0], [862.541, 45.7245], [757.071, 45.7245], [757.071, 225.891], [711.314, 225.891], [711.314, 45.7245], [605.952, 45.7245]],
    // T
    [[909.776, 0], [1166.37, 0], [1166.37, 45.7245], [1060.95, 45.7245], [1060.95, 225.891], [1015.19, 225.891], [1015.19, 45.7245], [909.776, 45.7245]],
    // L
    [[1213.76, 0], [1259.52, 0], [1259.52, 180.227], [1442.83, 180.227], [1442.83, 225.952], [1213.76, 225.952]],
    // E (three bars)
    [[1489.84, 0], [1718.89, 0], [1718.89, 45.7245], [1489.84, 45.7245]],
    [[1489.89, 89.598], [1719.34, 89.598], [1719.34, 135.323], [1489.89, 135.323]],
    [[1489.84, 180.227], [1718.89, 180.227], [1718.89, 225.952], [1489.84, 225.952]],
    // Y
    [[1766.02, 0], [1824.75, 0], [1900.01, 93.53], [1975.27, 0], [2034, 0], [1922.89, 138.05], [1922.89, 225.838], [1877.14, 225.838], [1877.14, 138.05]],
];

// Logo units: the full logo is 256 wide
export const WORD_WIDTH = 196.638;
const WORD_HEIGHT = 21.85;

/** Moves every edge of a clockwise-on-screen polygon inwards by `d`. */
function inset(pts, d) {
    const n = pts.length;
    let area = 0;
    pts.forEach(([x, y], i) => (area += x * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * y));
    const side = area > 0 ? d : -d;
    const edges = pts.map(([x, y], i) => {
        const [x2, y2] = pts[(i + 1) % n];
        const l = Math.hypot(x2 - x, y2 - y);
        const dx = (x2 - x) / l;
        const dy = (y2 - y) / l;
        return [x - dy * side, y + dx * side, dx, dy];
    });
    return pts.map((_, i) => {
        const [ax, ay, adx, ady] = edges[(i + n - 1) % n];
        const [bx, by, bdx, bdy] = edges[i];
        const t = ((bx - ax) * bdy - (by - ay) * bdx) / (adx * bdy - ady * bdx);
        return [ax + adx * t, ay + ady * t];
    });
}

function polygonDistance(pts, x, y) {
    let best = Infinity;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[i];
        const ex = pts[j][0] - ax;
        const ey = pts[j][1] - ay;
        const wx = x - ax;
        const wy = y - ay;
        const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
        best = Math.min(best, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
        if (ay > y !== pts[j][1] > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
    }
    return (inside ? -1 : 1) * Math.sqrt(best);
}

/**
 * The wordmark as a distance field: every texel holds how far it is from the letters' edge (negative inside).
 * Outer corners come out rounded, and a light blur melts the inner ones, as surface tension would.
 */
export function wordField({ texelsPerUnit = 4, pad = 8, round = 1.6 } = {}) {
    const s = WORD_WIDTH / 2034;
    const polys = LETTERS.map((pts) => inset(pts.map(([x, y]) => [x * s, y * s]), round));
    const boxes = polys.map((p) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0]))]);
    const w = Math.ceil((WORD_WIDTH + pad * 2) * texelsPerUnit);
    const h = Math.ceil((WORD_HEIGHT + pad * 2) * texelsPerUnit);
    let data = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
            const x = (i + 0.5) / texelsPerUnit - pad;
            const y = (j + 0.5) / texelsPerUnit - pad;
            let d = Infinity;
            polys.forEach((p, k) => {
                if (x > boxes[k][0] - d && x < boxes[k][1] + d) d = Math.min(d, polygonDistance(p, x, y));
            });
            data[j * w + i] = d - round;
        }
    }
    const blur = (src, step, r) => {
        const out = new Float32Array(src.length);
        for (let j = 0; j < h; j++) {
            for (let i = 0; i < w; i++) {
                let sum = 0;
                for (let k = -r; k <= r; k++) {
                    const a = step === 1 ? Math.min(w - 1, Math.max(0, i + k)) : i;
                    const b = step === 1 ? j : Math.min(h - 1, Math.max(0, j + k));
                    sum += src[b * w + a];
                }
                out[j * w + i] = sum / (2 * r + 1);
            }
        }
        return out;
    };
    for (let n = 0; n < 2; n++) data = blur(blur(data, 1, 2), 2, 2);
    return { data, w, h, width: w / texelsPerUnit, height: h / texelsPerUnit };
}
