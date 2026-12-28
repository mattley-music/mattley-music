// The liquid metal shapes of all objects, as distance fields. Units are centimetres, x is right, y is up, z points to the person
// holding the player. This file runs in the background worker too, so it must not touch the page or three.js.
import { carve, cushion, limb, melt, pearl, pebble, ring, slab } from "./melt.js";

// ---- Disc player ----

export const DISC = { radius: 6, hole: 2.1, y: 2.2 };
export const JACK = { x: 6.9, y: 0.75, z: 3.1 };
export const HINGE = { y: 2.45, z: -6.72 };
export const STRIP_Z = 7.52;
export const LCD = { x: -2.45, w: 4.3, h: 1.075 };
export const KEYS = [{ x: 1.02, r: 0.55, icon: "back" }, { x: 2.7, r: 0.76, icon: "play" }, { x: 4.38, r: 0.55, icon: "next" }];
export const LASER = { x: 2.75, z: 1.95 };
export const WELL = DISC.radius + 0.22;
const RADIUS = 6.9;
const FRONT = 8.7;

/** Seen from above: a half circle at the back, straight sides, rounded corners in front. */
const outline = (x, z) => (z <= 0 ? Math.hypot(x, z) - RADIUS : slab(x, z, RADIUS * 2, FRONT * 2, 3.3));

function bottom(x, y, z) {
    const d = outline(x, z);
    const dish = carve(cushion(d, y - 0.62, 0.78, 0.95), cushion(d + 0.7, y - 1.5, 1.2, 0.5), 0.35);
    // The metal swells around the headphone socket
    return melt(dish, Math.hypot(x - JACK.x + 0.12, y - JACK.y, z - JACK.z) - 0.46, 0.5);
}

const slate = (x, y, z) => cushion(outline(x, z) + 0.8, y - 0.8, 0.38, 0.4);

/** Everything inside, as one splash of metal: the motor in the middle, the laser and other drops around it. */
const DROPS = [[LASER.x, LASER.z, 0.72], [-3.9, 2.6, 0.75], [-2.3, -3.6, 0.6], [3.1, -3.3, 0.7], [0.6, 5.6, 0.85]];
function splash(x, y, z) {
    let d = pearl(x, y - 1.15, z, 1.55, 0.75);
    for (const [a, b, r] of DROPS) {
        d = melt(d, limb(x, y, z, [0, 1.25, 0], [a, 1.25, b], 0.34, 0.2), 0.6);
        d = melt(d, pearl(x - a, y - 1.25, z - b, r, r * 0.62), 0.5);
    }
    return d;
}

function deck(x, y, z) {
    const flat = Math.hypot(x, z);
    // A gentle unevenness, so that no face is dead flat and the reflections have something to flow along
    const ripple = 0.02 * Math.sin(x * 0.62 + z * 0.31 + 0.6) + 0.018 * Math.sin(z * 0.74 - x * 0.36);
    let d = cushion(outline(x, z), y - 1.84 - ripple, 0.56, 0.75);
    // Lips around the disc, the display and the buttons, like metal that was pushed aside
    d = melt(d, ring(flat - WELL - 0.26, y - 2.26, 0.24), 0.5);
    d = carve(d, cushion(flat - WELL, y - 3.1, 1.32, 0.25), 0.15);
    const screen = slab(x - LCD.x, z - STRIP_Z, LCD.w + 0.1, LCD.h + 0.1, 0.4);
    d = melt(d, ring(Math.max(screen, -0.1) - 0.22, y - 2.35, 0.22), 0.5);
    for (const k of KEYS) d = melt(d, ring(Math.hypot(x - k.x, z - STRIP_Z) - k.r, y - 2.3, 0.17), 0.6);
    d = carve(d, Math.max(screen, 2.2 - y), 0.16);
    // Two knuckles for the lid's hinge
    const s = Math.abs(x);
    return melt(d, limb(s, y, z, [1.75, 2.3, HINGE.z + 0.15], [2.5, 2.2, HINGE.z + 0.35], 0.34, 0.26), 0.6);
}

/** The lid is a ring around a window that is not quite round. */
export const LID = { radius: 6.85, y: 2.72 };
export const opening = (a) => 3.75 + 0.42 * Math.cos(a - 2.2) + 0.16 * Math.cos(2 * a + 0.7);
function lid(x, y, z) {
    const a = Math.atan2(z, x);
    const inner = opening(a);
    const thick = 0.68 + 0.1 * Math.sin(2 * a + 0.4) + 0.05 * Math.sin(3 * a + 2);
    const [mid, w, h] = [(LID.radius + inner) / 2, (LID.radius - inner) / 2, y > LID.y ? thick : 0.45];
    const d = (Math.hypot((Math.hypot(x, z) - mid) / w, (y - LID.y) / h) - 1) * h * 0.8;
    // Runs into the bar it hangs on
    return melt(d, limb(x, y, z, [-1.15, HINGE.y + 0.05, HINGE.z], [1.15, HINGE.y + 0.05, HINGE.z], 0.34), 0.7);
}

// ---- Headphones, lying flat with the pads facing up ----

export const EAR = { x: 6.35, z: 1.5 };
const BAND = { r: 6.5, z: -2.6 };

/** Headband, stalks and shells are one piece: the band gets thinner towards the ears and swells again where it holds them. */
function headband(x, y, z) {
    const side = Math.abs(x);
    const dz = z - BAND.z;
    const thick = 0.27 + 0.12 * Math.max(0, -dz / Math.hypot(side, dz)) ** 2;
    let d = (Math.hypot(dz < 0 ? Math.hypot(side, dz) - BAND.r : Math.hypot(side - BAND.r, dz), (y - 0.5) / 1.35) - thick) * 0.75;
    d = melt(d, limb(side, y, z, [BAND.r, 0.5, BAND.z], [EAR.x + 0.05, 0.42, EAR.z - 1.9], 0.3, 0.38), 0.9);
    const flat = Math.hypot(side - EAR.x, z - EAR.z);
    d = melt(d, cushion(flat - 2.55, y - 0.3, 0.6 + 0.05 * Math.sin(x * 1.1 + z * 0.8), 0.95), 0.8);
    return carve(d, cushion(flat - 1.9, y - 1.4, 0.75, 0.4), 0.3);
}

function pad(x, y, z) {
    const r = Math.hypot(x, z);
    return melt(ring(r - 1.45, y - 1, 0.7), cushion(r - 1.4, y - 0.95, 0.38, 0.3), 0.8);
}

// ---- Camera. It lies on its lens: y points from the lens to the display, z is down as seen by the person holding it ----

/** The display lies this far from the middle of the camera's body. */
export const DEPTH = 1.25;
/** Two versions of the same camera: the classic one, and an upright one that fills a phone screen. */
export const CAMERAS = {
    wide: { w: 12, h: 7.3, screen: [-1.62, -0.3, 6.9], pad: [3.95, 0.3, 1.42], keys: [[3.25, 2.5], [4.65, 2.5]], zoom: [3.95, -2.4], lens: [-1.3, 0.25], flash: [3.2, -1.7], shutter: 3.9, eye: true },
    tall: { w: 7.4, h: 12.6, screen: [0, -2.75, 5.9], pad: [0, 2.85, 1.95], keys: [[-2.35, 5.0], [2.35, 5.0]], zoom: [0, 0.32], lens: [0, -2.4], flash: [0, 2.6], shutter: 2 },
};

const camera = ({ w, h, screen: [sx, sz, sw], pad: [px, pz, pr], keys, zoom, lens, flash, shutter, eye }) => (x, y, z) => {
    let d = pebble(x, y, z, w, h, 1.42);
    if (y > -0.4) {
        const screen = slab(x - sx, z - sz, sw + 0.1, sw * 0.75 + 0.1, 0.45);
        const dish = Math.hypot(x - px, z - pz) - pr - 0.08;
        d = melt(d, ring(Math.max(screen, -0.15) - 0.3, y - DEPTH + 0.02, 0.3), 0.7);
        d = melt(d, ring(dish - 0.24, y - DEPTH + 0.02, 0.27), 0.7);
        for (const [a, b] of keys) d = melt(d, ring(Math.hypot(x - a, z - b) - 0.36, y - DEPTH + 0.08, 0.17), 0.6);
        d = melt(d, limb(x, y, z, [zoom[0] - 0.55, DEPTH, zoom[1]], [zoom[0] + 0.55, DEPTH, zoom[1]], 0.32), 0.7);
        d = carve(d, Math.max(dish, DEPTH - 0.2 - y), 0.18);
        d = carve(d, Math.max(screen, DEPTH - 0.2 - y), 0.18);
    } else {
        // The front: the lens is a stack of rings that melt into each other, with a hollow for the flash beside it
        const from = Math.hypot(x - lens[0], z - lens[1]);
        d = melt(d, ring(from - 2.2, y + 1.35, 0.62), 1.3);
        d = melt(d, ring(from - 1.55, y + 2.3, 0.56), 1.1);
        d = melt(d, Math.max(from - 1.5, Math.abs(y + 1.5) - 0.7), 0.3);
        d = melt(d, ring(Math.max(slab(x - flash[0], z - flash[1], 2, 0.9, 0.45), -0.15) - 0.12, y + 1.36, 0.28), 0.9);
    }
    // Shutter, a second drop beside it, and an eye for the strap where there is room
    const top = -h / 2 - 0.1;
    d = melt(d, pearl(x - shutter, (z - top) * 1.5, y, 0.95, 0.62), 0.7);
    d = melt(d, Math.hypot(x - shutter + 1.8, y, z - top - 0.05) - 0.32, 0.6);
    return eye ? melt(d, ring(Math.hypot(x - w / 2 - 0.42, z + h / 2 - 2.2) - 0.42, y, 0.17), 0.5) : d;
};

const cameraBox = ({ w, h }) => [[-w / 2 - 0.4, -3.3, -h / 2 - 0.9], [w / 2 + 1.2, DEPTH + 0.6, h / 2 + 0.4], 0.095];

// ---- Flip phone. Each half is drawn around its own middle: y points from the back to the display and the keys, z is down ----

/** Both halves are equally large. `hinge` is where the lid turns, seen from the middle of the lower half; the lid lies mirrored to it. */
export const PHONE = {
    w: 6.8, h: 7.7, hinge: { y: 0.95, z: -4.47 }, lid: { y: -0.75, z: -4.47 }, face: 0.62, lidFace: 0.48,
    screen: { z: 0.38, w: 5.2, h: 5.5 }, pad: { z: -2.05, r: 1.12 }, side: { x: 2.3, z: -2.05, r: 0.62 }, keypad: { z: 1.4, w: 5.8, h: 3.95 },
};

function phoneBody(x, y, z) {
    const { hinge, face, pad, side, keypad } = PHONE;
    const s = Math.abs(x);
    let d = pebble(x, y, z, PHONE.w, PHONE.h, 0.74);
    d = melt(d, limb(s, y, z, [1.95, hinge.y - 0.12, hinge.z], [2.75, hinge.y - 0.12, hinge.z], 0.56, 0.5), 0.8);
    const dish = Math.hypot(x, z - pad.z) - pad.r - 0.06;
    const keys = slab(x, z - keypad.z, keypad.w, keypad.h, 0.75);
    d = melt(d, ring(dish - 0.16, y - face, 0.2), 0.5);
    d = melt(d, ring(Math.hypot(s - side.x, z - side.z) - side.r - 0.02, y - face + 0.04, 0.15), 0.45);
    d = melt(d, ring(Math.max(keys, -0.12) - 0.16, y - face + 0.04, 0.2), 0.5);
    d = carve(d, Math.max(dish, face - 0.18 - y), 0.15);
    return carve(d, Math.max(keys, face - 0.18 - y), 0.15);
}

function phoneLid(x, y, z) {
    const { lid, lidFace, screen } = PHONE;
    let d = pebble(x, y, z, PHONE.w, PHONE.h, 0.6);
    d = melt(d, limb(x, y, z, [-1.2, -lid.y - 0.1, -lid.z], [1.2, -lid.y - 0.1, -lid.z], 0.56), 0.8);
    const glass = slab(x, z - screen.z, screen.w + 0.1, screen.h + 0.1, 0.5);
    d = melt(d, ring(Math.max(glass, -0.15) - 0.2, y - lidFace, 0.23), 0.55);
    d = carve(d, Math.max(glass, lidFace - 0.18 - y), 0.16);
    d = carve(d, limb(x, y, z, [-0.55, lidFace + 0.12, -3.2], [0.55, lidFace + 0.12, -3.2], 0.17), 0.12);
    // Outside: a small round window and the lens above it. The lid lies the other way round when it is closed.
    d = melt(d, ring(Math.hypot(x, z + 0.4) - 1.35, y + 0.52, 0.27), 0.7);
    return melt(d, ring(Math.hypot(x, z - 2.2) - 0.5, y + 0.52, 0.2), 0.6);
}

/** name: field, two corners of the box it lies in, and how fine its surface is */
export const SURFACES = {
    bottom: [bottom, [-7.3, -0.4, -7.3], [7.7, 1.7, 9.1], 0.14],
    slate: [slate, [-6.5, 0.3, -6.5], [6.5, 1.3, 8.3], 0.16],
    splash: [splash, [-5.1, 0.6, -4.6], [4.2, 2.1, 6.9], 0.11],
    deck: [deck, [-7.3, 1.1, -7.5], [7.3, 3.1, 9.1], 0.095],
    lid: [lid, [-7.2, 1.9, -7.4], [7.2, 3.8, 7.2], 0.12],
    headband: [headband, [-9.4, -0.6, -9.8], [9.4, 1.6, 4.5], 0.12],
    pad: [pad, [-2.4, 0, -2.4], [2.4, 2, 2.4], 0.12],
    flash: [(x, y, z) => pebble(x, y, z, 2.2, 1.1, 0.24), [-1.3, -0.4, -0.8], [1.3, 0.4, 0.8], 0.07],
    wide: [camera(CAMERAS.wide), ...cameraBox(CAMERAS.wide)],
    tall: [camera(CAMERAS.tall), ...cameraBox(CAMERAS.tall)],
    phoneBody: [phoneBody, [-3.9, -1, -5.3], [3.9, 1.8, 4.2], 0.085],
    phoneLid: [phoneLid, [-3.9, -1.2, -4.2], [3.9, 1.6, 5.3], 0.085],
};
