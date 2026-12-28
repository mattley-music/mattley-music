// Bundles the logo into one self-contained HTML file that opens without a server.
import { build } from "esbuild";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const { outputFiles } = await build({
    entryPoints: ["src/demo.js"],
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2020",
    write: false,
});
const js = outputFiles[0].text.replaceAll("</script", "<\\/script");
// The demo carries its media inside the page. The real site would load them as normal files.
const types = { webm: "video/webm", mp4: "video/mp4", jpg: "image/jpeg" };
const html = readFileSync("src/demo.html", "utf8")
    .replace(/media\/[a-z]+\.(webm|mp4|jpg)/g, (f, ext) => `data:${types[ext]};base64,${readFileSync(`src/${f}`, "base64")}`)
    .replace("/*BUNDLE*/", () => js);
writeFileSync("mattley-logo-3d.html", html);
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
console.log(`script ${kb(gzipSync(js).length)} gzipped`);
for (const f of ["background.webm", "background.mp4", "poster.jpg"]) console.log(f, kb(statSync(`src/media/${f}`).size));
