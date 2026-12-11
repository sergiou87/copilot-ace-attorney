import { renderBuiltInSprite } from "/sprites.js";
import { CourtAudio } from "/audio.js";

const audio = new CourtAudio();

const state = {
    beats: [],
    currentIndex: -1,
    penalty: 5,
    maxPenalty: 5,
    playing: true,
    speed: 1,
    swapSides: false,
    assetManifest: null,
    typingRaf: null,
    advanceTimer: null,
    calloutTimer: null,
    isTyping: false,
    mouthOpen: false,
    currentFullText: "",
};

const preloadedImages = new Map();

// Native 256x192 canvas scroller for bg_action.png (60fps, zero GPU tile flicker)
const actionScroller = {
    canvas: null,
    ctx: null,
    img: null,
    src: null,
    rafId: null,
    active: false,
    reverse: false,
    offset: 0,
    lastTs: 0,
};

function setupActionScroller(url) {
    if (!url) {
        stopActionScroller();
        actionScroller.src = null;
        actionScroller.img = null;
        actionScroller.canvas = null;
        actionScroller.ctx = null;
        els.speedlines.innerHTML = "";
        return;
    }
    if (actionScroller.src === url && actionScroller.canvas) return;
    actionScroller.src = url;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 192;
    canvas.className = "speedlines-canvas";
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.imageSmoothingEnabled = false;
    actionScroller.canvas = canvas;
    actionScroller.ctx = ctx;
    els.speedlines.replaceChildren(canvas);

    const img = preloadedImages.get(url) || new Image();
    img.src = url;
    actionScroller.img = img;
}

function drawActionFrame(ts) {
    if (!actionScroller.active) {
        actionScroller.rafId = null;
        return;
    }
    const { ctx, img } = actionScroller;
    if (ctx && img && img.complete && img.naturalWidth > 0) {
        const dt = actionScroller.lastTs ? Math.min(50, ts - actionScroller.lastTs) : 16.67;
        actionScroller.lastTs = ts;
        const w = img.naturalWidth; // 768
        const speedPxPerMs = 1.6; // ~960px/s in native 256px DS space
        actionScroller.offset = (actionScroller.offset + dt * speedPxPerMs) % w;
        const x = Math.floor(actionScroller.offset);

        ctx.save();
        if (actionScroller.reverse) {
            ctx.translate(256, 0);
            ctx.scale(-1, 1);
        }
        // Draw seamless wrap across 256px viewport
        ctx.drawImage(img, -x, 0, w, 192);
        if (w - x < 256) {
            ctx.drawImage(img, w - x, 0, w, 192);
        }
        ctx.restore();
    }
    actionScroller.rafId = requestAnimationFrame(drawActionFrame);
}

function setActionScrollerActive(active, reverse) {
    actionScroller.reverse = Boolean(reverse);
    if (active && actionScroller.canvas) {
        if (!actionScroller.active) {
            actionScroller.active = true;
            actionScroller.lastTs = 0;
            actionScroller.rafId = requestAnimationFrame(drawActionFrame);
        }
    } else {
        stopActionScroller();
    }
}

function stopActionScroller() {
    actionScroller.active = false;
    if (actionScroller.rafId) {
        cancelAnimationFrame(actionScroller.rafId);
        actionScroller.rafId = null;
    }
}

function preloadAssetImages(manifest) {
    if (!manifest) return;
    const urls = new Set();
    for (const u of Object.values(manifest.backgrounds || {})) if (u) urls.add(u);
    for (const u of Object.values(manifest.ui || {})) if (typeof u === "string") urls.add(u);
    for (const u of Object.values(manifest.callouts || {})) if (u) urls.add(u);
    for (const poses of Object.values(manifest.characters || {})) {
        for (const entry of Object.values(poses || {})) {
            if (typeof entry === "string") urls.add(entry);
            else if (entry) {
                if (entry.idle) urls.add(entry.idle);
                if (entry.talking) urls.add(entry.talking);
            }
        }
    }
    for (const url of urls) {
        if (preloadedImages.has(url)) continue;
        const img = new Image();
        img.decoding = "async";
        img.src = url;
        preloadedImages.set(url, img);
    }
}

const els = {
    liveDot: document.getElementById("liveDot"),
    beatCounter: document.getElementById("beatCounter"),
    penaltyBar: document.getElementById("penaltyBar"),
    btnAssets: document.getElementById("btnAssets"),
    btnTranscript: document.getElementById("btnTranscript"),
    stage: document.getElementById("stage"),
    bgLayer: document.getElementById("bgLayer"),
    speedlines: document.getElementById("speedlines"),
    evidenceCard: document.getElementById("evidenceCard"),
    evidenceIcon: document.getElementById("evidenceIcon"),
    evidenceTitle: document.getElementById("evidenceTitle"),
    evidenceDetail: document.getElementById("evidenceDetail"),
    characterSlot: document.getElementById("characterSlot"),
    deskProp: document.getElementById("deskProp"),
    calloutOverlay: document.getElementById("calloutOverlay"),
    calloutBurst: document.getElementById("calloutBurst"),
    flashOverlay: document.getElementById("flashOverlay"),
    audioHint: document.getElementById("audioHint"),
    textboxBg: document.getElementById("textboxBg"),
    nameplate: document.getElementById("nameplate"),
    dialogueBox: document.getElementById("dialogueBox"),
    dialogueText: document.getElementById("dialogueText"),
    continueArrow: document.getElementById("continueArrow"),
    transcriptDrawer: document.getElementById("transcriptDrawer"),
    transcriptList: document.getElementById("transcriptList"),
    btnCloseDrawer: document.getElementById("btnCloseDrawer"),
    btnPrev: document.getElementById("btnPrev"),
    btnPlayPause: document.getElementById("btnPlayPause"),
    btnNext: document.getElementById("btnNext"),
    btnLive: document.getElementById("btnLive"),
    btnReplay: document.getElementById("btnReplay"),
    btnSpeed: document.getElementById("btnSpeed"),
    btnSwap: document.getElementById("btnSwap"),
    btnSfx: document.getElementById("btnSfx"),
    btnBgm: document.getElementById("btnBgm"),
    btnObjection: document.getElementById("btnObjection"),
    btnDemo: document.getElementById("btnDemo"),
    assetsModal: document.getElementById("assetsModal"),
    assetsSummary: document.getElementById("assetsSummary"),
    assetsPathBox: document.getElementById("assetsPathBox"),
    btnCloseModal: document.getElementById("btnCloseModal"),
    btnDoneModal: document.getElementById("btnDoneModal"),
    btnRescanAssets: document.getElementById("btnRescanAssets"),
};

function effectiveRole(role) {
    if (!state.swapSides) return role;
    if (role === "defense") return "prosecution";
    if (role === "prosecution") return "defense";
    return role;
}

function renderPenalty() {
    els.penaltyBar.innerHTML = "";
    for (let i = 0; i < state.maxPenalty; i++) {
        const pip = document.createElement("span");
        pip.className = "penalty-pip" + (i >= state.penalty ? " lost" : "");
        els.penaltyBar.appendChild(pip);
    }
}

function renderAssetBadge() {
    const m = state.assetManifest;
    if (!m) return;
    if (m.fontUrl || m.nameFontUrl) {
        let styleEl = document.getElementById("custom-court-font");
        if (!styleEl) {
            styleEl = document.createElement("style");
            styleEl.id = "custom-court-font";
            document.head.appendChild(styleEl);
        }
        let css = "";
        if (m.fontUrl) {
            css += `@font-face { font-family: "Igiari"; src: url("${m.fontUrl}"); font-display: swap; }
                .dialogue-text, .nameplate { font-family: "Igiari", var(--font-sans, sans-serif); }`;
        }
        if (m.nameFontUrl) {
            css += `@font-face { font-family: "AceName"; src: url("${m.nameFontUrl}"); font-display: swap; }`;
        }
        styleEl.textContent = css;
    }
    if (m.customPackActive) {
        els.btnAssets.textContent = `Custom Pack (${m.count})`;
        els.btnAssets.classList.add("custom");
        els.assetsSummary.textContent = `Loaded ${m.count} custom asset(s). Missing slots fall back to the built-in retro pack.`;
    } else {
        els.btnAssets.textContent = "Retro Pack";
        els.btnAssets.classList.remove("custom");
        els.assetsSummary.textContent = "Using built-in retro pixel-art sprites and Web Audio chiptune SFX.";
    }
    els.stage.classList.toggle("ds-frame", Boolean(m.customPackActive));

    // Action speedlines background (bg_action.png) via native 256x192 canvas
    const actionBg = m.backgrounds?.action;
    if (actionBg) {
        els.speedlines.classList.add("custom-action");
        els.speedlines.style.backgroundImage = "";
        setupActionScroller(actionBg);
    } else {
        els.speedlines.classList.remove("custom-action");
        els.speedlines.style.backgroundImage = "";
        setupActionScroller(null);
    }

    // Prefer v4 9-slice textbox (mainbox + nametag_left/center/right) over static textbox4.png
    const ui = m.ui || {};
    const hasV4Textbox = Boolean(ui.mainbox && ui.nametagLeft && ui.nametagCenter && ui.nametagRight);
    els.stage.classList.toggle("has-v4-textbox", hasV4Textbox);
    if (hasV4Textbox) {
        els.stage.style.setProperty("--mainbox-bg", `url("${ui.mainbox}")`);
        els.stage.style.setProperty("--nametag-left", `url("${ui.nametagLeft}")`);
        els.stage.style.setProperty("--nametag-center", `url("${ui.nametagCenter}")`);
        els.stage.style.setProperty("--nametag-right", `url("${ui.nametagRight}")`);
        els.stage.classList.remove("has-custom-textbox");
        els.textboxBg.classList.add("hidden");
    } else {
        const textboxUrl = ui.textbox;
        els.stage.classList.toggle("has-custom-textbox", Boolean(textboxUrl));
        if (textboxUrl) {
            els.textboxBg.src = textboxUrl;
            els.textboxBg.classList.remove("hidden");
        } else {
            els.textboxBg.classList.add("hidden");
        }
    }

    if (ui.arrow) {
        els.continueArrow.innerHTML = `<img src="${ui.arrow}" alt="next" />`;
    } else {
        els.continueArrow.textContent = "▼";
    }
    els.assetsPathBox.textContent = m.assetsDir || "~/.copilot/extensions/ace-attorney/assets";
}

function renderTranscript() {
    els.transcriptList.innerHTML = "";
    state.beats.forEach((beat, idx) => {
        const item = document.createElement("div");
        const role = effectiveRole(beat.role);
        item.className = `transcript-item ${role}` + (idx === state.currentIndex ? " active" : "");
        const tag = beat.callout ? ` [${beat.callout.replace("_", " ")}!]` : "";
        item.innerHTML = `<div class="transcript-speaker">#${idx + 1} ${escapeHtml(beat.speaker)}${escapeHtml(tag)}</div>
                          <div class="transcript-snippet">${escapeHtml(beat.text)}</div>`;
        item.addEventListener("click", () => {
            showBeat(idx, { userTriggered: true });
        });
        els.transcriptList.appendChild(item);
    });
    const active = els.transcriptList.querySelector(".active");
    if (active) active.scrollIntoView({ block: "nearest" });
}

function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function renderCharacter(role, pose, talking) {
    const customChar = state.assetManifest?.characters?.[role];
    const poseEntry = customChar ? (customChar[pose] || customChar.normal || Object.values(customChar)[0]) : null;
    const customUrl = poseEntry
        ? (typeof poseEntry === "string" ? poseEntry : (talking ? poseEntry.talking : poseEntry.idle))
        : null;

    els.characterSlot.className = `character-slot pose-${pose || "normal"}` + (customUrl ? " custom-pack" : "");
    if (customUrl) {
        let img = els.characterSlot.firstElementChild;
        if (!img || img.tagName !== "IMG" || !img.classList.contains("custom-sprite")) {
            img = document.createElement("img");
            img.className = "custom-sprite";
            img.decoding = "async";
            els.characterSlot.replaceChildren(img);
        }
        if (img.getAttribute("src") !== customUrl) {
            img.setAttribute("src", customUrl);
        }
        img.alt = role;
    } else {
        els.characterSlot.innerHTML = renderBuiltInSprite(role, pose, talking);
    }
}

function clearTimers() {
    if (state.typingRaf) cancelAnimationFrame(state.typingRaf);
    if (state.advanceTimer) clearTimeout(state.advanceTimer);
    if (state.calloutTimer) clearTimeout(state.calloutTimer);
    state.typingRaf = null;
    state.advanceTimer = null;
    state.calloutTimer = null;
}

function triggerFlash(color) {
    if (!color) return;
    els.flashOverlay.className = "flash-overlay";
    requestAnimationFrame(() => {
        els.flashOverlay.classList.add(`flash-${color}`);
    });
}

function triggerShake() {
    els.stage.classList.remove("shake");
    requestAnimationFrame(() => {
        els.stage.classList.add("shake");
    });
}

function triggerCallout(callout) {
    if (state.calloutTimer) clearTimeout(state.calloutTimer);
    if (!callout) {
        els.calloutOverlay.classList.add("hidden");
        els.calloutBurst.innerHTML = "";
        return;
    }
    const customGif = state.assetManifest?.callouts?.[callout];
    const hideAfter = (ms) => {
        if (state.calloutTimer) clearTimeout(state.calloutTimer);
        state.calloutTimer = setTimeout(() => {
            els.calloutOverlay.classList.add("hidden");
            els.calloutBurst.innerHTML = "";
            state.calloutTimer = null;
        }, ms);
    };
    if (customGif) {
        els.calloutOverlay.classList.add("custom-gif");
        els.calloutBurst.className = "callout-gif-wrap";
        // Cut cleanly during the final hold frame before the GIF loops back to frame 0
        const durationMs = callout === "TAKE_THAT" ? 760 : 660;
        const img = document.createElement("img");
        img.className = "callout-gif";
        img.alt = callout;
        img.onload = () => hideAfter(durationMs);
        img.onerror = () => hideAfter(durationMs);
        img.src = `${customGif}?t=${Date.now()}`;
        els.calloutBurst.replaceChildren(img);
        els.calloutOverlay.classList.remove("hidden");
        // Safety fallback in case onload never fires
        hideAfter(durationMs + 400);
    } else {
        els.calloutOverlay.classList.remove("custom-gif");
        const labels = {
            OBJECTION: "OBJECTION!",
            HOLD_IT: "HOLD IT!",
            TAKE_THAT: "TAKE THAT!",
            GUILTY: "GUILTY!",
            NOT_GUILTY: "NOT GUILTY!",
        };
        els.calloutBurst.textContent = labels[callout] || callout;
        els.calloutBurst.className = `callout-burst ${callout}`;
        els.calloutOverlay.classList.remove("hidden");
        hideAfter(750);
    }
}

function finishTypingNow() {
    if (!state.isTyping) return;
    clearTimers();
    state.isTyping = false;
    state.mouthOpen = false;
    els.dialogueText.textContent = state.currentFullText;
    els.continueArrow.classList.remove("hidden");
    const beat = state.beats[state.currentIndex];
    if (beat) renderCharacter(effectiveRole(beat.role), beat.pose, false);
    scheduleAutoAdvance();
}

function scheduleAutoAdvance() {
    if (!state.playing) return;
    if (state.currentIndex >= state.beats.length - 1) return;
    const delayMs = Math.max(900, Math.round(1700 / state.speed));
    state.advanceTimer = setTimeout(() => {
        if (state.playing && state.currentIndex < state.beats.length - 1) {
            showBeat(state.currentIndex + 1);
        }
    }, delayMs);
}

function showBeat(index) {
    if (index < 0 || index >= state.beats.length) return;
    clearTimers();
    state.currentIndex = index;
    const beat = state.beats[index];
    const role = effectiveRole(beat.role);

    els.beatCounter.textContent = `${index + 1} / ${state.beats.length}`;
    els.stage.dataset.role = role;

    // Optional custom background (panoramic bg_main.png for defense/witness/prosecution, or per-role PNG)
    const bgs = state.assetManifest?.backgrounds || {};
    const usePanoramic = Boolean(bgs.panoramic && role !== "judge");
    const customBg = usePanoramic ? bgs.panoramic : bgs[role];
    els.bgLayer.style.backgroundImage = customBg ? `url("${customBg}")` : "";
    els.stage.classList.toggle("has-custom-bg", Boolean(customBg));
    els.stage.classList.toggle("has-panoramic-bg", usePanoramic);

    const ui = state.assetManifest?.ui || {};
    let propUrl = null;
    let propExtra = "";
    if ((role === "defense" || role === "prosecution") && ui.defenseBench) {
        propUrl = ui.defenseBench;
        if (ui.benchFullFrame) propExtra = " full-frame";
    } else if (role === "witness" && ui.witnessStand) {
        propUrl = ui.witnessStand;
        if (ui.witnessStandCentered) propExtra = " centered";
    }
    if (propUrl && customBg) {
        els.deskProp.src = propUrl;
        els.deskProp.className = `desk-prop role-${role}${propExtra}`;
    } else {
        els.deskProp.className = "desk-prop hidden";
    }

    // Speedlines on dramatic poses/callouts (hide .bg-layer while active so it can never bleed through)
    const dramatic = Boolean(beat.callout || beat.pose === "pointing" || beat.pose === "deskslam");
    const useCustomAction = dramatic && Boolean(state.assetManifest?.backgrounds?.action);
    els.speedlines.classList.toggle("active", dramatic);
    els.stage.classList.toggle("has-action-bg", useCustomAction);
    setActionScrollerActive(useCustomAction, role === "prosecution");

    // Evidence card
    if (beat.evidence) {
        els.evidenceIcon.textContent = beat.evidence.icon || "📜";
        els.evidenceTitle.textContent = beat.evidence.title || "EXHIBIT";
        els.evidenceDetail.textContent = beat.evidence.detail || "";
        els.evidenceCard.classList.remove("hidden");
    } else {
        els.evidenceCard.classList.add("hidden");
    }

    // Nameplate + text styling (zero-reflow font-size fit by length)
    els.nameplate.textContent = beat.speaker || "Court";
    els.dialogueText.className = "dialogue-text" + (beat.style === "thought" ? " thought" : beat.style === "testimony" ? " testimony" : "");
    const fullText = beat.text || "...";
    if (els.stage.classList.contains("has-v4-textbox") || els.stage.classList.contains("has-custom-textbox")) {
        els.dialogueText.style.fontSize = fullText.length > 120 ? "3.5cqw" : fullText.length > 96 ? "3.9cqw" : "";
    } else {
        els.dialogueText.style.fontSize = "";
    }
    els.dialogueText.textContent = "";
    els.continueArrow.classList.add("hidden");

    // Effects & SFX (every OBJECTION / HOLD_IT / TAKE_THAT callout always plays its voice clip)
    if (beat.shake) triggerShake();
    if (beat.flash) triggerFlash(beat.flash);
    if (beat.callout) triggerCallout(beat.callout);
    const calloutSfxMap = { OBJECTION: "objection", HOLD_IT: "holdit", TAKE_THAT: "takethat", GUILTY: "guilty" };
    const calloutSfx = beat.callout ? calloutSfxMap[beat.callout] : null;
    if (calloutSfx) audio.playSfx(calloutSfx, role);
    if (beat.sfx && beat.sfx !== calloutSfx) audio.playSfx(beat.sfx, role);
    if (beat.bgmMood && audio.bgmEnabled && beat.bgmMood !== audio.bgmMood) {
        audio.startBgm(beat.bgmMood);
    }

    // 60fps requestAnimationFrame typewriter + mouth loop
    state.currentFullText = fullText;
    state.isTyping = true;
    state.mouthOpen = true;
    const isThought = beat.style === "thought";
    const hasCustomChar = Boolean(state.assetManifest?.characters?.[role]);
    renderCharacter(role, beat.pose, !isThought);

    let pos = 0;
    const baseDelay = Math.max(12, 28 / state.speed);
    const startDelay = beat.callout ? 280 : 16;
    let nextCharAt = performance.now() + startDelay;
    let lastMouthAt = performance.now();

    const tick = (now) => {
        if (!state.isTyping) return;
        let advanced = false;
        while (now >= nextCharAt && pos < state.currentFullText.length) {
            const ch = state.currentFullText[pos++];
            advanced = true;
            if (ch !== " " && !isThought) {
                audio.playBlip(role);
            }
            const pause = ch === "." || ch === "!" || ch === "?" ? baseDelay * 4 : ch === "," ? baseDelay * 2 : baseDelay;
            nextCharAt += pause;
        }
        if (advanced) {
            els.dialogueText.textContent = state.currentFullText.slice(0, pos);
        }
        if (!isThought && !hasCustomChar && now - lastMouthAt >= 120) {
            lastMouthAt = now;
            state.mouthOpen = !state.mouthOpen;
            renderCharacter(role, beat.pose, state.mouthOpen);
        }
        if (pos >= state.currentFullText.length) {
            finishTypingNow();
            return;
        }
        state.typingRaf = requestAnimationFrame(tick);
    };
    state.typingRaf = requestAnimationFrame(tick);

    if (!els.transcriptDrawer.classList.contains("hidden")) {
        renderTranscript();
    }
}

function updatePlayButton() {
    els.btnPlayPause.textContent = state.playing ? "⏸" : "▶";
}

function unlockAudioOnGesture() {
    if (!audio.isUnlocked()) {
        audio.unlock();
        els.audioHint.classList.add("hidden");
    }
}

// Controls wiring
document.addEventListener("pointerdown", unlockAudioOnGesture, { once: false });

els.dialogueBox.addEventListener("click", () => {
    unlockAudioOnGesture();
    if (state.isTyping) {
        finishTypingNow();
    } else if (state.currentIndex < state.beats.length - 1) {
        showBeat(state.currentIndex + 1);
    }
});

els.btnPlayPause.addEventListener("click", () => {
    state.playing = !state.playing;
    updatePlayButton();
    if (state.playing && !state.isTyping) scheduleAutoAdvance();
    else if (!state.playing && state.advanceTimer) clearTimeout(state.advanceTimer);
});

els.btnPrev.addEventListener("click", () => {
    if (state.currentIndex > 0) showBeat(state.currentIndex - 1);
});

els.btnNext.addEventListener("click", () => {
    if (state.isTyping) finishTypingNow();
    else if (state.currentIndex < state.beats.length - 1) showBeat(state.currentIndex + 1);
});

els.btnLive.addEventListener("click", () => {
    state.playing = true;
    updatePlayButton();
    if (state.beats.length > 0) showBeat(state.beats.length - 1);
});

els.btnReplay.addEventListener("click", () => {
    state.playing = true;
    updatePlayButton();
    if (state.beats.length > 0) showBeat(0);
});

els.btnSpeed.addEventListener("click", () => {
    const speeds = [1, 1.5, 2];
    state.speed = speeds[(speeds.indexOf(state.speed) + 1) % speeds.length];
    els.btnSpeed.textContent = `${state.speed}x`;
});

els.btnSwap.addEventListener("click", () => {
    state.swapSides = !state.swapSides;
    els.btnSwap.classList.toggle("active", state.swapSides);
    if (state.currentIndex >= 0) showBeat(state.currentIndex);
});

els.btnSfx.addEventListener("click", () => {
    audio.sfxEnabled = !audio.sfxEnabled;
    els.btnSfx.textContent = audio.sfxEnabled ? "SFX: ON" : "SFX: OFF";
});

els.btnBgm.addEventListener("click", () => {
    unlockAudioOnGesture();
    audio.setBgmEnabled(!audio.bgmEnabled);
    els.btnBgm.textContent = audio.bgmEnabled ? "BGM: ON" : "BGM: OFF";
    els.btnBgm.classList.toggle("active", audio.bgmEnabled);
});

els.btnObjection.addEventListener("click", () => {
    unlockAudioOnGesture();
    fetch("/api/callout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callout: "OBJECTION", text: "OBJECTION!! Wait just a minute!" }),
    }).catch(() => {});
});

els.btnDemo.addEventListener("click", () => {
    unlockAudioOnGesture();
    fetch("/api/demo", { method: "POST" }).catch(() => {});
});

els.btnTranscript.addEventListener("click", () => {
    els.transcriptDrawer.classList.toggle("hidden");
    if (!els.transcriptDrawer.classList.contains("hidden")) renderTranscript();
});
els.btnCloseDrawer.addEventListener("click", () => els.transcriptDrawer.classList.add("hidden"));

els.btnAssets.addEventListener("click", () => els.assetsModal.classList.remove("hidden"));
els.btnCloseModal.addEventListener("click", () => els.assetsModal.classList.add("hidden"));
els.btnDoneModal.addEventListener("click", () => els.assetsModal.classList.add("hidden"));
els.btnRescanAssets.addEventListener("click", async () => {
    try {
        const res = await fetch("/api/rescan-assets", { method: "POST" });
        const manifest = await res.json();
        state.assetManifest = manifest;
        audio.setManifest(manifest);
        renderAssetBadge();
        if (state.currentIndex >= 0) showBeat(state.currentIndex);
    } catch {}
});

document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    if (e.code === "Space") {
        e.preventDefault();
        els.btnPlayPause.click();
    } else if (e.key === "ArrowRight") {
        els.btnNext.click();
    } else if (e.key === "ArrowLeft") {
        els.btnPrev.click();
    } else if (e.key.toLowerCase() === "o") {
        els.btnObjection.click();
    } else if (e.key.toLowerCase() === "m") {
        els.btnSfx.click();
    }
});

// Show audio unlock hint if browser starts suspended
setTimeout(() => {
    if (!audio.isUnlocked()) els.audioHint.classList.remove("hidden");
}, 400);
els.audioHint.addEventListener("click", unlockAudioOnGesture);

// Live SSE connection to the extension server
function connectEvents() {
    const es = new EventSource("/events");

    es.onopen = () => {
        els.liveDot.classList.remove("offline");
    };

    es.onerror = () => {
        els.liveDot.classList.add("offline");
    };

    es.addEventListener("init", (e) => {
        const snap = JSON.parse(e.data);
        state.beats = snap.beats || [];
        state.penalty = snap.penalty ?? 5;
        state.maxPenalty = snap.maxPenalty ?? 5;
        state.assetManifest = snap.assetManifest || null;
        audio.setManifest(state.assetManifest);
        preloadAssetImages(state.assetManifest);
        renderPenalty();
        renderAssetBadge();
        if (state.beats.length > 0) {
            showBeat(0);
        }
    });

    es.addEventListener("beats", (e) => {
        const payload = JSON.parse(e.data);
        const incoming = payload.beats || [];
        if (!incoming.length) return;
        const wasAtEnd = state.currentIndex === state.beats.length - 1 || state.currentIndex === -1;
        const firstNewIdx = state.beats.length;
        state.beats.push(...incoming);
        if (typeof payload.penalty === "number") {
            state.penalty = payload.penalty;
            renderPenalty();
        }
        els.beatCounter.textContent = `${Math.max(1, state.currentIndex + 1)} / ${state.beats.length}`;
        if (wasAtEnd && state.playing && !state.isTyping) {
            showBeat(firstNewIdx);
        } else if (wasAtEnd && state.playing && state.isTyping) {
            // Will auto-advance into firstNewIdx as soon as current beat finishes typing
        }
        if (!els.transcriptDrawer.classList.contains("hidden")) renderTranscript();
    });

    es.addEventListener("reset", (e) => {
        const snap = JSON.parse(e.data);
        clearTimers();
        state.beats = snap.beats || [];
        state.penalty = snap.penalty ?? 5;
        state.currentIndex = -1;
        renderPenalty();
        if (state.beats.length > 0) {
            showBeat(0);
        } else {
            els.dialogueText.textContent = "Courtroom cleared. Waiting for next objection...";
            els.beatCounter.textContent = "0 / 0";
        }
        if (!els.transcriptDrawer.classList.contains("hidden")) renderTranscript();
    });

    es.addEventListener("assets", (e) => {
        state.assetManifest = JSON.parse(e.data);
        audio.setManifest(state.assetManifest);
        preloadAssetImages(state.assetManifest);
        renderAssetBadge();
        if (state.currentIndex >= 0) showBeat(state.currentIndex);
    });
}

connectEvents();
