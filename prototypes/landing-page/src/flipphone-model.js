// A flip phone from the early 2000s, from the same liquid metal as the other objects. It lies on its back while it is built:
// y points to the person holding it, x is right, z is down.
import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { bead, Part, plate, roundRect } from "./geometry.js";
import { createHalo } from "./halos.js";
import { screenMaterial } from "./look.js";
import { PHONE } from "./shapes.js";

const { face, lidFace, screen, pad, side, keypad, hinge, lid } = PHONE;
const FLAT = -Math.PI / 2;
const SIGNS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

/** Dark signs that lie on the keys like print. `w` and `h` are its size in cm, `draw` paints on a canvas with 100 dots per cm. */
function print(w, h, draw) {
    const c = Object.assign(document.createElement("canvas"), { width: w * 100, height: h * 100 });
    const g = c.getContext("2d");
    g.fillStyle = g.strokeStyle = "#04030a";
    g.lineCap = g.lineJoin = "round";
    draw(g);
    const map = new CanvasTexture(c);
    map.anisotropy = 8;
    return new Mesh(new PlaneGeometry(w, h).rotateX(FLAT), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

const envelope = (g) => {
    g.lineWidth = 7;
    g.strokeRect(12, 25, 76, 52);
    g.stroke(new Path2D("M14 28 50 56 86 28"));
};
// The camera of the Instagram logo
const camera = (g) => {
    g.lineWidth = 8;
    g.beginPath();
    g.roundRect(18, 18, 64, 64, 19);
    g.stroke();
    g.stroke(new Path2D("M65 50a15 15 0 1 1-30 0a15 15 0 1 1 30 0z"));
    g.stroke(new Path2D("M68.5 31.5h.01"));
};

/** `s` holds the surfaces phoneBody and phoneLid, `picture` is the texture of the display. */
export function createFlipPhoneModel(m, s, picture) {
    const body = new Part().add(m.chrome, s.phoneBody);
    // Gloss black under the keys, like the pad on the camera
    body.add(m.black, plate(roundRect(keypad.w + 0.1, keypad.h + 0.1, 0.75), face - 0.2, face - 0.1, 0.02), { z: keypad.z });
    body.add(m.black, bead(pad.r + 0.12, face - 0.16, 0.12), { z: pad.z });
    body.add(m.bead, bead(pad.r * 0.52, face - 0.08, 0.36), { z: pad.z });
    for (const [x, z] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) body.add(m.bead, bead(0.09, face - 0.06, 0.1), { x: x * pad.r * 0.8, z: pad.z + z * pad.r * 0.8 });
    const key = bead(0.4, 0, 0.24).scale(1.95, 1, 0.92);
    const at = SIGNS.map((_, i) => [((i % 3) - 1) * 1.84, (Math.floor(i / 3) - 1.5) * 0.92]);
    for (const [x, z] of at) body.add(m.bead, key, { x, y: face - 0.12, z: keypad.z + z });
    const lower = body.build("body");
    const signs = print(keypad.w, keypad.h, (g) => {
        g.font = "600 44px Poppins, system-ui, sans-serif";
        g.textAlign = "center";
        SIGNS.forEach((t, i) => g.fillText(t, (at[i][0] + keypad.w / 2) * 100, (at[i][1] + keypad.h / 2) * 100 + (t === "*" ? 25 : 16)));
    });
    signs.position.set(0, face + 0.13, keypad.z);

    // The two keys that do something: write and Instagram
    const keys = [envelope, camera].map((draw, i) => {
        const k = new Part().add(m.bead, bead(side.r, 0, 0.36)).build("key");
        const sign = print(1, 1, draw);
        sign.scale.setScalar(0.84);
        sign.position.y = 0.37;
        k.add(sign);
        k.position.set(i ? side.x : -side.x, face - 0.06, side.z);
        k.userData = { rest: face - 0.06, hit: side.r };
        return k;
    });

    const halos = keys.map(({ position }) => {
        const halo = createHalo(side.r, 0.36, { fine: 0.85, over: true });
        halo.position.set(position.x, face + 0.1, side.z);
        return halo;
    });

    const top = new Part().add(m.chrome, s.phoneLid);
    top.add(m.black, plate(roundRect(screen.w + 0.1, screen.h + 0.1, 0.5), lidFace - 0.2, lidFace - 0.1, 0.02), { z: screen.z });
    top.add(screenMaterial(picture), new PlaneGeometry(screen.w - 0.3, screen.h - 0.3).rotateX(FLAT), { y: lidFace - 0.085, z: screen.z });
    top.add(m.black, bead(0.8, 0, 0.1).scale(1, 1, 0.24), { y: lidFace - 0.09, z: -3.2 });
    const outside = { rz: Math.PI };
    top.add(m.black, bead(1.32, 0.5, 0.2), { ...outside, z: -0.4 });
    top.add(m.black, bead(0.46, 0.5, 0.26), { ...outside, z: 2.2 });
    const upper = top.build("lid");
    upper.position.set(0, lid.y, lid.z);
    // Turning this opens and closes it: half a turn is closed, nothing is flat
    const swing = new Group().add(upper);
    swing.position.set(0, hinge.y, 0);

    const base = new Group().add(lower, signs, ...keys, ...halos);
    base.position.z = -hinge.z;
    return { group: new Group().add(base, swing), swing, upper, keys, halos };
}
