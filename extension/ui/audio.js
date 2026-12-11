// Courtroom audio engine: uses user-supplied custom audio files from assets/
// when present, otherwise synthesizes retro GBA/DS-style SFX, text blips, and BGM.

export class CourtAudio {
    constructor() {
        this.ctx = null;
        this.sfxEnabled = true;
        this.bgmEnabled = false;
        this.manifest = null;
        this.bgmMood = "trial";
        this.bgmTimer = null;
        this.bgmStep = 0;
        this.customBgmAudio = null;
        this.customBgmUrl = null;
        this.lastBlipAt = 0;
        this.bufferCache = new Map(); // url -> AudioBuffer
        this.bufferLoading = new Set();
    }

    setManifest(manifest) {
        this.manifest = manifest;
        this.preloadSfx();
    }

    ensureContext() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();
        }
        if (this.ctx.state === "suspended") {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    isUnlocked() {
        return Boolean(this.ctx && this.ctx.state === "running");
    }

    unlock() {
        const ctx = this.ensureContext();
        this.preloadSfx();
        if (this.bgmEnabled) this.startBgm(this.bgmMood);
        return Boolean(ctx);
    }

    preloadSfx() {
        const sounds = this.manifest?.sounds;
        if (!sounds) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        for (const url of new Set(Object.values(sounds))) {
            if (!url || this.bufferCache.has(url) || this.bufferLoading.has(url)) continue;
            this.bufferLoading.add(url);
            fetch(url)
                .then((r) => (r.ok ? r.arrayBuffer() : null))
                .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
                .then((decoded) => {
                    if (decoded) this.bufferCache.set(url, decoded);
                })
                .catch(() => {})
                .finally(() => this.bufferLoading.delete(url));
        }
    }

    playCustomAudio(url, volume = 0.7) {
        const ctx = this.ensureContext();
        const decoded = this.bufferCache.get(url);
        if (ctx && decoded && ctx.state === "running") {
            const src = ctx.createBufferSource();
            const gain = ctx.createGain();
            src.buffer = decoded;
            gain.gain.value = volume;
            src.connect(gain);
            gain.connect(ctx.destination);
            src.start(0);
            return true;
        }
        // Kick off decode for next time; skip spawning raw <audio> for rapid blips
        if (!this.bufferLoading.has(url)) this.preloadSfx();
        if (volume < 0.4) return false;
        try {
            const audio = new Audio(url);
            audio.volume = volume;
            audio.play().catch(() => {});
            return true;
        } catch {
            return false;
        }
    }

    playBlip(role = "defense") {
        if (!this.sfxEnabled) return;
        const nowMs = performance.now();
        if (nowMs - this.lastBlipAt < 48) return;
        this.lastBlipAt = nowMs;

        const customUrl = role === "witness"
            ? this.manifest?.sounds?.blip_female || this.manifest?.sounds?.blip_male
            : this.manifest?.sounds?.blip_male;
        if (customUrl) {
            this.playCustomAudio(customUrl, 0.32);
            return;
        }

        const ctx = this.ensureContext();
        if (!ctx || ctx.state !== "running") return;

        const freqs = { defense: 470, prosecution: 390, judge: 255, witness: 560 };
        const freq = freqs[role] || 440;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.045, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.038);
    }

    playSfx(name, role = "defense") {
        if (!this.sfxEnabled || !name) return;
        const roleKey = `${name}_${role}`;
        const customUrl = this.manifest?.sounds?.[roleKey] || this.manifest?.sounds?.[name];
        if (customUrl) {
            this.playCustomAudio(customUrl, 0.8);
            return;
        }

        const ctx = this.ensureContext();
        if (!ctx || ctx.state !== "running") return;
        const t = ctx.currentTime;

        if (name === "deskslam") {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(140, t);
            osc.frequency.exponentialRampToValueAtTime(38, t + 0.16);
            gain.gain.setValueAtTime(0.4, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.2);
            return;
        }

        if (name === "gavel") {
            [0, 0.17].forEach((offset) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "triangle";
                osc.frequency.setValueAtTime(210, t + offset);
                osc.frequency.exponentialRampToValueAtTime(70, t + offset + 0.09);
                gain.gain.setValueAtTime(0.35, t + offset);
                gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.11);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t + offset);
                osc.stop(t + offset + 0.12);
            });
            return;
        }

        if (name === "objection" || name === "holdit" || name === "takethat") {
            const chord = name === "objection" ? [293.66, 440, 587.33] : name === "holdit" ? [261.63, 392, 523.25] : [329.63, 493.88, 659.25];
            chord.forEach((f, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sawtooth";
                osc.frequency.setValueAtTime(f, t + idx * 0.02);
                gain.gain.setValueAtTime(0.12, t + idx * 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t + idx * 0.02);
                osc.stop(t + 0.36);
            });
            return;
        }

        if (name === "shock") {
            [311.13, 293.66].forEach((f) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sawtooth";
                osc.frequency.setValueAtTime(f, t);
                osc.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.28);
                gain.gain.setValueAtTime(0.16, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t);
                osc.stop(t + 0.32);
            });
            return;
        }

        if (name === "evidence") {
            [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "square";
                osc.frequency.setValueAtTime(f, t + idx * 0.045);
                gain.gain.setValueAtTime(0.07, t + idx * 0.045);
                gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.045 + 0.12);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t + idx * 0.045);
                osc.stop(t + idx * 0.045 + 0.14);
            });
        }
    }

    stopBgm() {
        if (this.bgmTimer) {
            clearInterval(this.bgmTimer);
            this.bgmTimer = null;
        }
        if (this.customBgmAudio) {
            this.customBgmAudio.pause();
            this.customBgmAudio.src = "";
            this.customBgmAudio = null;
            this.customBgmUrl = null;
        }
    }

    startBgm(mood = "trial") {
        this.bgmMood = mood || "trial";
        if (!this.bgmEnabled) {
            this.stopBgm();
            return;
        }

        const customTrack = this.manifest?.music?.[this.bgmMood] || this.manifest?.music?.trial;
        if (customTrack) {
            if (this.customBgmAudio && this.customBgmUrl === customTrack && !this.customBgmAudio.paused) {
                return;
            }
            this.stopBgm();
            const audio = new Audio(customTrack);
            audio.loop = true;
            audio.preload = "auto";
            audio.volume = 0.25;
            audio.addEventListener("ended", () => {
                if (this.bgmEnabled && this.customBgmAudio === audio) {
                    audio.currentTime = 0;
                    audio.play().catch(() => {});
                }
            });
            audio.play().catch(() => {});
            this.customBgmAudio = audio;
            this.customBgmUrl = customTrack;
            return;
        }

        this.stopBgm();

        // Original synthesized retro courtroom chiptune loop
        const patterns = {
            trial: { tempoMs: 210, notes: [220, 0, 261.63, 293.66, 329.63, 0, 293.66, 261.63, 196, 0, 246.94, 293.66, 329.63, 293.66, 246.94, 0] },
            pursuit: { tempoMs: 135, notes: [329.63, 392, 440, 392, 523.25, 493.88, 440, 392, 293.66, 349.23, 392, 349.23, 493.88, 440, 392, 329.63] },
            victory: { tempoMs: 190, notes: [261.63, 329.63, 392, 523.25, 392, 523.25, 659.25, 0, 293.66, 392, 493.88, 587.33, 523.25, 0, 523.25, 0] },
        };
        const pat = patterns[this.bgmMood] || patterns.trial;
        this.bgmStep = 0;

        this.bgmTimer = setInterval(() => {
            if (!this.bgmEnabled) return;
            const ctx = this.ensureContext();
            if (!ctx || ctx.state !== "running") return;
            const note = pat.notes[this.bgmStep % pat.notes.length];
            this.bgmStep++;
            if (!note) return;

            const t = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = this.bgmMood === "pursuit" ? "square" : "triangle";
            osc.frequency.setValueAtTime(note, t);
            gain.gain.setValueAtTime(0.032, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + pat.tempoMs / 1000 * 0.85);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + pat.tempoMs / 1000 * 0.9);
        }, pat.tempoMs);
    }

    setBgmEnabled(enabled) {
        this.bgmEnabled = enabled;
        if (enabled) this.startBgm(this.bgmMood);
        else this.stopBgm();
    }
}
