import { CanvasTexture } from "three";

// The display. Seven segments per character, drawn as slanted bars.
const SEGMENTS = { a: [0, 0, 1, 0], b: [1, 0, 1, 1], c: [1, 1, 1, 2], d: [0, 2, 1, 2], e: [0, 1, 0, 2], f: [0, 0, 0, 1], g: [0, 1, 1, 1] };
const GLYPHS = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g", " ": "", n: "ceg", o: "cdeg", d: "bcdeg", i: "c", s: "afgcd", c: "deg", r: "eg", e: "adefg", a: "abcefg", p: "abefg", l: "def" };

export function createDisplay() {
    const W = 640;
    const H = 160;
    let shown = "";
    const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const g = c.getContext("2d");
    const t = new CanvasTexture(c);
    t.anisotropy = 8;
    const digits = (text, x, y, w, h, thick) => {
        for (const ch of text) {
            if (ch === ":") {
                for (const f of [0.6, 1.4]) g.fillRect(x + w * 0.02 - thick / 2 + (2 - f) * h * 0.045, y + (h / 2) * f - thick / 2, thick, thick);
                x += w * 0.5;
                continue;
            }
            for (const [k, [x0, y0, x1, y1]] of Object.entries(SEGMENTS)) {
                g.globalAlpha = GLYPHS[ch].includes(k) ? 1 : 0.055;
                const lean = (yy) => (2 - yy) * h * 0.045;
                const gap = thick * 0.62;
                const flat = y0 === y1;
                g.lineWidth = thick;
                g.beginPath();
                g.moveTo(x + x0 * w + lean(y0) + (flat ? gap : 0), y + (y0 * h) / 2 + (flat ? 0 : gap));
                g.lineTo(x + x1 * w + lean(y1) - (flat ? gap : 0), y + (y1 * h) / 2 - (flat ? 0 : gap));
                g.stroke();
            }
            g.globalAlpha = 1;
            x += w * 1.5;
        }
    };
    /** state: { on, text, track, sign, battery }, sign is "play", "pause" or nothing */
    const draw = (state) => {
        const key = JSON.stringify(state);
        if (key === shown) return false;
        shown = key;
        const glow = g.createLinearGradient(0, 0, W, 0);
        glow.addColorStop(0, state.on ? "#aebcf5" : "#3a3d4d");
        glow.addColorStop(0.55, state.on ? "#95AAEE" : "#30333f");
        glow.addColorStop(1, state.on ? "#8a97ea" : "#262833");
        g.fillStyle = glow;
        g.fillRect(0, 0, W, H);
        g.fillStyle = g.strokeStyle = "#14122b";
        if (!state.on) digits("       ", 40, 42, 40, 84, 11);
        else {
            if (state.track) {
                digits(state.track, 40, 42, 40, 84, 11);
            }
            digits(state.text, state.track ? 226 : 150, 42, 40, 84, 11);
            if (state.sign === "pause") {
                g.fillRect(564, 54, 12, 48);
                g.fillRect(585, 54, 12, 48);
            }
            if (state.sign === "play") {
                g.beginPath();
                g.moveTo(560, 52);
                g.lineTo(600, 78);
                g.lineTo(560, 104);
                g.fill();
            }
            g.lineWidth = 4;
            g.strokeRect(556, 14, 40, 18);
            g.fillRect(597, 19, 5, 8);
            for (let i = 0; i < state.battery; i++) g.fillRect(561 + i * 11, 19, 8, 8);
        }
        t.needsUpdate = true;
        return true;
    };
    draw({ on: false });
    return { texture: t, draw };
}
