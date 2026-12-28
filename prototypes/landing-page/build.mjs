// Builds the start page and the two legal pages, twice: as a website in site/, with its media as normal files, and as single
// HTML files that carry everything inside and open without a server.
import { build } from "esbuild";
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { wordField } from "../logo-3d/src/letter-field.js";
import { packField } from "./src/field-pack.js";

const options = { bundle: true, minify: true, format: "esm", target: "es2022" };
const bundle = async (file, define, external) => {
    const { outputFiles } = await build({ ...options, entryPoints: [file], write: false, define, external });
    return outputFiles[0].text;
};
const read = (file) => readFileSync(`src/${file}`, "utf8");
const MEDIA = /media\/([a-z-]+\.(webm|mp4|jpg|woff|json|webp))/g;
const types = { webm: "video/webm", mp4: "video/mp4", jpg: "image/jpeg", woff: "font/woff", json: "application/json", webp: "image/webp" };
const folder = (ext) => ({ woff: "src/media/", json: "src/media/", webp: "src/media/" })[ext] ?? "../logo-3d/src/media/";
rmSync("site", { recursive: true, force: true });
mkdirSync("site/media", { recursive: true });
// Icons, the picture for shared links and the files search engines ask for
cpSync("src/static", "site", { recursive: true });

/** Goes behind an address and changes with the content, so nobody gets an old file with a new page. Browsers keep old tab icons for weeks. */
const version = (content) => `?v=${createHash("sha256").update(content).digest("hex").slice(0, 8)}`;

/** Saves a script and returns its address. */
function script(name, js) {
    writeFileSync(`site/${name}`, js);
    console.log(`${name}: ${(gzipSync(js, { level: 9 }).length / 1024).toFixed(0)} KB gzipped`);
    return name + version(js);
}

const START = "mattley-landing-page.html";
function page(file, html, css, script, js, preload = "") {
    const full = html.replace("/*CSS*/", () => read(css))
        .replace(/href="((?:favicon|icon|apple-touch-icon)\.(?:ico|png))"/g, (_, name) => `href="${name}${version(readFileSync(`src/static/${name}`))}"`);
    writeFileSync(file, full
        .replace("<!--PRELOAD-->\n", "").replace("<!--HOME-->", START)
        .replace(MEDIA, (_, name, ext) => `data:${types[ext]};base64,${readFileSync(folder(ext) + name, "base64")}`)
        .replace("<!--SCRIPT-->", () => `<script type="module">${js.replaceAll("</script", "<\\/script")}</script>`));
    // The script loads at once and beside the media, not after them. What it brings in later is in place already.
    writeFileSync(`site/${file === START ? "index.html" : file}`, full
        .replace("<!--PRELOAD-->", `${preload}<link rel="modulepreload" href="${script}">`).replace("<!--HOME-->", "./")
        .replace("<!--SCRIPT-->", `<script type="module" src="${script}"></script>`));
    for (const [, name, ext] of full.matchAll(MEDIA)) copyFileSync(folder(ext) + name, `site/media/${name}`);
}

// The background worker travels inside the main script as text
const define = { WORD_FIELD: packField(wordField()), WORKER_SOURCE: JSON.stringify(await bundle("src/surfaces-worker.js")) };
// On the website a small script starts the logo and then loads the large one with everything else. The single files hold both in one.
const objects = script("objects.js", await bundle("src/objects.js", define));
const small = script("page.js", (await bundle("src/page.js", define, ["./objects.js"])).replace("./objects.js", `./${objects}`));
const still = (name, shape) => `<link rel="preload" as="image" href="media/logo-${name}.webp" media="(${shape}-aspect-ratio:${name === "tall" ? "1/1" : "1001/1000"})" fetchpriority="high">\n`;
page(START, read("page.html"), "sections.css", small, await bundle("src/page.js", define), still("tall", "max") + still("wide", "min"));
const legal = await bundle("src/legal.js", {});
const legalScript = script("legal.js", legal);
for (const [name, title] of [["impressum", "Impressum"], ["datenschutz", "Datenschutz"]]) {
    page(`${name}.html`, read("legal.html").replace("<!--TITLE-->", title).replace("<!--CONTENT-->", () => read(`${name}.html`)), "legal.css", legalScript, legal);
}
