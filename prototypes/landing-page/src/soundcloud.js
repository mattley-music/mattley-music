// Remote control for one SoundCloud track. Their own player does the playing, invisibly; the Disc Man is its front.
// Nothing is loaded from SoundCloud, which also brings its trackers along, before a visitor presses play for the first time.
const API = "https://w.soundcloud.com/player/api.js";
const PLAYER = "https://w.soundcloud.com/player/";
const OPTIONS = "color=%237833BA&auto_play=false&hide_related=true&show_comments=false&show_teaser=false&show_artwork=false&visual=false";

const loadScript = (src) => new Promise((resolve, reject) => {
    const s = Object.assign(document.createElement("script"), { src, onload: resolve, onerror: reject });
    document.head.append(s);
});

/**
 * `box` is where SoundCloud's player lives. It only shows (class `is-needed`) in browsers that insist on a tap inside it.
 * `allowed` says whether the visitor may load it right now, which is only so while the note about it can be read.
 * `onChange` runs when `state` changes: idle, loading, playing, paused or error.
 */
export function createTrack(url, box, onChange, allowed) {
    const track = { state: "idle", position: 0, duration: 0, wave: null, toggle, seek, skip, close };
    let widget;
    let wanted = false; // should it be playing?
    let start = null; // where to begin, 0 to 1, if somebody chose a spot before the track was there
    let stuck;
    let patience;
    need(false);

    function set(state) {
        if (state === track.state) return;
        track.state = state;
        onChange(track);
    }

    /** Shows SoundCloud's own player, or puts it out of reach of eyes, fingers and the Tab key. */
    function need(on) {
        box.classList.toggle("is-needed", on);
        box.inert = !on;
    }

    async function open() {
        set("loading");
        try {
            if (!window.SC?.Widget) await loadScript(API);
        } catch {
            return fail();
        }
        if (track.state !== "loading") return; // disconnected in the meantime
        const frame = Object.assign(document.createElement("iframe"), { title: "SoundCloud player", allow: "autoplay; encrypted-media", src: `${PLAYER}?url=${encodeURIComponent(url)}&${OPTIONS}` });
        box.replaceChildren(frame);
        patience = setTimeout(fail, 15000);
        widget = window.SC.Widget(frame);
        const on = window.SC.Widget.Events;
        widget.bind(on.ERROR, fail);
        widget.bind(on.READY, () => {
            clearTimeout(patience);
            widget.getDuration((ms) => {
                track.duration = ms;
                if (start !== null) seek(start);
            });
            if (!track.wave) widget.getCurrentSound((sound) => loadWave(sound?.waveform_url));
            wanted ? play() : set("paused");
        });
        widget.bind(on.PLAY_PROGRESS, ({ currentPosition }) => {
            clearTimeout(stuck);
            need(false);
            track.position = currentPosition;
            if (wanted || track.state === "loading") set("playing");
        });
        widget.bind(on.PLAY, () => {
            // Also when it was started from a headset or the keyboard's media keys
            if (track.state === "paused") wanted = true;
        });
        widget.bind(on.PAUSE, () => {
            wanted = false;
            set("paused");
        });
        widget.bind(on.FINISH, () => {
            wanted = false;
            track.position = 0;
            widget.seekTo(0);
            set("paused");
        });
    }

    /** Takes SoundCloud off the page again, as if play had never been pressed. */
    function close(state = "idle") {
        clearTimeout(stuck);
        clearTimeout(patience);
        wanted = false;
        widget = start = null;
        track.position = track.duration = 0;
        box.replaceChildren();
        need(false);
        set(state);
    }

    const fail = () => close("error");

    function play() {
        widget.play();
        // Some phones only allow sound after a tap inside SoundCloud's own player. Then it steps forward once.
        clearTimeout(stuck);
        stuck = setTimeout(() => wanted && need(true), 3500);
    }

    /** The loudness of the whole track in 180 steps from 0 to 1. Only decoration: without it the ring stays plain. */
    async function loadWave(source) {
        try {
            const { samples, height } = await (await fetch(source.replace(/\.png$/, ".json"))).json();
            const size = samples.length / 180;
            track.wave = Array.from({ length: 180 }, (_, i) => {
                const part = samples.slice(Math.floor(i * size), Math.floor((i + 1) * size));
                return part.reduce((a, b) => a + b, 0) / part.length / height;
            });
        } catch {}
    }

    const locked = () => !widget && track.state !== "loading" && !allowed();

    function toggle() {
        if (locked()) return;
        wanted = !wanted;
        if (!widget && track.state !== "loading") return open();
        if (track.state === "loading" && !track.duration) return;
        if (wanted) {
            play();
            if (track.state !== "playing") set("playing");
        } else {
            clearTimeout(stuck);
            need(false);
            widget.pause();
            set("paused");
        }
    }

    /** Jumps to a part of the track, 0 to 1. Starts it if it has never played. */
    function seek(part) {
        if (locked()) return;
        start = part;
        if (track.duration) {
            start = null;
            track.position = part * track.duration;
            widget.seekTo(track.position);
        } else if (!wanted) toggle();
    }

    function skip(seconds) {
        if (track.duration) seek(Math.min(0.999, Math.max(0, (track.position + seconds * 1000) / track.duration)));
        else if (!wanted) toggle();
    }

    return track;
}
