// Tools for the simple parts: a profile swept around an outline, or a flat plate. The melted shapes are in shapes.js.
// Units are centimetres. x is right, y is up, z points to the person holding the player.
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, Shape } from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * A cross-section from corner points [x, y, radius]. Corners with a radius become smooth arcs, the others stay sharp.
 * Walk it counter-clockwise (bottom, outside, top), then the surface faces outwards.
 */
export function profile(corners, arcStep = 0.2) {
    const out = [];
    const dir = (a, b) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    };
    const push = (x, y, d) => out.push({ x, y, nx: d[1], ny: -d[0] });
    corners.forEach((c, i) => {
        const before = i && dir(corners[i - 1], c);
        const after = i < corners.length - 1 && dir(c, corners[i + 1]);
        if (!before) return push(c[0], c[1], after);
        if (!after) return push(c[0], c[1], before);
        const turn = Math.atan2(before[0] * after[1] - before[1] * after[0], before[0] * after[0] + before[1] * after[1]);
        const r = c[2] || 0;
        if (!r || Math.abs(turn) < 1e-3) {
            push(c[0], c[1], before);
            push(c[0], c[1], after);
            return;
        }
        const cut = r * Math.tan(Math.abs(turn) / 2);
        const side = Math.sign(turn);
        const start = [c[0] - before[0] * cut, c[1] - before[1] * cut];
        const centre = [start[0] - before[1] * r * side, start[1] + before[0] * r * side];
        const steps = Math.max(2, Math.ceil(Math.abs(turn) / arcStep));
        for (let s = 0; s <= steps; s++) {
            const a = (turn * s) / steps;
            const d = [before[0] * Math.cos(a) - before[1] * Math.sin(a), before[0] * Math.sin(a) + before[1] * Math.cos(a)];
            push(centre[0] + d[1] * r * side, centre[1] - d[0] * r * side, d);
        }
    });
    return out;
}

/** Outlines are closed rings of points with an outward normal. A circle is a point that only has normals. */
export function circle(segments = 128) {
    return Array.from({ length: segments + 1 }, (_, i) => {
        const a = (i / segments) * Math.PI * 2;
        return { x: 0, z: 0, nx: Math.cos(a), nz: Math.sin(a) };
    });
}

/**
 * Runs a profile around an outline. The caps close the ends towards the middle.
 */
export function sweep(ring, prof, { capStart = false, capEnd = false } = {}) {
    const position = [];
    const normal = [];
    const uv = [];
    const index = [];
    const rows = prof.length;
    let along = 0;
    const lengths = prof.map((p, j) => (along += j ? Math.hypot(p.x - prof[j - 1].x, p.y - prof[j - 1].y) : 0));
    ring.forEach((r, i) => {
        prof.forEach((p, j) => {
            position.push(r.x + r.nx * p.x, p.y, r.z + r.nz * p.x);
            normal.push(r.nx * p.nx, p.ny, r.nz * p.nx);
            uv.push(i / (ring.length - 1), lengths[j]);
        });
    });
    for (let i = 0; i < ring.length - 1; i++) {
        for (let j = 0; j < rows - 1; j++) {
            const a = i * rows + j;
            index.push(a, a + 1, a + rows, a + rows, a + 1, a + rows + 1);
        }
    }
    const cap = (p, up) => {
        const centre = position.length / 3;
        position.push(0, p.y, 0);
        normal.push(0, up, 0);
        uv.push(0.5, 0);
        ring.forEach((r) => {
            position.push(r.x + r.nx * p.x, p.y, r.z + r.nz * p.x);
            normal.push(0, up, 0);
            uv.push(0.5, 1);
        });
        for (let i = 1; i < ring.length; i++) up > 0 ? index.push(centre, centre + i + 1, centre + i) : index.push(centre, centre + i, centre + i + 1);
    };
    if (capStart) cap(prof[0], -1);
    if (capEnd) cap(prof[rows - 1], 1);
    return geometry(position, normal, uv, index);
}

export const lathe = (corners, segments, caps) => sweep(circle(segments), profile(corners), caps);

/** A solid cylinder with softened edges, standing on y. */
export function cylinder(r, y0, y1, edge = 0.03, segments = 48) {
    return lathe([[r - edge * 2, y0], [r, y0, edge], [r, y1, edge], [r - edge * 2, y1]], segments, { capStart: true, capEnd: true });
}

export function geometry(position, normal, uv, index) {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new Float32BufferAttribute(normal, 3));
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
}

/** Shapes are drawn as seen from above, with x to the right and z towards the viewer. This lays them flat, facing up. */
function layFlat(g) {
    const n = g.index ? g.toNonIndexed() : g;
    for (const name of ["position", "normal"]) {
        const a = n.attributes[name];
        for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i), a.getZ(i), a.getY(i));
    }
    // Swapping two axes mirrors the triangles, so turn them back round
    for (const a of Object.values(n.attributes)) {
        const s = a.itemSize;
        for (let i = 0; i < a.count; i += 3) {
            for (let k = 0; k < s; k++) {
                const t = a.array[(i + 1) * s + k];
                a.array[(i + 1) * s + k] = a.array[(i + 2) * s + k];
                a.array[(i + 2) * s + k] = t;
            }
        }
    }
    n.setIndex(Array.from({ length: n.attributes.position.count }, (_, i) => i));
    return n;
}

/** A flat plate cut from a shape, from y0 to y1, with a small bevel. */
export function plate(shape, y0, y1, bevel = 0.02, curveSegments = 24) {
    const b = Math.min(bevel, (y1 - y0) / 2.01);
    let g = new ExtrudeGeometry(shape, {
        depth: y1 - y0 - 2 * b, curveSegments, bevelEnabled: b > 0, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: b > 0.03 ? 3 : 1,
    });
    g = toCreasedNormals(g, 0.7);
    g.translate(0, 0, y0 + b);
    return layFlat(g);
}

export function roundRect(w, h, r, x = 0, z = 0, Kind = Shape) {
    const s = new Kind();
    const [l, t, R, b] = [x - w / 2, z - h / 2, x + w / 2, z + h / 2];
    const q = Math.PI / 2;
    s.moveTo(l + r, t);
    s.lineTo(R - r, t).absarc(R - r, t + r, r, -q, 0, false);
    s.lineTo(R, b - r).absarc(R - r, b - r, r, 0, q, false);
    s.lineTo(l + r, b).absarc(l + r, b - r, r, q, 2 * q, false);
    s.lineTo(l, t + r).absarc(l + r, t + r, r, 2 * q, 3 * q, false);
    return s;
}

export function polygon(points, Kind = Shape) {
    const s = new Kind();
    points.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
    s.closePath();
    return s;
}

/** A closed ellipse as cross-section, for rings and bands. */
export const oval = (x, y, w, h, steps = 28) => ellipse(x, w, y, h, -Math.PI, Math.PI, steps);

function ellipse(x, w, y, h, from, to, steps) {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const [c, s] = [Math.cos(from + ((to - from) * i) / steps), Math.sin(from + ((to - from) * i) / steps)];
        const l = Math.hypot(c / w, s / h);
        return { x: x + c * w, y: y + s * h, nx: c / w / l, ny: s / h / l };
    });
}

/** A button like a drop of mercury. */
export const bead = (r, y, h) => sweep(circle(48), ellipse(0, r, y, h, 0, Math.PI / 2, 12));

/** A capsule standing on y. */
export const pill = (r, length) => lathe([[0, 0], [r, 0, r * 0.98], [r, length, r * 0.98], [0, length]], 48);

/** A tube along points that can be moved later: call the returned function with new points. */
export function tube(count, radius, sides = 8) {
    const n = sides + 1;
    const index = [];
    for (let i = 0; i < count - 1; i++) {
        for (let j = 0; j < sides; j++) {
            const a = i * n + j;
            index.push(a, a + 1, a + n, a + n, a + 1, a + n + 1);
        }
    }
    const g = geometry(new Float32Array(count * n * 3), new Float32Array(count * n * 3), new Float32Array(count * n * 2), index);
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const update = (at) => {
        // Carry one side vector along the curve, so the tube never twists
        let side = [0, 1, 0];
        let p = at(0);
        for (let i = 0; i < count; i++) {
            const next = at(Math.min(1, (i + 1) / (count - 1)));
            const prev = i ? at((i - 1) / (count - 1)) : p;
            const t = unit([next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]]);
            const k = side[0] * t[0] + side[1] * t[1] + side[2] * t[2];
            side = unit([side[0] - t[0] * k, side[1] - t[1] * k, side[2] - t[2] * k]);
            const up = [t[1] * side[2] - t[2] * side[1], t[2] * side[0] - t[0] * side[2], t[0] * side[1] - t[1] * side[0]];
            for (let j = 0; j < n; j++) {
                const a = (-j / sides) * Math.PI * 2;
                const c = Math.cos(a);
                const s = Math.sin(a);
                const d = [side[0] * c + up[0] * s, side[1] * c + up[1] * s, side[2] * c + up[2] * s];
                pos.setXYZ(i * n + j, p[0] + d[0] * radius, p[1] + d[1] * radius, p[2] + d[2] * radius);
                nor.setXYZ(i * n + j, ...d);
            }
            p = next;
        }
        pos.needsUpdate = nor.needsUpdate = true;
        g.computeBoundingSphere();
    };
    return { geometry: g, update };
}

const unit = (v) => {
    const l = Math.hypot(...v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
};

/** Collects many small shapes and joins those that share a material, so a whole part costs only a few draw calls. */
export class Part {
    #byMaterial = new Map();

    add(material, geometry, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
        const m = new Matrix4().makeRotationY(ry).multiply(new Matrix4().makeRotationX(rx)).multiply(new Matrix4().makeRotationZ(rz));
        m.scale({ x: s, y: s, z: s }).setPosition(x, y, z);
        if (!this.#byMaterial.has(material)) this.#byMaterial.set(material, []);
        this.#byMaterial.get(material).push(arguments.length > 2 ? geometry.clone().applyMatrix4(m) : geometry);
        return this;
    }

    build(name) {
        const group = new Group();
        group.name = name;
        for (const [material, list] of this.#byMaterial) {
            group.add(new Mesh(list.length > 1 ? mergeGeometries(list) : list[0], material));
        }
        return group;
    }
}
