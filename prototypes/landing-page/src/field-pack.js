// The letters of the logo as a distance field take Safari about a second to work out. They never change, so build.mjs does it
// once and packs the result: every value is guessed from its neighbours, and only how far off the guess is gets stored.
const STEPS = 512; // per unit, as fine as the half floats on the graphics chip

export function packField({ data, w, h, ...size }) {
    const at = Int32Array.from(data, (d) => Math.round(d * STEPS));
    const bytes = [];
    for (let i = 0; i < at.length; i++) {
        const off = at[i] - guess(at, i, w);
        // Small ones fit into one byte, 128 announces a large one in three
        if (Math.abs(off) < 128) bytes.push(off & 255);
        else bytes.push(128, off & 255, (off >> 8) & 255, (off >> 16) & 255);
    }
    return JSON.stringify({ w, h, ...size, packed: Buffer.from(bytes).toString("base64") });
}

export function unpackField({ packed, w, h, ...size }) {
    const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
    const at = new Int32Array(w * h);
    const data = new Float32Array(w * h);
    for (let i = 0, b = 0; i < at.length; i++) {
        let off = (bytes[b++] << 24) >> 24;
        if (off === -128) {
            off = ((bytes[b] | (bytes[b + 1] << 8) | (bytes[b + 2] << 16)) << 8) >> 8;
            b += 3;
        }
        at[i] = guess(at, i, w) + off;
        data[i] = at[i] / STEPS;
    }
    return { data, w, h, ...size };
}

/** Goes on as the neighbours to the left and above do. */
function guess(at, i, w) {
    if (i < w) return i ? at[i - 1] : 0;
    return i % w ? at[i - 1] + at[i - w] - at[i - w - 1] : at[i - w];
}
