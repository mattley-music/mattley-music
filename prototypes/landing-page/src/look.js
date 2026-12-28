// The one look all objects share: the logo's liquid chrome and gloss black. Purple is never paint, only light.
import { AddEquation, CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Texture, Vector2, Vector3, VideoTexture } from "three";
import { CHROME } from "../../logo-3d/src/chrome.js";

const uniforms = { uTime: { value: 0 }, uTint: { value: new Vector3(0x78, 0x33, 0xba).divideScalar(255) }, uVideo: { value: new Texture() }, uHasVideo: { value: 0 } };

const reflections = new Map();
/** Lets the chrome reflect the club video, like the logo does. Can be called again with another clip. */
export function reflectVideo(video) {
    const ready = () => {
        // A video the page may not read would make every picture fail
        try {
            const g = document.createElement("canvas").getContext("2d");
            g.drawImage(video, 0, 0, 1, 1);
            g.getImageData(0, 0, 1, 1);
        } catch {
            return;
        }
        if (!reflections.has(video)) reflections.set(video, new VideoTexture(video));
        uniforms.uVideo.value = reflections.get(video);
        uniforms.uHasVideo.value = 1;
    };
    video.readyState >= 2 ? ready() : video.addEventListener("loadeddata", ready, { once: true });
}

export const setTime = (seconds) => (uniforms.uTime.value = seconds);

const VERTEX = `
varying vec3 vSpot, vNormal2, vView, vWorld, vRadial;
varying vec2 vUv2;
void main() {
    vSpot = position; vNormal2 = normal; vUv2 = uv;
    vWorld = (modelMatrix * vec4(position, 1.)).xyz;
    vRadial = mat3(modelMatrix) * vec3(position.x, 0., position.z);
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vView = view.xyz;
    gl_Position = projectionMatrix * view;
}`;

const HEAD = `
varying vec3 vSpot, vNormal2, vView, vWorld, vRadial;
varying vec2 vUv2;
uniform float uTime, uHasVideo, uFace;
uniform vec2 uDome;
uniform vec3 uTint;
uniform sampler2D uVideo;
uniform mat3 normalMatrix;
float club(vec3 r) { return texture(uVideo, vec2(.5 + r.x * .45, .5 + r.y * .45)).r * uHasVideo; }
${CHROME}
// Flat faces are shaded as if they bulged like a droplet, and slow swells wander over everything, as on the logo
vec3 liquid() {
    vec3 n = normalize(vNormal2), p = vSpot;
    n.xz += p.xz * uDome * abs(n.y);
    float a = p.x * .62 + p.z * .38 - uTime * .7, b = p.z * .71 - p.x * .33 + uTime * .55;
    n += .085 * vec3(cos(a) - .5 * cos(b), 0., .6 * cos(a) + cos(b));
    n = normalize(normalMatrix * n);
    // The logo faces the viewer and catches the bright horizon. Things lying flat get the room turned towards them, so they do too.
    vec3 up = normalize(normalMatrix * vec3(0., 1., 0.)), to = normalize(mix(up, vec3(0., 0., sign(up.z)), uFace * smoothstep(.0, .35, abs(up.z)))), k = cross(up, to);
    float c = dot(up, to);
    n = n * c + cross(k, n) + k * dot(k, n) / (1. + c);
    return gl_FrontFacing ? n : -n;
}`;

function material(main, { dome = [0, 0], face = 0, extra = {}, ...options } = {}) {
    return new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: `${HEAD}\n${main}`, uniforms: { ...uniforms, uDome: { value: new Vector2(...dome) }, uFace: { value: face }, ...extra }, ...options });
}

/** `dome` for a face of this size, so that it bulges as much as the logo's platter does. */
export const bulge = (width, height) => [0.47 / width, 0.84 / height];

/** `face`: 0 leaves the reflected room as it is, 1 turns it fully towards flat faces, for things that are seen lying down. */
export function createMaterials({ dome, face = 0 }) {
    const chrome = (fine, options) => material(`void main() { gl_FragColor = vec4(shade(liquid(), normalize(vView), ${fine}), 1.); }`, options);
    return {
        /** Large calm faces, like the logo's platter. */
        chrome: chrome("0.", { dome, face }),
        /** Small round parts, like the logo's letters. */
        bead: chrome("1."),
        /** Gloss black: the same lights, but only the brightest ones show. */
        black: material(`void main() {
            vec3 n = liquid(), rd = normalize(vView);
            float edge = pow(1. - max(dot(n, -rd), 0.), 3.), light = dot(shade(n, rd, 0.), vec3(.33));
            gl_FragColor = vec4(vec3(.008, .008, .011) + vec3(.95, .96, 1.) * pow(light, 3.) * (.45 + .5 * edge), 1.);
        }`, { dome, face }),
        ink: material("void main() { gl_FragColor = vec4(.015, .012, .025, 1.); }"),
        /** The laser. */
        glow: material(`uniform float uGlow; void main() { gl_FragColor = vec4(mix(uTint * .25, vec3(.78, .60, .95), uGlow), 1.); }`, { extra: { uGlow: { value: 0 } } }),
        window: material(`void main() {
            vec3 n = liquid(), rd = normalize(vView);
            float edge = pow(1. - max(dot(n, -rd), 0.), 3.);
            gl_FragColor = vec4(shade(n, rd, 1.) * (.07 + .5 * edge), .34);
        }`, { dome, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
    };
}

/**
 * A ring of light in a dark groove around a key of radius `r`, like the backlit keys of the time: it says "press me".
 * `uLit` is its brightness from 0 (off) to 1, a little more when pointed at. `uWave` from 0 to 1 sends a second ring outwards.
 * For a flat square with sides of 2 (r + room). `fine` makes the lines thinner than on the Disc Man.
 * `over` draws it on top of everything, for places where the metal swells up and would cut the ring.
 */
export function haloMaterial(r, room, { fine = 1, over = false } = {}) {
    const reach = (room / fine).toFixed(3), half = (room / fine * 0.5).toFixed(3), away = (room / fine * 0.72).toFixed(3);
    const extra = { uLit: { value: 0 }, uWave: { value: 0 } };
    const m = material(`uniform float uLit, uWave;
void main() {
    float far = length(vUv2 - .5) * ${((2 * (r + room)) / fine).toFixed(3)}, d = far - ${(r / fine + 0.05).toFixed(3)}, soft = fwidth(far);
    float groove = smoothstep(.095 + soft, .095, abs(d)), line = smoothstep(.05 + soft, .05 - soft, abs(d));
    float glow = exp(-max(d, 0.) * 7.) * smoothstep(-.12, 0., d) * smoothstep(${reach}, ${half}, d);
    float ripple = smoothstep(.07, 0., abs(d - uWave * ${away})) * sin(3.1416 * min(uWave * 1.15, 1.));
    vec3 light = mix(vec3(.40, .22, .86), vec3(.78, .82, 1.), clamp(uLit, 0., 1.));
    vec4 c = vec4(vec3(.36, .16, .80), 1.) * clamp(glow * .75 * uLit + ripple * .75, 0., .85);
    c = mix(c, vec4(.02, .015, .05, 1.), groove * min(uLit * 3., 1.));
    c = mix(c, vec4(light, 1.), line * min(uLit * 1.6, 1.));
    gl_FragColor = c;
}`, { extra, transparent: true, depthWrite: false, depthTest: !over, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    return { material: m, uniforms: m.uniforms };
}

/** A lit display behind glass. */
export const screenMaterial = (map) => material(`uniform sampler2D uMap; void main() {
    vec3 n = liquid(), rd = normalize(vView);
    gl_FragColor = vec4(texture(uMap, vUv2).rgb + shade(n, rd, 1.) * .035, 1.);
}`, { extra: { uMap: { value: map } } });

/**
 * The disc. Its fine tracks split light: for every lamp, each spot sends one colour to the eye, which gives fans that
 * turn as you move. The colours are the brand palette instead of a full rainbow.
 */
export function discMaterial() {
    const extra = { uColour: { value: 1 }, uShine: { value: 1 }, uLamps: { value: [new Vector3(), new Vector3(), new Vector3()] } };
    const m = material(`
uniform float uColour, uShine;
uniform vec3 uLamps[3];
vec3 palette(float t) {
    vec3 c = mix(vec3(.58, .67, .93), vec3(.47, .20, .73), smoothstep(.0, .35, t));
    c = mix(c, vec3(.75, .54, .91), smoothstep(.35, .62, t));
    c = mix(c, vec3(1., .50, .12), smoothstep(.80, .95, t));
    return c * smoothstep(-.12, .06, t) * smoothstep(1.12, .92, t);
}
void main() {
    vec3 radial = normalize(vRadial), along = vec3(-radial.z, 0., radial.x), eye = normalize(cameraPosition - vWorld);
    vec3 c = shade(liquid(), normalize(vView), 0.) * .62 * uShine;
    for (int i = 0; i < 3; i++) {
        vec3 h = normalize(uLamps[i] - vWorld) + eye;
        float side = dot(h, along), across = abs(dot(h, radial)) * 1600.;
        vec3 fan = vec3(0.);
        for (float k = 1.; k < 4.; k++) fan += palette((across / k - 400.) / 300.) / k;
        c += fan * exp(-side * side * 45.) * 1.1 * uColour + vec3(.86, .88, .95) * exp(-side * side * 200.) * .6 * uShine;
    }
    gl_FragColor = vec4(c, 1.);
}`, { dome: bulge(12, 12), face: 0.85, extra });
    return { material: m, uniforms: m.uniforms };
}

/**
 * Letters like those of the logo, drawn from a distance field. `uGrown` lets them swell from a few drops to full letters,
 * `uLit` goes from resting to pointed at, `uAt` is where the word starts, so that one wave runs through neighbours alike.
 */
export function letterMaterial(field, size, tube) {
    const extra = { uField: { value: field }, uSize: { value: new Vector2(...size) }, uTube: { value: tube }, uGrown: { value: 1 }, uLit: { value: 0 }, uAt: { value: 0 } };
    const m = material(`
uniform sampler2D uField;
uniform vec2 uSize;
uniform float uTube, uGrown, uLit, uAt;
float field(vec2 p) {
    float x = p.x + uAt, wave = .35 + .65 * uLit;
    p.y += wave * (2.6 * sin(x * .0105 - uTime * 1.0) + 1.1 * sin(x * .023 - uTime * 1.55 + .8));
    p.x += wave * 1.2 * sin(p.y * .05 + x * .008 + uTime * .9);
    return texture(uField, p / uSize).r + (1. - uGrown) * uTube * 1.15;
}
void main() {
    vec2 p = vec2(vUv2.x, 1. - vUv2.y) * uSize;
    float d = field(p), soft = fwidth(p.x);
    float cover = smoothstep(soft * .7, -soft * .7, d);
    if (cover <= 0.) discard;
    vec2 e = vec2(2.2, 0.), slope = vec2(field(p + e.xy) - field(p - e.xy), field(p + e.yx) - field(p - e.yx)) / 4.4;
    // Round like a tube: steep at the edge, level along the middle
    float rim = 1. - clamp(-d / (uTube * max(uGrown, .15)), 0., 1.);
    slope *= rim / max(length(slope), 1.);
    vec3 n = vec3(slope.x, -slope.y, sqrt(max(1. - dot(slope, slope), .0004)));
    float x = p.x + uAt;
    n.x += .16 * cos(x * .012 - uTime * 1.15 + 1.);
    n.y += .10 * sin(x * .017 - uTime * .8);
    vec3 rd = normalize(vec3((vUv2 - .5) * vec2(.34, .06), -1.));
    vec3 c = shade(normalize(n), rd, 1.);
    gl_FragColor = vec4(c * cover * mix(.62, 1., uLit), 1.);
}`, { extra });
    return { material: m, uniforms: m.uniforms };
}
