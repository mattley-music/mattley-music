// The disc player in five pieces of liquid metal. Each is modelled where it sits in the finished player; the timeline moves it away from there.
import { Group, PlaneGeometry, Shape } from "three";
import { createDisplay } from "./display.js";
import { bead, circle, cylinder, lathe, oval, Part, plate, polygon, sweep } from "./geometry.js";
import { createHalo } from "./halos.js";
import { discMaterial, screenMaterial } from "./look.js";
import { DISC, HINGE, JACK, KEYS, LASER, LCD, LID, opening, STRIP_Z, WELL } from "./shapes.js";

/** `s` holds the surfaces bottom, slate, splash, deck and lid. */
export function createPlayer(m, s) {
    const display = createDisplay();
    const shine = discMaterial();
    const parts = { bottom: bottom(m, s), core: core(m, s), deck: deck(m, s, display), disc: disc(m, shine.material), lid: lid(m, s) };
    return { parts, display, shine: shine.uniforms };
}

function bottom(m, s) {
    return new Part()
        .add(m.chrome, s.bottom)
        .add(m.ink, cylinder(0.2, 0, 0.03, 0.005), { x: JACK.x + 0.32, y: JACK.y, z: JACK.z, rz: -Math.PI / 2 })
        .build("bottom");
}

/** The splash of metal on gloss black, with the laser on one of its drops. */
function core(m, s) {
    return new Part().add(m.black, s.slate).add(m.chrome, s.splash).add(m.glow, bead(0.42, 1.52, 0.3), LASER).build("core");
}

function deck(m, s, display) {
    const p = new Part();
    p.add(m.chrome, s.deck);

    // The floor below the disc, with one opening for motor and laser, like a keyhole
    const floor = new Shape().absarc(0, 0, WELL + 0.1, 0, Math.PI * 2, false);
    const turn = Math.atan2(LASER.z, LASER.x);
    const slot = [];
    for (let i = 0; i <= 40; i++) slot.push([turn + 0.5 + ((Math.PI * 2 - 1) * i) / 40, 1.9]);
    for (let i = 0; i <= 12; i++) slot.push([turn - Math.PI / 2 + (i / 12) * Math.PI, 0.91, 1]);
    floor.holes.push(polygon(slot.map(([a, r, far]) => [Math.cos(a) * r + (far ? Math.cos(turn) * 3.5 : 0), Math.sin(a) * r + (far ? Math.sin(turn) * 3.5 : 0)]).reverse()));
    p.add(m.black, plate(floor, 1.76, 1.86, 0.02, 80));
    // Spindle that holds the disc
    p.add(m.black, lathe([[0.3, 1.8], [1.95, 1.95, 0.05], [1.95, 2.07, 0.05], [0.7, 2.08]], 72));
    p.add(m.bead, bead(0.86, 2.06, 0.6));

    const screen = screenMaterial(display.texture);
    p.add(screen, new PlaneGeometry(LCD.w + 0.25, LCD.h + 0.25).rotateX(-Math.PI / 2), { x: LCD.x, y: 2.385, z: STRIP_Z });
    const body = p.build("deck");

    // Each key is its own piece, so it can be pressed. The middle one swaps its sign between play and pause.
    const signs = {};
    const keys = KEYS.map(({ x, r, icon }) => {
        const key = new Part().add(m.bead, bead(r, 0, 0.36)).build("key");
        for (const name of icon === "play" ? ["play", "pause"] : [icon]) {
            const sign = new Part();
            for (const s of ICONS[name]) sign.add(m.ink, plate(polygon(s.map(([a, b]) => [a * r * 1.9, b * r * 1.9])), 0.18, 0.37, 0.005));
            key.add((signs[name] = sign.build(name)));
        }
        key.position.set(x, KEY_Y, STRIP_Z);
        key.userData = { rest: KEY_Y, hit: r };
        return key;
    });
    const halos = KEYS.map(({ x, r }) => {
        const halo = createHalo(r, 0.42, { over: true });
        halo.position.set(x, KEY_Y + 0.12, STRIP_Z);
        return halo;
    });
    body.add(...halos);
    body.add(...keys);
    body.userData = { keys, signs, halos };
    return body;
}

const KEY_Y = 2.42;
const ICONS = {
    play: [[[-0.13, -0.17], [0.19, 0], [-0.13, 0.17]]],
    pause: [[[-0.14, -0.16], [-0.04, -0.16], [-0.04, 0.16], [-0.14, 0.16]], [[0.04, -0.16], [0.14, -0.16], [0.14, 0.16], [0.04, 0.16]]],
    next: [[[-0.17, -0.13], [0.02, 0], [-0.17, 0.13]], [[0.0, -0.13], [0.19, 0], [0.0, 0.13]]],
};
ICONS.back = ICONS.next.map((s) => s.map(([x, z]) => [-x, z]).reverse());

function disc(m, shine) {
    const p = new Part();
    const [y0, y1] = [2.085, DISC.y];
    const ring = (a, b) => lathe([[b - 0.05, y0], [b, y0, 0.02], [b, y1, 0.02], [a, y1, 0.02], [a, y0]], 144);
    p.add(shine, ring(DISC.hole, 5.86));
    p.add(m.window, ring(0.75, DISC.hole));
    p.add(m.bead, sweep(circle(120), oval(DISC.hole, y1, 0.07, 0.05, 12)));
    p.add(m.window, ring(5.86, DISC.radius));
    return p.build("disc");
}

/** A ring of liquid metal around its window. Built closed, but hung on its hinge: rotate `userData.swing` around x to open it. */
function lid(m, s) {
    const p = new Part().add(m.chrome, s.lid);
    const pane = Array.from({ length: 97 }, (_, i) => {
        const a = (i / 96) * Math.PI * 2;
        const r = opening(a) + 0.12;
        return { x: 0, z: 0, nx: Math.cos(a) * r, nz: Math.sin(a) * r };
    });
    p.add(m.window, sweep(pane, Array.from({ length: 13 }, (_, i) => {
        const t = 1 - i / 12;
        return { x: t, y: LID.y + 0.36 * (1 - t * t), nx: 0.05 * t, ny: 1 };
    })));
    const body = p.build("lid");
    body.position.set(0, -HINGE.y, -HINGE.z);
    const swing = new Group().add(body);
    swing.position.set(0, HINGE.y, HINGE.z);
    const g = new Group().add(swing);
    g.userData.swing = swing;
    return g;
}
