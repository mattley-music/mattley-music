// The legal pages are plain text. Only their title is drawn over in chrome.
import { OrthographicCamera, Scene } from "three";
import { createWord } from "./lettering.js";
import { createStage } from "./stage.js";

for (const a of document.querySelectorAll(".legal-nav a")) if (document.title.startsWith(a.textContent)) a.setAttribute("aria-current", "page");

const section = document.querySelector(".title");
const title = section.querySelector("h1");
try {
    await document.fonts.load("600 84px Poppins").catch(() => {});
    const scene = new Scene();
    const camera = new OrthographicCamera(0, 1, 0, -1, -10, 10);
    const word = createWord(title.textContent.toUpperCase());
    scene.add(word.mesh);
    word.uniforms.uLit.value = 1;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let drawn = false;
    const stage = createStage(section, {
        smooth: false, label: "",
        layout({ w, h }) {
            Object.assign(camera, { right: w, bottom: -h });
            camera.updateProjectionMatrix();
            const { paddingLeft, fontSize } = getComputedStyle(title);
            word.place(parseFloat(paddingLeft), h / 2, parseFloat(fontSize));
            drawn = false;
        },
        step() {
            if (calm && drawn) return;
            stage.render(scene, camera);
            drawn = true;
        },
    });
    stage.canvas.removeAttribute("role");
    stage.canvas.removeAttribute("aria-label");
    stage.canvas.setAttribute("aria-hidden", "true");
    section.classList.add("is-chrome");
    stage.start();
} catch {
    section.classList.remove("is-chrome"); // no 3D: the title stays plain white
}
