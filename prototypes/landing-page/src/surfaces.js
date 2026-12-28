// Ready-made surfaces for the shapes in shapes.js.
import { BufferAttribute, BufferGeometry } from "three";
import { surface } from "./melt.js";
import { SURFACES } from "./shapes.js";

const waiting = new Map();
let worker;

function start() {
    // build.mjs puts the bundled surfaces-worker.js here
    worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" })));
    worker.onmessage = ({ data }) => waiting.get(data.name)?.(data);
    // No background worker possible: do the work right here instead
    worker.onerror = () => {
        worker = null;
        for (const [name, done] of waiting) done(surface(...SURFACES[name]));
    };
}

const begun = new Map();
const compute = (name) => begun.get(name) ?? begun.set(name, new Promise((done) => {
    waiting.set(name, (data) => {
        waiting.delete(name);
        done(data);
    });
    if (worker) worker.postMessage(name);
    else waiting.get(name)(surface(...SURFACES[name]));
})).get(name);

/** Lets the background worker begin early with shapes that are needed soon. Without a worker they wait until then. */
export function prepareSurfaces(names) {
    try {
        if (worker === undefined) start();
        names.forEach(compute);
    } catch {
        worker = null;
    }
}

/** Returns { name: geometry } for the given shapes. */
export async function loadSurfaces(names) {
    try {
        if (worker === undefined) start();
    } catch {
        worker = null;
    }
    const list = await Promise.all(names.map(compute));
    return Object.fromEntries(list.map(({ position, normal, index }, i) => {
        const g = new BufferGeometry();
        g.setAttribute("position", new BufferAttribute(position, 3));
        g.setAttribute("normal", new BufferAttribute(normal, 3));
        g.setAttribute("uv", new BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
        g.setIndex(new BufferAttribute(index, 1));
        return [names[i], g];
    }));
}
