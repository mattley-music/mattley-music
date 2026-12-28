// The picture on the camera's display, with the counter these cameras used to show.
import { CanvasTexture } from "three";

const [W, H] = [1200, 900];
// Blanks: soft light on grey, a little different every time, so that one notices the picture change
const BLANKS = [[0.25, 0.2, "#e4e4ea"], [0.8, 0.3, "#cfcfd6"], [0.5, 0.85, "#d9d4e4"], [0.15, 0.75, "#f0f0f3"], [0.7, 0.7, "#c4c5cd"], [0.5, 0.15, "#d3cce0"]];

const GRAIN = 18; // strength, in grey levels

/** Film grain as a tile. Laid over a photo it shows in the greys and leaves black and white alone. The files themselves stay small without it. */
function grainTile(size = 384) {
    const tile = Object.assign(document.createElement("canvas"), { width: size, height: size });
    const g = tile.getContext("2d");
    const image = g.createImageData(size, size);
    const raw = Float32Array.from({ length: size * size }, () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(Math.random() * Math.PI * 2));
    const at = (x, y) => raw[((y + size) % size) * size + ((x + size) % size)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        // Slightly soft dots, like film and unlike pixel noise
        const n = 0.8 * at(x, y) + 0.3 * (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1));
        image.data.set([128 + n * GRAIN, 128 + n * GRAIN, 128 + n * GRAIN, 255], (y * size + x) * 4);
    }
    g.putImageData(image, 0, 0);
    return tile;
}

/** `photos` are <img> elements, or null for a blank. */
export function createViewer(photos) {
    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const g = canvas.getContext("2d");
    const texture = new CanvasTexture(canvas);
    texture.anisotropy = 8;
    const grain = g.createPattern(grainTile(), "repeat");
    let index = 0;
    let from = 0;
    let side = 1;
    let slide = 1;

    // Has the browser unpack the neighbours ahead of time, so that turning does not stutter
    const prepare = () => [1, photos.length - 1].forEach((by) => {
        const img = photos[(index + by) % photos.length];
        if (img?.complete && img.naturalWidth) img.decode().catch(() => {});
    });

    function photo(i, x) {
        const img = photos[i];
        if (img?.complete && img.naturalWidth) {
            const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
            const [w, h] = [img.naturalWidth * s, img.naturalHeight * s];
            g.save();
            g.beginPath();
            g.rect(x, 0, W, H);
            g.clip();
            g.drawImage(img, x + (W - w) / 2, (H - h) / 2, w, h);
            g.globalCompositeOperation = "overlay";
            g.translate(x, i * 97); // moves along with the photo, and is a different one each time
            g.fillStyle = grain;
            g.fillRect(0, -i * 97, W, H);
            g.restore();
            return;
        }
        const [u, v, light] = BLANKS[i % BLANKS.length];
        const c = g.createRadialGradient(x + W * u, H * v, 0, x + W * u, H * v, W * 0.95);
        c.addColorStop(0, light);
        c.addColorStop(0.45, "#7d7d86");
        c.addColorStop(1, "#1b1b20");
        g.fillStyle = c;
        g.fillRect(x, 0, W, H);
    }

    function draw() {
        const t = 1 - (1 - slide) ** 3;
        if (t < 1) photo(from, -side * t * W);
        photo(index, side * (1 - t) * W);
        g.font = "600 52px Poppins, system-ui, sans-serif";
        g.textBaseline = "top";
        // A soft shadow keeps it readable on bright photos
        g.save();
        g.shadowColor = "#0008";
        g.shadowBlur = 14;
        g.fillStyle = g.strokeStyle = "#fff";
        const count = `${index + 1}/${photos.length}`;
        g.fillText(count, W - 56 - g.measureText(count).width, 48);
        g.lineWidth = 6;
        g.strokeRect(56, 54, 88, 42);
        g.fillRect(150, 66, 8, 18);
        for (let i = 0; i < 3; i++) g.fillRect(65 + i * 25, 63, 20, 24);
        g.restore();
        texture.needsUpdate = true;
    }

    photos.forEach((img, i) => img?.addEventListener("load", () => {
        if (i === index) draw();
        prepare();
    }));
    prepare();
    draw();
    return {
        texture,
        get index() { return index; },
        turn(by) {
            [from, side, slide] = [index, by, 0];
            index = (index + by + photos.length) % photos.length;
            draw();
            prepare();
        },
        step(dt) {
            if (slide >= 1) return;
            slide = Math.min(1, slide + dt / 0.38);
            draw();
        },
    };
}
