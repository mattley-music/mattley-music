// Real <button>s that lie exactly on the keys of a 3D model, so mouse, touch and keyboard all work.
import { Vector3 } from "three";

/** `travel` is how far a key goes in when it is pressed, in cm. */
export function createKeys(stage, buttons, travel) {
    const held = buttons.map(() => 0);
    const goal = buttons.map(() => 0);
    const v = new Vector3();
    return {
        press(i) {
            goal[i] = 1;
            setTimeout(() => (goal[i] = 0), 140);
        },
        step(dt) {
            held.forEach((h, i) => (held[i] += (goal[i] - h) * (1 - Math.exp(-dt * 30))));
        },
        /** Moves the keys, and their buttons along with them. Each key brings its `userData`: rest (height) and hit (radius). */
        place(keys, camera, ready) {
            keys.forEach((key, i) => {
                const { rest, hit } = key.userData;
                key.position.y = rest - held[i] * travel;
                key.updateWorldMatrix(true, false);
                const [x, y] = stage.toScreen(v.set(0, 0.3, 0).applyMatrix4(key.matrixWorld), camera);
                const [x2, y2] = stage.toScreen(v.set(hit, 0.3, 0).applyMatrix4(key.matrixWorld), camera);
                const size = Math.max(44, Math.hypot(x2 - x, y2 - y) * 2.2);
                buttons[i].style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
                buttons[i].disabled = !ready;
            });
        },
    };
}
