// Words as liquid chrome: the same tubes as the letters of the logo, but for any text.
import { DataTexture, HalfFloatType, DataUtils, LinearFilter, Mesh, PlaneGeometry, RedFormat } from "three";
import { distanceFields } from "./distance-fields.js";
import { letterMaterial } from "./look.js";

export const SPACING = 0.07; // between letters, in font sizes, like the logo
const FONT = 84; // letter size in the distance field, enough for smooth edges at any size on screen
const PAD = 26;
const TUBE = FONT * 0.082; // radius of the tubes: half a stroke of Poppins SemiBold

/** Distance to the outline of a word. */
function wordField(text) {
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const font = `600 ${FONT}px Poppins, system-ui, sans-serif`;
    g.font = font;
    const space = FONT * SPACING;
    const width = g.measureText(text).width + space * (text.length - 1);
    const [w, h] = [Math.ceil(width) + PAD * 2, Math.ceil(FONT * 1.2) + PAD * 2];
    Object.assign(canvas, { width: w, height: h });
    g.font = font;
    // The middle of a capital letter lies in the middle of the field
    [...text].reduce((before, letter, i) => {
        const at = g.measureText(before + letter).width - g.measureText(letter).width;
        g.fillText(letter, PAD + at + i * space, h / 2 + FONT * 0.35);
        return before + letter;
    }, "");
    const [d] = distanceFields(g, w, h, [3]);
    return { d, w, h, width };
}

/** A flat mesh that draws `text`. One unit is one pixel on screen; `place` puts it where the same text stands in the page. */
export function createWord(text) {
    const { d, w, h } = wordField(text);
    const texture = new DataTexture(Uint16Array.from(d, (x) => DataUtils.toHalfFloat(x)), w, h, RedFormat, HalfFloatType);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    const { material, uniforms } = letterMaterial(texture, [w, h], TUBE);
    const mesh = new Mesh(new PlaneGeometry(1, 1), material);
    return {
        mesh, uniforms,
        /** `size` is the font size on screen, `x` the left edge of the text and `y` its middle. */
        place(x, y, size) {
            const s = size / FONT;
            mesh.scale.set(w * s, h * s, 1);
            mesh.position.set(x + (w / 2 - PAD) * s, -y, 0);
            uniforms.uAt.value = x / s;
        },
    };
}


