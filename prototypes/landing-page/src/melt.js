// Turns a distance field into a smooth surface. Shapes described this way can melt into each other like drops of mercury,
// which boxes and cylinders cannot. The surface is computed once when the page loads, after that it is a normal mesh.

/** Joins two shapes. Where they are closer than about `k` cm, they run into each other. */
export const melt = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - (h * h * h * k) / 6;
};
/** Presses shape b into a, with a soft rim. */
export const carve = (a, b, k) => -melt(-a, b, k);

/** Distance to a rounded rectangle around the origin, `w` by `h`. */
export const slab = (x, z, w, h, r) => {
    const [a, b] = [Math.abs(x) - w / 2 + r, Math.abs(z) - h / 2 + r];
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
};
/** Gives an outline a body like a cushion: `d` is the distance to the outline, `y` the height above its middle. */
export const cushion = (d, y, half, roll) => (Math.cbrt((Math.max(d + roll, 0) / roll) ** 3 + Math.abs(y / half) ** 3) - 1) * Math.min(half, roll);
/** A pebble that is `w` by `h` seen from above and `half` high to either side. Curved everywhere, so reflections never break. */
export const pebble = (x, y, z, w, h, half) => (((Math.abs((2 * x) / w) ** 5 + Math.abs((2 * z) / h) ** 5) + Math.abs(y / half) ** 5) ** 0.2 - 1) * half;
/** A ring lying flat: `d` is the distance to its middle line seen from above. */
export const ring = (d, y, r) => Math.hypot(d, y) - r;
/** A flattened ball. */
export const pearl = (x, y, z, r, h) => (Math.hypot(x / r, y / h, z / r) - 1) * Math.min(r, h);
/** A bar with round ends from a to b, which may get thicker or thinner on its way. */
export const limb = (x, y, z, a, b, ra, rb = ra) => {
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
    return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - ra - (rb - ra) * t;
};

/**
 * The surface of `field(x, y, z)` (negative inside, never larger than the true distance) between the corners `lo` and `hi`.
 * One point per `step`-sized cell that the surface runs through, pulled exactly onto it. Returns typed arrays for a mesh.
 */
export function surface(field, lo, hi, step = 0.13) {
    const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / step) + 1);
    const value = new Float32Array(nx * ny * nz);
    const X = (i) => lo[0] + i * step;
    const Y = (j) => lo[1] + j * step;
    const Z = (k) => lo[2] + k * step;
    // Look at blocks first: most are far from the surface and can be skipped
    const B = 5;
    const reach = step * (B * 0.87 + 1);
    for (let k = 0; k < nz; k += B) {
        for (let j = 0; j < ny; j += B) {
            for (let i = 0; i < nx; i += B) {
                const d = field(X(i + B / 2), Y(j + B / 2), Z(k + B / 2));
                const near = Math.abs(d) < reach;
                for (let c = k; c < Math.min(nz, k + B); c++) {
                    for (let b = j; b < Math.min(ny, j + B); b++) {
                        for (let a = i; a < Math.min(nx, i + B); a++) value[(c * ny + b) * nx + a] = near ? field(X(a), Y(b), Z(c)) : d;
                    }
                }
            }
        }
    }

    const e = step * 0.55;
    const slope = [0, 0, 0, 0];
    const measure = (x, y, z) => {
        const a = field(x + e, y - e, z - e);
        const b = field(x - e, y - e, z + e);
        const c = field(x - e, y + e, z - e);
        const d = field(x + e, y + e, z + e);
        slope[0] = (a - b - c + d) / (4 * e);
        slope[1] = (c - a - b + d) / (4 * e);
        slope[2] = (b - a - c + d) / (4 * e);
        slope[3] = (a + b + c + d) / 4;
    };
    const position = [];
    const normal = [];
    const at = new Int32Array(nx * ny * nz).fill(-1);
    const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
    for (let k = 0; k < nz - 1; k++) {
        for (let j = 0; j < ny - 1; j++) {
            for (let i = 0; i < nx - 1; i++) {
                const o = (k * ny + j) * nx + i;
                let inside = 0;
                for (let c = 0; c < 8; c++) if (value[o + corner[c]] < 0) inside++;
                if (!inside || inside === 8) continue;
                let [x, y, z, n] = [0, 0, 0, 0];
                for (let c = 0; c < 8; c++) {
                    for (let axis = 1; axis < 8; axis <<= 1) {
                        if (c & axis) continue;
                        const [p, q] = [value[o + corner[c]], value[o + corner[c | axis]]];
                        if (p < 0 === q < 0) continue;
                        const t = p / (p - q);
                        x += (c & 1) + (axis === 1 ? t : 0);
                        y += ((c >> 1) & 1) + (axis === 2 ? t : 0);
                        z += ((c >> 2) & 1) + (axis === 4 ? t : 0);
                        n++;
                    }
                }
                [x, y, z] = [X(i + x / n), Y(j + y / n), Z(k + z / n)];
                measure(x, y, z);
                const pull = Math.min(step, Math.max(-step, slope[3])) / (slope[0] ** 2 + slope[1] ** 2 + slope[2] ** 2 || 1);
                [x, y, z] = [x - slope[0] * pull, y - slope[1] * pull, z - slope[2] * pull];
                measure(x, y, z);
                const l = Math.hypot(slope[0], slope[1], slope[2]) || 1;
                at[o] = position.length / 3;
                position.push(x, y, z);
                normal.push(slope[0] / l, slope[1] / l, slope[2] / l);
            }
        }
    }

    // Four cells meet at every grid edge that crosses the surface: they make one square
    const index = [];
    const strides = [1, nx, nx * ny];
    const alike = (a, b) => normal[a * 3] * normal[b * 3] + normal[a * 3 + 1] * normal[b * 3 + 1] + normal[a * 3 + 2] * normal[b * 3 + 2];
    for (let k = 1; k < nz - 1; k++) {
        for (let j = 1; j < ny - 1; j++) {
            for (let i = 1; i < nx - 1; i++) {
                const o = (k * ny + j) * nx + i;
                const here = value[o] < 0;
                for (let axis = 0; axis < 3; axis++) {
                    if (value[o + strides[axis]] < 0 === here) continue;
                    const [u, v] = [strides[(axis + 1) % 3], strides[(axis + 2) % 3]];
                    const [a, b, c, d] = [at[o - u - v], at[o - v], at[o], at[o - u]];
                    // Cut the square where its corners agree more, which keeps reflections smooth
                    if (alike(a, c) > alike(b, d)) here ? index.push(a, b, c, a, c, d) : index.push(a, c, b, a, d, c);
                    else here ? index.push(a, b, d, b, c, d) : index.push(a, d, b, b, d, c);
                }
            }
        }
    }
    return { position: new Float32Array(position), normal: new Float32Array(normal), index: new Uint32Array(index) };
}
