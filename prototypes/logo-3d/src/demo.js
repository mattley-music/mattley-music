import { createLogo3D } from "./logo3d.js";

const video = document.querySelector("video");
// Indigo Bloom from the brand palette
window.logo = await createLogo3D(document.querySelector("canvas"), { video, tint: "#7833BA" });

// Visitors who prefer less motion keep the still poster image
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) video.play().catch(() => {});
