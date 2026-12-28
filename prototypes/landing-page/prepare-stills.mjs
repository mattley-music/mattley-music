// Makes the still pictures of the logo and the icons that stand on the start screen until the live ones are ready. They show the
// first moment of the animation, so run this again after a change to the logo, the icons, their metal or the first background clip.
// Usage: npm run build && node prepare-stills.mjs && npm run build     needs Google Chrome and ImageMagick.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333;
const tmp = mkdtempSync(join(tmpdir(), "stills-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ["--headless=new", "--no-first-run", "--hide-scrollbars", "--use-angle=metal", `--remote-debugging-port=${PORT}`, `--user-data-dir=${tmp}/profile`, "about:blank"], { stdio: "ignore" });
try {
    let page;
    for (let i = 0; i < 50 && !page; i++) {
        await sleep(200);
        page = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => {});
    }
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => (socket.onopen = r));
    const waiting = new Map();
    socket.onmessage = ({ data }) => {
        const { id, result } = JSON.parse(data);
        waiting.get(id)?.(result);
    };
    const send = (method, params) => new Promise((r) => {
        waiting.set(waiting.size + 1, r);
        socket.send(JSON.stringify({ id: waiting.size, method, params }));
    });

    // Upright and wide: size of the window, and the part of it that holds the logo, in the units of logo3d.js
    for (const [name, width, height, units, output] of [["tall", 440, 880, 230 / 226, 880], ["wide", 1440, 1000, 124 / 300, 1800]]) {
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
        // Without motion, only the poster image is reflected and nothing moves
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
        await send("Page.navigate", { url: pathToFileURL("mattley-landing-page.html").href });
        await sleep(4000);
        const { result } = await send("Runtime.evaluate", { returnByValue: true, expression: `(() => {
            const canvas = document.querySelector(".logo canvas");
            window.logo.renderAt(0, 0);
            const icons = [...document.querySelectorAll(".social a")].map((a) => a.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2, (r.width * 38) / 24]);
            return { png: canvas.toDataURL().split(",")[1], w: canvas.width, h: canvas.height, icons };
        })()` });
        const { png, w, h, icons } = result.value;
        const file = join(tmp, `${name}.png`);
        writeFileSync(file, Buffer.from(png, "base64"));
        const save = (args, to, quality, alpha) => execFileSync("magick", [...args, "-strip", "-define", "webp:method=6", "-define", `webp:alpha-quality=${alpha}`, "-quality", quality, `src/media/${to}.webp`]);
        save([file, "-gravity", "center", "-crop", `${w}x${Math.round(w * units)}+0+0`, "+repage", "-resize", `${output}x`], `logo-${name}`, "74", 80);
        if (name === "tall") {
            const tiles = icons.flatMap(([x, y, size]) => {
                const [s, k] = [Math.round((size * w) / width), w / width];
                return ["(", file, "-crop", `${s}x${s}+${Math.round(x * k - s / 2)}+${Math.round(y * k - s / 2)}`, "+repage", "-resize", "184x184!", ")"];
            });
            save([...tiles, "+append"], "social", "70", 40);
        }
    }
} finally {
    chrome.kill();
}
