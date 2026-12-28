// On-ear headphones, lying flat with the pads facing up.
import { Group, Mesh } from "three";
import { lathe, Part, pill, tube } from "./geometry.js";
import { EAR } from "./shapes.js";

const SPLIT = [0, 0.3, 8.2];

/** `s` holds the surfaces headband and pad. */
export function createHeadphones(m, s) {
    const set = new Part().add(m.chrome, s.headband);
    // Pads in gloss black, round and tight like the body of a spider
    for (const side of [-1, 1]) set.add(m.black, s.pad, { x: side * EAR.x, z: EAR.z });
    const lying = new Group();
    lying.scale.setScalar(0.86);
    const legs = [-1, 1].map((side) => {
        const leg = tube(50, 0.085, 6);
        leg.update((t) => bezier([side * EAR.x, 0.35, EAR.z + 2.3], [side * EAR.x, 0.2, EAR.z + 5.4], [side * 0.4, 0.3, 4.6], [0, 0.3, SPLIT[2] - 0.4], t));
        return new Mesh(leg.geometry, m.thread);
    });
    lying.add(set.build("headphones"), ...legs, new Part().add(m.bead, pill(0.24, 1.1), { x: 0, y: 0.3, z: SPLIT[2] - 0.55, rx: Math.PI / 2 }).build("split"));

    // Pin along +x, so the tip points left into the socket
    const turned = { rz: -Math.PI / 2 };
    const plug = new Part()
        .add(m.bead, lathe([[0, 0], [0.07, 0, 0.02], [0.16, 0.16, 0.05], [0.11, 0.28, 0.02], [0.18, 0.38, 0.02], [0.18, 1.42]], 32), turned)
        .add(m.bead, lathe([[0.17, 1.42], [0.42, 1.42, 0.2], [0.42, 2.7, 0.24], [0.14, 2.7]], 48), turned)
        .build("plug");

    const main = tube(150, 0.11, 8);
    const cable = new Mesh(main.geometry, m.thread);
    cable.frustumCulled = false;
    return { group: new Group().add(lying, plug, cable), lying, plug, main, SPLIT };
}

export function bezier(a, b, c, d, t) {
    const u = 1 - t;
    return a.map((_, i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]);
}
