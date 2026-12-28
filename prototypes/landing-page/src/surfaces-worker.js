// Works out the shapes in the background, so that the page never stutters while it loads.
import { surface } from "./melt.js";
import { SURFACES } from "./shapes.js";

onmessage = ({ data: name }) => {
    const s = surface(...SURFACES[name]);
    postMessage({ name, ...s }, [s.position.buffer, s.normal.buffer, s.index.buffer]);
};
