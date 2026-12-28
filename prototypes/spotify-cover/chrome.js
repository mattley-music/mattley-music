/**
 * The liquid chrome that every object on the site is made of. GLSL functions, shared by the logo, the disc player and the
 * camera, so all of them reflect the same world. Needs uniforms uTime and uTint, and a function club(r): the light of the
 * background video in direction r. Directions are as seen by the viewer: y up, z towards them.
 */
export const CHROME = `
// What the chrome sees: a dark room with one big soft light above, a floor glow, and the club itself
float room(vec3 r) {
    float y = r.y + .06 * sin(r.x * 3. + uTime * .4);
    float light = 1.7 * smoothstep(.16, .30, y) * (1. - .7 * smoothstep(.40, .95, y));
    light += .7 * smoothstep(-.20, -.60, y);
    light += 1.3 * smoothstep(.20, .04, abs(r.x + .52)) + .5 * smoothstep(.22, .0, abs(r.x - .66));
    return .11 + light + 1.9 * club(r) * club(r);
}

// The platter is one big calm mirror, so it gets the classic chrome view: bright sky, hard dark horizon, lit floor
float horizon(vec3 r) {
    float y = r.y + .05 * sin(r.x * 2.6 + uTime * .4) + .02 * sin(r.x * 7. - uTime * .6);
    float light = (.24 + 1.25 * smoothstep(.75, .06, y)) * smoothstep(.01, .065, y);
    light += (.02 + .75 * smoothstep(-.12, -.75, y)) * smoothstep(.055, .015, y);
    light += .7 * smoothstep(.16, .05, abs(r.x + .5)) * smoothstep(.10, .04, y);
    return .02 + light + .7 * club(r) * club(r);
}

// Where a coloured club light shines in from below, just under the horizon
float lamp(vec3 r, bool isWord) {
    float y = r.y + .06 * sin(r.x * 3. + uTime * .4);
    float low = isWord ? smoothstep(.02, -.30, y) * smoothstep(-1.0, -.45, y) : smoothstep(.02, -.16, y) * smoothstep(-.62, -.16, y);
    return low * (.62 + .28 * sin(r.x * 2.2 + uTime * .5));
}

vec3 shade(vec3 n, vec3 rd, bool isWord) {
    vec3 r = reflect(rd, n);
    float edge = pow(1. - max(dot(n, -rd), 0.), 4.);
    // The faintest cold and warm split on hard reflections, as in real polished metal
    vec3 c;
    if (isWord) {
        vec3 shift = vec3(.007, .007, 0.);
        c = vec3(room(normalize(r + shift)), room(r), room(normalize(r - shift)));
    } else {
        vec3 shift = vec3(.003, .003, 0.);
        c = vec3(horizon(normalize(r - shift)), horizon(r), horizon(normalize(r + shift)));
    }
    c = c * vec3(.955, .97, 1.) + edge * .12;
    float glow = lamp(r, isWord);
    vec3 metal = pow(1. - exp(-1.45 * c * (1. - .5 * glow)), vec3(.92));
    return metal + uTint * glow * (1. - metal);
}
`;
