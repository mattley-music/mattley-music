// The lo-fi background clips. Each <video> plays unseen, and its few pixels are copied to a canvas of the same size.
// Two videos shown directly make Chrome slow the whole page down to about 15 pictures per second while one scrolls.

/**
 * iPhones do not let a page read a video that is embedded in it as a data address, so the chrome could not reflect it.
 * As a file in memory it counts as the page's own. Videos that are normal files stay as they are.
 */
export const ownClips = (clips) => Promise.all(clips.map(async (clip) => {
    const source = [...clip.querySelectorAll("source")].find((s) => clip.canPlayType(s.type));
    if (!source?.src.startsWith("data:")) return;
    const file = URL.createObjectURL(await (await fetch(source.src)).blob());
    clip.replaceChildren();
    clip.src = file;
}));

/** Plays only the clip that is most in view and tells `onChange` which one it is. */
export function playClips(clips, onChange) {
    const shown = new Map(clips.map((clip) => [clip, 0]));

    for (const clip of clips) {
        const canvas = Object.assign(document.createElement("canvas"), { className: "lofi", width: 256, height: 144, hidden: true });
        canvas.setAttribute("aria-hidden", "true");
        const g = canvas.getContext("2d", { alpha: false });
        clip.after(canvas);
        const next = clip.requestVideoFrameCallback ? (f) => clip.requestVideoFrameCallback(f) : (f) => requestAnimationFrame(f);
        const copy = () => {
            if (clip.readyState >= 2) {
                g.drawImage(clip, 0, 0, 256, 144);
                // Until here the still poster image was shown
                canvas.hidden = false;
                clip.style.visibility = "hidden";
            }
            if (!clip.paused) next(copy);
        };
        clip.addEventListener("play", () => next(copy));
    }

    const watch = new IntersectionObserver((all) => {
        for (const e of all) shown.set(e.target, e.intersectionRect.height);
        const most = clips.reduce((a, b) => (shown.get(b) > shown.get(a) ? b : a));
        for (const clip of clips) if (clip !== most || !shown.get(clip)) clip.pause();
        if (!shown.get(most) || !most.paused) return;
        most.play().catch(() => {});
        onChange(most);
    }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    // Loaded a little before they are seen
    const near = new IntersectionObserver((all) => all.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        near.unobserve(target);
        if (target.preload === "none") target.preload = "auto";
    }), { rootMargin: "60%" });
    for (const clip of clips) {
        watch.observe(clip);
        near.observe(clip);
    }
}
