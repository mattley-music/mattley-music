/**
 * The liquid chrome that every object on the site is made of. GLSL functions, shared by the logo, the disc player and the
 * camera, so all of them reflect the same world. Needs uniforms uTime and uTint, and a function club(r): the light of the
 * background video in direction r. Directions are as seen by the viewer: y up, z towards them.
 */
export const CHROME = `
// One soft light at height "at". Where a pixel sees more than one ribbon at once, "blur" melts them together instead of letting them flicker.
float band(float x, float at, float width, float blur) {
    float w = width * width + blur * blur;
    x -= at;
    return width / sqrt(w) * exp(-x * x / w);
}

// What the metal sees: a black studio with long soft lights that hang in waves. Every curve of an object pulls them into
// ribbons of white, grey and black that flow along its shape, which is what makes chrome look liquid.
// fine = 1 is for thin parts such as letters and cables: fewer and wider ribbons, so they stay bright and readable.
float studio(vec3 r, float fine, vec2 blur) {
    float x = r.x + .10 * sin(r.y * 3.4 - uTime * .31), y = r.y + .13 * sin(r.x * 2.3 + r.z * 1.3 + uTime * .37) + .04 * sin(r.x * 5.1 - uTime * .53);
    float light = .10 + 1.25 * band(y, .45, .18, blur.y) + .95 * band(y, .97, .13, blur.y) + .16 * band(y, .72, .2, blur.y);
    light += .85 * band(y, -.09, .065, blur.y) + .55 * band(y, -.40, .15, blur.y) + .80 * band(y, -.90, .13, blur.y);
    light += .80 * band(x, -.70, .10, blur.x) + .55 * band(x, .78, .09, blur.x);
    light = mix(light, .30 + 1.35 * band(y, .42, .30, blur.y) + .75 * band(y, -.42, .26, blur.y) + .5 * band(x, -.70, .16, blur.x), fine);
    light *= 1. - .93 * band(y, .10 - .09 * fine, .075, blur.y) - .75 * (1. - fine) * band(y, -.225, .045, blur.y);
    return max(light, 0.);
}

vec3 shade(vec3 n, vec3 rd, float fine) {
    vec3 r = reflect(rd, n);
    // The faintest cold and warm split, as in real polished metal
    vec2 blur = min(fwidth(r.xy) * .8, .5);
    vec3 shift = vec3(.004, .004, 0.), c = vec3(studio(normalize(r - shift), fine, blur), studio(r, fine, blur), studio(normalize(r + shift), fine, blur));
    // The club video makes the lights pulse. It is not mirrored as a picture, so the blacks stay black and the metal clean.
    vec3 a = vec3(.35, .15, 0.), b = vec3(-.15, .35, 0.);
    c *= .92 + .22 * (club(r + a) + club(r - a) + club(r + b) + club(r - b));
    // Where the surface turns away it first goes dark, then catches a fine rim of light
    float away = 1. - max(dot(n, -rd), 0.), soft = min(fwidth(away) * .8, .6);
    c *= 1. - .6 * (1. - fine) * band(away, .72, .13, soft);
    c += .75 * smoothstep(.80 - soft, .97 + soft, away);
    vec3 metal = pow(1. - exp(-1.5 * c * vec3(.965, .975, 1.)), vec3(.95));
    // A trace of purple club light, only where the metal is dark
    float glow = smoothstep(.02, -.30, r.y) * smoothstep(-.95, -.45, r.y) * (.6 + .35 * sin(r.x * 2.2 + uTime * .5));
    vec3 dark = 1. - metal;
    return metal + uTint * glow * .8 * dark * dark * dark;
}
`;
