// Builds the start page and the two legal pages, twice: as a website in site/, with its media as normal files, and as single
// HTML files that carry everything inside and open without a server.
import { build } from "esbuild";
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { wordField } from "../logo-3d/src/letter-field.js";
import { packField } from "./src/field-pack.js";

const bundle = async (file, define) => {
    const { outputFiles } = await build({ entryPoints: [file], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define });
    return outputFiles[0].text;
};
const read = (file) => readFileSync(`src/${file}`, "utf8");
const MEDIA = /media\/([a-z-]+\.(webm|mp4|jpg|svg|woff|json|webp))/g;
const types = { webm: "video/webm", mp4: "video/mp4", jpg: "image/jpeg", svg: "image/svg+xml", woff: "font/woff", json: "application/json", webp: "image/webp" };
const folder = (ext) => ({ svg: "../../client/src/assets/img/", woff: "src/media/", json: "src/media/", webp: "src/media/" })[ext] ?? "../logo-3d/src/media/";
rmSync("site", { recursive: true, force: true });
mkdirSync("site/media", { recursive: true });
// Icons, the picture for shared links and the files search engines ask for
cpSync("src/static", "site", { recursive: true });

const START = "mattley-landing-page.html";
function page(file, html, css, script, js) {
    const full = html.replace("/*CSS*/", () => read(css));
    writeFileSync(file, full
        .replace("<!--PRELOAD-->\n", "").replace("<!--HOME-->", START)
        .replace(MEDIA, (_, name, ext) => `data:${types[ext]};base64,${readFileSync(folder(ext) + name, "base64")}`)
        .replace("<!--SCRIPT-->", () => `<script type="module">${js.replaceAll("</script", "<\\/script")}</script>`));
    // The script loads at once and beside the media, not after them
    writeFileSync(`site/${file === START ? "index.html" : file}`, full
        .replace("<!--PRELOAD-->", `<link rel="modulepreload" href="${script}">`).replace("<!--HOME-->", "./")
        .replace("<!--SCRIPT-->", `<script type="module" src="${script}"></script>`));
    writeFileSync(`site/${script}`, js);
    for (const [, name, ext] of full.matchAll(MEDIA)) copyFileSync(folder(ext) + name, `site/media/${name}`);
}

// The background worker travels inside the main script as text
const js = await bundle("src/page.js", { WORD_FIELD: packField(wordField()), WORKER_SOURCE: JSON.stringify(await bundle("src/surfaces-worker.js")) });
page(START, read("page.html"), "sections.css", "page.js", js);
const legal = await bundle("src/legal.js", {});
for (const [name, title] of [["impressum", "Impressum"], ["datenschutz", "Datenschutz"]]) {
    page(`${name}.html`, read("legal.html").replace("<!--TITLE-->", title).replace("<!--CONTENT-->", () => read(`${name}.html`)), "legal.css", "legal.js", legal);
}
console.log(`script ${(gzipSync(js, { level: 9 }).length / 1024).toFixed(0)} KB gzipped`);
