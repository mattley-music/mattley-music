// A digital camera from the early 2000s, from the same liquid metal as the disc player. It lies on its lens while it is built:
// y points from the lens to the display, x is right, z is down as seen by the person holding it.
import { Group, PlaneGeometry } from "three";
import { bead, lathe, Part, plate, polygon, roundRect } from "./geometry.js";
import { createHalo } from "./halos.js";
import { screenMaterial } from "./look.js";
import { CAMERAS, DEPTH } from "./shapes.js";

const BACK = -Math.PI / 2;
/** Height at which the left and right button sit. */
const SURFACE = DEPTH + 0.05;

/** `kind` is "wide" or "tall", `s` holds the surface of the same name and the flash. */
export function createDigicamModel(m, kind, s, picture) {
    const shape = CAMERAS[kind];
    const [sx, sz, sw] = shape.screen;
    const sh = sw * 0.75;
    const [px, pz, r] = shape.pad;
    const [lx, lz] = shape.lens;
    const p = new Part();
    p.add(m.chrome, s[kind]);

    // Display on gloss black
    p.add(m.black, plate(roundRect(sw + 0.5, sh + 0.5, 0.5), DEPTH - 0.12, DEPTH - 0.02, 0.02), { x: sx, z: sz });
    p.add(screenMaterial(picture), new PlaneGeometry(sw, sh).rotateX(BACK), { x: sx, y: DEPTH, z: sz });
    for (const [x, z] of shape.keys) p.add(m.bead, bead(0.36, DEPTH + 0.05, 0.28), { x, z });

    // Lens glass and flash
    const front = { rz: Math.PI };
    p.add(m.black, lathe([[1.4, 2.4], [0.95, 2.2], [0, 2.2]], 80), { ...front, x: lx, z: lz });
    p.add(m.black, bead(0.98, 2.2, 0.4), { ...front, x: lx, z: lz });
    p.add(m.black, s.flash, { x: shape.flash[0], y: -1.4, z: shape.flash[1] });
    const body = p.build("body");

    // Four-way pad: left and right are large drops like the player's keys, each its own piece so it can be pressed
    const pad = new Part().add(m.black, bead(r + 0.25, DEPTH - 0.05, 0.1), { x: px, z: pz });
    for (const s of [-1, 1]) pad.add(m.bead, bead(r * 0.14, DEPTH + 0.03, 0.14), { x: px, z: pz + s * r * 0.68 });
    const [reach, size] = [r * 0.46, r * 0.39];
    const keys = [-1, 1].map((s) => {
        const a = size * 0.34;
        const key = new Part()
            .add(m.bead, bead(size, 0, 0.4))
            .add(m.ink, plate(polygon([[s * a * 1.15, 0], [-s * a * 0.75, s * a], [-s * a * 0.75, -s * a]]), 0.2, 0.42, 0.005))
            .build("key");
        key.position.set(px + s * reach, SURFACE, pz);
        key.userData = { rest: SURFACE, hit: size };
        return key;
    });
    const halos = keys.map(({ position }) => {
        const halo = createHalo(size, size * 0.42, { fine: size * 0.95 });
        halo.position.set(position.x, SURFACE + 0.03, pz);
        return halo;
    });
    return { group: new Group().add(body, pad.build("pad"), ...keys, ...halos), keys, halos };
}
