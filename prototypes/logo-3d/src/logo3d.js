import { CHROME } from "./chrome.js";
import { WORD_WIDTH, wordField } from "./letter-field.js";

// The platter, taken 1:1 from the original artwork: client/src/assets/img/logo.svg. The full logo is 256 units wide.
const PLATTER = { x: 208.727, outer: 46.84, inner: 11.36, cut: -3.741 };
// Spin axis, measured from the spindle hole: 0 is the spindle, this is the middle of the visible platter.
const AXIS = (PLATTER.cut + PLATTER.outer) / 2;
const SPEED = (Math.PI * 2) / 7; // one turn in 7 s
const TAN = Math.tan((8 * Math.PI) / 180); // half of a 16 degree view

const VERTEX = `#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0., 1.); }`;

// Letters and platter are distance fields walked by one ray per pixel, so they can flow like a real liquid
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uSize, uField;
uniform vec3 uWord, uDisc;     // xy position, z scale
uniform vec3 uTint;
uniform mat3 uTurn;            // the platter's rotation
uniform float uDist, uTime, uDiscAt, uHasVideo;
uniform sampler2D uLetters, uVideo;
out vec4 color;

const float TAN = ${TAN.toFixed(6)}, TUBE = 1.95;
const float OUTER = ${PLATTER.outer.toFixed(3)}, INNER = ${PLATTER.inner.toFixed(3)}, CUT = ${PLATTER.cut.toFixed(3)}, AXIS = ${AXIS.toFixed(3)};

// One wave runs through the whole logo: a long swell and a shorter one following it. x counts from the word's middle.
float swellY(float x) { return 1.9 * sin(x * .040 - uTime * 1.0) + .7 * sin(x * .088 - uTime * 1.55 + .8); }
float swellZ(float x) { return 5. * sin(x * .046 - uTime * 1.15 + 1.); }

float word(vec3 p) {
    p.y += swellY(p.x);
    p.x += .5 * sin(p.y * .16 + p.x * .03 + uTime * .9);
    p.z += swellZ(p.x);
    float d = texture(uLetters, vec2(p.x, -p.y) / uField + .5).r;
    return length(vec2(max(d + TUBE, 0.), p.z)) - TUBE;
}

// Like max(), but melts the corner where both meet
float smax(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.) / k;
    return max(a, b) + h * h * k * .25;
}

float disc(vec3 p) {
    // The wave that leaves the Y arrives here next. It passes through the room, not through the turning platter.
    vec3 q = p * uTurn;
    float x = q.x * uDisc.z + uDiscAt;
    q.y += swellY(x) / uDisc.z;
    q.x += 1.3 * sin(q.y * .052 - uTime * 1.05);
    q.z += .55 * swellZ(x) / uDisc.z;
    p = uTurn * q;
    p.x += AXIS;
    // The outline also drifts a little by itself, enough to feel liquid and still be the logo
    p.xy += .55 * sin(p.yx * .085 + uTime * vec2(.8, 1.0));
    float r = length(p.xy);
    float d = smax(smax(r - OUTER, INNER - r, 2.), CUT - p.x, 6.);
    // Slow swells wander over the domed face and bend the reflections
    float swell = sin(p.x * .13 + p.y * .07 - uTime * .9) + sin(p.y * .15 - p.x * .05 + uTime * .7);
    float thick = 3.2 + 1.5 * smoothstep(0., 17., -d) + .34 * swell * smoothstep(1., 9., -d);
    return (length(vec2(max(d + 6., 0.) / 6., p.z / thick)) - 1.) * 3.;
}

float map(vec3 p, bool isWord) { return isWord ? word(p) : disc(p); }

vec3 normalAt(vec3 p, bool isWord) {
    vec2 e = vec2(.12, -.12);
    return normalize(e.xyy * map(p + e.xyy, isWord) + e.yyx * map(p + e.yyx, isWord)
        + e.yxy * map(p + e.yxy, isWord) + e.xxx * map(p + e.xxx, isWord));
}

float club(vec3 r) { return texture(uVideo, vec2(.5 + r.x * .45, .5 + r.y * .45)).r * uHasVideo; }
${CHROME}
// Walks a ray through the box around one part. "turn" is that part's rotation: the part turns, the room stays still.
vec4 trace(vec3 ro, vec3 rd, mat3 turn, vec3 box, float pixel, bool isWord) {
    vec3 o = turn * ro, d = turn * rd, inv = 1. / d;
    vec3 a = (-box - o) * inv, b = (box - o) * inv, lo = min(a, b), hi = max(a, b);
    float t = max(max(lo.x, lo.y), lo.z), end = min(min(hi.x, hi.y), hi.z);
    if (t > end) return vec4(0.);
    float best = 1e3, bestT = t;
    for (int i = 0; i < 56 && t < end; i++) {
        float f = map(o + d * t, isWord);
        if (f < best) { best = f; bestT = t; }
        if (f < .01) break;
        t += f * .8;
    }
    // Fade by how closely the ray missed: smooth outlines without extra samples
    float cover = 1. - smoothstep(0., pixel * 1.2, best - .01);
    if (cover <= 0.) return vec4(0.);
    vec3 p = o + d * bestT, n = normalAt(p, isWord);
    // Shade the platter's face as if it bulged like a droplet, so every angle shows sky, horizon and floor
    if (!isWord) n = normalize(n + vec3(p.xy * vec2(.005, .009), 0.) * abs(n.z));
    return vec4(shade(n * turn, rd, isWord ? 1. : 0.), 1.) * cover;
}

void main() {
    vec3 rd = normalize(vec3((gl_FragCoord.xy * 2. - uSize) / uSize.y * TAN, -1.));
    vec3 ro = vec3(0., 0., uDist);
    float pixel = 2. * TAN * uDist / uSize.y;
    vec4 word = trace((ro - vec3(uWord.xy, 0.)) / uWord.z, rd, mat3(1.), vec3(uField * .5 - 1., 7.2), pixel / uWord.z, true);
    vec4 disc = trace((ro - vec3(uDisc.xy, 0.)) / uDisc.z, rd, uTurn, vec3(31., 53., 10.), pixel / uDisc.z, false);
    color = disc + word * (1. - disc.a);
}`;

/** Starts to build a program. The browser does that in the background, so start all of them before `finishProgram` waits for one. */
export function startProgram(gl, fragment = FRAGMENT) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "position");
    gl.linkProgram(program);
    return program;
}

export function finishProgram(gl, program) {
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    throw new Error([gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s))].filter(Boolean).join("\n"));
}

/** Waits for the graphics chip without holding up the page, where the browser can tell. */
async function compiled(gl, programs) {
    const { COMPLETION_STATUS_KHR: DONE } = gl.getExtension("KHR_parallel_shader_compile") ?? {};
    while (DONE && !gl.isContextLost() && !programs.every((p) => gl.getProgramParameter(p, DONE))) await new Promise((next) => setTimeout(next, 8));
}

/** The video's poster image, which the chrome reflects until the video plays. */
async function posterOf(video) {
    if (!video?.poster) return null;
    const image = Object.assign(new Image(), { src: video.poster });
    return image.decode().then(() => image, () => null);
}

function bindTexture(gl, unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
}

/**
 * Draws the logo in liquid chrome on a transparent canvas that follows its parent's size.
 * The letters swell like water, the platter warps gently and turns around the vertical axis. Drag to spin it by hand.
 * Pass the background <video> and the chrome reflects it. `tint` is a coloured light in that reflection (#rrggbb).
 * `field` is the result of wordField(), if it has been worked out before.
 * `rest` is how many ms it stays in its starting pose, so that it can take over from a still picture of itself.
 * `extra` draws more things into the same picture: { fragment, draw }, its shader and draw(gl, info), which returns { layout(ratio), draw({ time, hasVideo, still }) }.
 */
export async function createLogo3D(canvas, { video, tint = "#000000", extra, field = wordField(), rest = 0 } = {}) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false });
    if (!gl) throw new Error("WebGL 2 is not available");
    const program = startProgram(gl);
    const second = extra?.fragment && startProgram(gl, extra.fragment);
    const [poster] = await Promise.all([posterOf(video), compiled(gl, second ? [program, second] : [program])]);
    gl.useProgram(finishProgram(gl, program));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const names = ["uSize", "uField", "uWord", "uDisc", "uDist", "uTime", "uTint", "uTurn", "uDiscAt", "uHasVideo", "uLetters", "uVideo"];
    const u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]));
    bindTexture(gl, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, field.w, field.h, 0, gl.RED, gl.FLOAT, field.data);
    bindTexture(gl, 1); // stays bound, video frames go here
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    if (poster) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, poster);
    gl.uniform1f(u.uHasVideo, poster ? 1 : 0);
    gl.uniform1i(u.uLetters, 0);
    gl.uniform1i(u.uVideo, 1);
    gl.uniform2f(u.uField, field.width, field.height);
    gl.uniform3fv(u.uTint, [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255));

    // It gets the full-screen triangle at attribute 0, the video on texture unit 1, and may use the units from 2 on
    const also = extra?.draw(gl, { canvas, program: second, tint, videoUnit: 1 });
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const base = () => (still.matches ? 0 : SPEED);
    let angle = 0;
    let time = 0;
    let velocity = 0;
    let dragX = null;
    let lastMove = 0;
    let last = 0;
    let frame = 0;
    let frozen = false;
    let awake = true;
    let videoTime = -1;
    let hasVideo = !!poster;
    let begin = null;

    function draw() {
        if (video && video.readyState >= 2 && video.currentTime !== videoTime) {
            videoTime = video.currentTime;
            try {
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
                hasVideo = true;
            } catch (error) {
                // The logo must not stand still because a browser keeps its video to itself
                console.warn("No video in the reflections:", error);
                video = null;
            }
            gl.uniform1f(u.uHasVideo, hasVideo ? 1 : 0);
        }
        gl.uniform1f(u.uTime, time);
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        gl.uniformMatrix3fv(u.uTurn, false, [c, 0, s, 0, 1, 0, -s, 0, c]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (!also) return;
        also.draw({ time, hasVideo, still: still.matches });
        gl.useProgram(program);
        gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function layout() {
        const { clientWidth: w, clientHeight: h } = canvas.parentElement;
        if (!w || !h || !awake) return;
        const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(5e6 / (w * h)));
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(u.uSize, canvas.width, canvas.height);
        const aspect = w / h;
        const stacked = aspect < 1;
        const [bw, bh] = stacked ? [226, 230] : [300, 124];
        gl.uniform1f(u.uDist, Math.max(bh, bw / aspect) / 2 / TAN);
        gl.uniform3f(u.uWord, stacked ? 0 : WORD_WIDTH / 2 - 128, stacked ? -72 : 0, 1);
        gl.uniform3f(u.uDisc, stacked ? 0 : PLATTER.x + AXIS - 128, stacked ? 28 : 0, stacked ? 1.6 : 1);
        gl.uniform1f(u.uDiscAt, stacked ? 0 : PLATTER.x + AXIS - WORD_WIDTH / 2);
        also?.layout(ratio);
        draw(); // resizing clears the canvas
    }

    function loop(now) {
        frame = requestAnimationFrame(loop); // first, so that one failed picture does not end the movement
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        begin ??= now;
        if (now - begin < rest) return draw();
        if (dragX === null) {
            velocity += (base() - velocity) * (1 - Math.exp(-1.6 * dt));
            angle += velocity * dt;
        }
        if (!still.matches) time += dt;
        draw();
    }

    // Letting go keeps the momentum, then the platter settles back to normal speed
    const down = (e) => {
        dragX = e.clientX;
        velocity = 0;
        lastMove = e.timeStamp;
        canvas.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
        if (dragX === null) return;
        const d = (e.clientX - dragX) * 0.012;
        const dt = Math.max((e.timeStamp - lastMove) / 1000, 0.004);
        dragX = e.clientX;
        lastMove = e.timeStamp;
        angle += d;
        velocity = Math.max(-16, Math.min(16, d / dt));
    };
    const up = (e) => {
        if (dragX !== null && e.timeStamp - lastMove > 90) velocity = 0;
        dragX = null;
    };
    const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
    canvas.style.touchAction = "pan-y";
    for (const [name, fn] of Object.entries(events)) canvas.addEventListener(name, fn);

    const resize = new ResizeObserver(layout);
    resize.observe(canvas.parentElement);
    // No work while scrolled out of view
    const seen = new IntersectionObserver(([e]) => {
        cancelAnimationFrame(frame);
        if (!e.isIntersecting) {
            // Gives the graphics memory back
            awake = false;
            canvas.width = canvas.height = 1;
            return;
        }
        if (!awake) {
            awake = true;
            layout();
        }
        if (!frozen) frame = requestAnimationFrame(loop);
    }, { rootMargin: "-1px" });
    seen.observe(canvas.parentElement);
    layout();

    return {
        /** Freezes the logo at a fixed angle and moment, for posters and tests. */
        renderAt(a, t = 0) {
            frozen = true;
            cancelAnimationFrame(frame);
            angle = a;
            time = t;
            draw();
        },
        destroy() {
            cancelAnimationFrame(frame);
            resize.disconnect();
            seen.disconnect();
            for (const [name, fn] of Object.entries(events)) canvas.removeEventListener(name, fn);
            gl.getExtension("WEBGL_lose_context")?.loseContext();
        },
    };
}
