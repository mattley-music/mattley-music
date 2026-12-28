// Writes cover.html, a 3000x3000 still of the undistorted chrome platter, lying like a rising sun, on black. Uses the logo's own shader, with the
// chrome kept as it was when the covers were made (chrome.js here), so they can always be made again.
import { readFileSync, writeFileSync } from "node:fs";
import { CHROME } from "./chrome.js";

const source = readFileSync(new URL("../logo-3d/src/logo3d.js", import.meta.url), "utf8");
const PLATTER = { outer: 46.84, inner: 11.36, cut: -3.741 };
const AXIS = (PLATTER.cut + PLATTER.outer) / 2;
const TAN = Math.tan((8 * Math.PI) / 180);
let shader = source.match(/const FRAGMENT = `([\s\S]*?)`;/)[1];
shader = new Function("PLATTER", "AXIS", "TAN", "CHROME", `return \`${shader}\``)(PLATTER, AXIS, TAN, CHROME);

const swap = (from, to) => {
    if (!shader.includes(from)) throw new Error(`logo shader changed, not found: ${from}`);
    shader = shader.replace(from, to);
};
swap("shade(n * turn, rd, isWord ? 1. : 0.)", "shade(n * turn, rd, isWord)");
// cover.html shows purple and light streaks, #silver leaves both out. #silver,melt,slant softens and tilts the horizon:
// #silver,.10,0 is the "soft-line" cover, #silver,.12,.18 the "slant" cover
swap("uniform vec3 uTint;", "uniform vec3 uTint;\nuniform float uExtras;");
swap("float glow = lamp(r, isWord);", "float glow = lamp(r, isWord) * uExtras;");
// No distortion: every wave off, exact outline, calm surface
swap("return 1.9 * sin(x * .040 - uTime * 1.0) + .7 * sin(x * .088 - uTime * 1.55 + .8);", "return 0.;");
swap("return 5. * sin(x * .046 - uTime * 1.15 + 1.);", "return 0.;");
swap("q.x += 1.3 * sin(q.y * .052 - uTime * 1.05);", "");
swap("p.xy += .55 * sin(p.yx * .085 + uTime * vec2(.8, 1.0));", "");
swap(".34 * swell", "0. * swell");
swap("r.y + .05 * sin(r.x * 2.6 + uTime * .4) + .02 * sin(r.x * 7. - uTime * .6)", "r.y - .10 * r.x * r.x + .06");
swap("float y = r.y + .06 * sin(r.x * 3. + uTime * .4);\n    float low", "float y = r.y - .10 * r.x * r.x + .06;\n    float low");
swap("(.62 + .28 * sin(r.x * 2.2 + uTime * .5))", ".85");
// One smooth lens with a rounded rim, so the horizon runs in a clean curve
swap("1.5 * smoothstep(0., 17., -d)", "0.");
// A studio for a single still: the sky darkens upwards and lights up again at the rim, the floor does the same downwards
swap("float light = (.24 + 1.25 * smoothstep(.75, .06, y)) * smoothstep(.01, .065, y);",
    "float light = (.05 + 1.75 * pow(smoothstep(.52, .03, y), 1.25) + 1.5 * smoothstep(.60, .70, y) * smoothstep(.97, .80, y)) * smoothstep(.0, .045, y);");
swap("light += (.02 + .75 * smoothstep(-.12, -.75, y)) * smoothstep(.055, .015, y);",
    "light += (.012 + 1.15 * pow(smoothstep(-.10, -.50, y), 1.4) * smoothstep(-.74, -.56, y) + 1.1 * smoothstep(-.80, -.88, y) * smoothstep(-1., -.93, y)) * smoothstep(.045, .0, y);");
swap("light += .7 * smoothstep(.16, .05, abs(r.x + .5)) * smoothstep(.10, .04, y);",
    "light += uExtras * (.55 * smoothstep(.07, .02, abs(r.x + .36 + .25 * y)) + .3 * smoothstep(.03, .01, abs(r.x + .24 + .25 * y)));");
swap("smoothstep(.02, -.16, y) * smoothstep(-.62, -.16, y)", "smoothstep(.02, -.12, y) * smoothstep(-.50, -.14, y)");
// The lively version: same light and contrast, but the horizon melts instead of cutting, runs at a slight slant,
// and the rim rolls into the face without a kink
swap("uniform float uExtras;", "uniform float uExtras, uMelt, uSlant;");
swap("return (length(vec2(max(d + 6., 0.) / 6., p.z / thick)) - 1.) * 3.;",
    "float rim = max(d + 6., 0.) / 6.;\n    if (uMelt > 0.) rim = pow(max(d + 8., 0.) / 8., 1.5);\n    return (length(vec2(rim, p.z / thick)) - 1.) * 3.;");
swap("return .02 + light",
    "if (uMelt > 0.) {\n        y += uSlant * r.x;\n        float sky = .05 + 1.75 * pow(smoothstep(.52, .03, y), 1.25) + 1.5 * smoothstep(.58, .70, y) * smoothstep(.97, .80, y);\n        float ground = .012 + 1.15 * pow(smoothstep(-.10, -.50, y), 1.4) * smoothstep(-.74, -.56, y) + 1.1 * smoothstep(-.80, -.88, y) * smoothstep(-1., -.93, y);\n        light = mix(ground, sky, pow(smoothstep(-uMelt, uMelt, y), 1.6)) * (1. - 1.2 * uSlant * r.x);\n    }\n    return .02 + light");
// Lying on its cut edge, the platter is wide and low, so the dome has to bend the reflection more in that direction
swap("vec2(.005, .009)", "vec2(.0125, .0045)");
swap("color = disc + word * (1. - disc.a);", "color = disc;");

writeFileSync(new URL("cover.html", import.meta.url), `<!DOCTYPE html><meta charset="utf-8"><title>Spotify cover</title>
<style>body{margin:0;background:#000}canvas{display:block}</style><canvas id="out" width="3000" height="3000"></canvas>
<script>
const SIZE = 3000, WIDTH = 2280;
const out = document.getElementById("out").getContext("2d");

function platter() {
    const units = 100, w = 4800, h = 2640; // drawn at double size, then scaled down for clean edges
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const gl = c.getContext("webgl2", { alpha: true, preserveDrawingBuffer: true });
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, "#version 300 es\\nin vec2 position;void main(){gl_Position=vec4(position,0.,1.);}"], [gl.FRAGMENT_SHADER, ${JSON.stringify(shader)}]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "position"); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = (n) => gl.getUniformLocation(p, n);
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u("uSize"), w, h);
    gl.uniform2f(u("uField"), 2, 2);
    gl.uniform3f(u("uWord"), 9999, 0, 1);
    gl.uniform3f(u("uDisc"), 0, 0, 1);
    gl.uniform1f(u("uExtras"), location.hash ? 0 : 1);
    const [, melt = 0, slant = 0] = location.hash.split(",");
    gl.uniform1f(u("uMelt"), +melt);
    gl.uniform1f(u("uSlant"), +slant);
    gl.uniform3f(u("uTint"), 0x78 / 255, 0x33 / 255, 0xba / 255);
    gl.uniform1f(u("uDist"), (units * h) / w / 2 / ${TAN});
    // Turned a quarter: the cut edge becomes the bottom
    gl.uniformMatrix3fv(u("uTurn"), false, [0, -1, 0, 1, 0, 0, 0, 0, 1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return c;
}

const sun = platter();
const scale = WIDTH / 93.68;                       // cover pixels per logo unit
const w = 100 * scale, h = w * (sun.height / sun.width);
out.fillStyle = "#000";
out.fillRect(0, 0, SIZE, SIZE);
out.imageSmoothingQuality = "high";
out.drawImage(sun, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
document.title = "ready";
</script>`);
