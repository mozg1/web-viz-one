/**
 * Modern Web Audio API handler (ES Module) — Mobile & Desktop Ready
 * Uses a streaming HTML5 <audio> element routed through MediaElementAudioSourceNode
 * into a 3-band BiquadFilter EQ -> AnalyserNode -> GainNode -> Limiter -> Destination.
 *
 * Why HTML5 <audio> + MediaElementAudioSourceNode instead of decodeAudioData():
 *  - Streams immediately via HTTP Range requests (no 18 MB wait / ~170 MB PCM RAM spike on iOS/Android)
 *  - Plays cleanly inside mobile Safari & Android Chrome tap gestures
 *  - Still feeds the exact same 3-band live EQ and real-time FFT AnalyserNode
 */

class AudioHandler {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.volumeGainNode = null;
        this.gainNode = null; // post-analyser speaker mute stage
        this.limiter = null;
        this.eqNodes = null;

        this.audioEl = null;
        this.mediaSource = null;
        this._objectUrl = null;
        this._unlocked = false;

        this.micStream = null;
        this.micSource = null;

        // 3-band live EQ state (in dB, applied BEFORE analyser so visuals + audio both react)
        this.eq = { low: 0, mid: 0, high: 0 };
        this.eqKilled = { low: false, mid: false, high: false };

        this.fftSize = 4096;
        this.smoothingTimeConstant = 0.74;
        this.sampleRate = 44100;

        this.freqByteData = null;
        this.timeFloatData = null;
        this.sectionArray = [];

        this.readyToPlay = false;
        this.isPlaying = false;
        this.isPaused = false;
        this.micAllowed = false;
        this.isSampleTrack = false;
        this.isMuted = false;
        this.volume = 1.0;

        this.onEnded = null;
    }

    /**
     * Synchronously creates AudioContext & plays a 1-sample silent buffer inside a user tap/click.
     * Required on iOS Safari to unlock Web Audio reliably and honor playback audio session.
     */
    unlockForMobile() {
        // Tell iOS 17+ Safari to play Web Audio even if the physical ringer switch is muted
        try {
            if ("audioSession" in navigator && navigator.audioSession) {
                navigator.audioSession.type = "playback";
            }
        } catch (_) {}

        const ctx = this.getOrCreateContext();

        if (ctx.state === "suspended" || ctx.state === "interrupted") {
            ctx.resume().catch(() => {});
        }

        if (!this._unlocked) {
            try {
                const silentBuf = ctx.createBuffer(1, 1, 22050);
                const silentSrc = ctx.createBufferSource();
                silentSrc.buffer = silentBuf;
                silentSrc.connect(ctx.destination);
                silentSrc.start(0);
                this._unlocked = true;
            } catch (_) {}
        }

        return ctx;
    }

    getOrCreateContext() {
        if (!this.audioContext) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) {
                throw new Error("The Web Audio API is not supported in this browser.");
            }
            this.audioContext = new AudioCtx();
            this.sampleRate = this.audioContext.sampleRate || 44100;
        }
        return this.audioContext;
    }

    async tryResumeContext(timeoutMs = 250) {
        const ctx = this.getOrCreateContext();
        if (ctx.state === "running") return true;

        try {
            await Promise.race([
                ctx.resume(),
                new Promise((resolve) => setTimeout(resolve, timeoutMs))
            ]);
        } catch (_) {}

        return ctx.state === "running";
    }

    async ensureContext() {
        const ctx = this.unlockForMobile();
        await this.tryResumeContext();
        return ctx;
    }

    /**
     * Set up a clean single-path audio graph with 3-band EQ AND volumeGain BEFORE analyser
     * so both live EQ and the volume bar directly drive the 3D FFT visualization:
     *   track: audioEl -> eqLow -> eqMid -> eqHigh -> volumeGainNode -> analyser -> gainNode(mute) -> limiter -> destination
     *   mic:   micSource -> eqLow -> eqMid -> eqHigh -> volumeGainNode -> analyser (no speaker routing = zero feedback)
     */
    _initNodes() {
        if (!this.analyser) {
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = this.fftSize;
            this.analyser.smoothingTimeConstant = this.smoothingTimeConstant;
            this.analyser.minDecibels = -85;
            this.analyser.maxDecibels = -15;
        }

        if (!this.volumeGainNode) {
            this.volumeGainNode = this.audioContext.createGain();
            this.volumeGainNode.gain.value = this._volumeToAudioGain(this.volume);
            this.volumeGainNode.connect(this.analyser);
        }

        if (!this.eqNodes) {
            const low = this.audioContext.createBiquadFilter();
            low.type = "lowshelf";
            low.frequency.value = 200;

            const mid = this.audioContext.createBiquadFilter();
            mid.type = "peaking";
            mid.frequency.value = 1000;
            mid.Q.value = 1.0;

            const high = this.audioContext.createBiquadFilter();
            high.type = "highshelf";
            high.frequency.value = 4500;

            low.connect(mid);
            mid.connect(high);
            high.connect(this.volumeGainNode);

            this.eqNodes = { low, mid, high };
            this._applyAllEqBands();
        }

        if (!this.gainNode) {
            // Post-analyser mute gate (1 = unmuted, 0 = muted) so speaker mute doesn't break the graph
            this.gainNode = this.audioContext.createGain();
            this.gainNode.gain.value = this.isMuted ? 0 : 1;

            // Gentle master limiter prevents harsh speaker clipping when boosting EQ or gain
            this.limiter = this.audioContext.createDynamicsCompressor();
            this.limiter.threshold.value = -3;
            this.limiter.knee.value = 6;
            this.limiter.ratio.value = 12;
            this.limiter.attack.value = 0.003;
            this.limiter.release.value = 0.15;

            this.gainNode.connect(this.limiter);
            this.limiter.connect(this.audioContext.destination);
        }

        if (!this.audioEl) {
            const el = document.createElement("audio");
            el.crossOrigin = "anonymous";
            el.loop = true;
            el.preload = "auto";
            el.playsInline = true;
            el.setAttribute("playsinline", "");
            el.setAttribute("webkit-playsinline", "");

            el.addEventListener("playing", () => {
                this.isPlaying = true;
                this.isPaused = false;
            });
            el.addEventListener("pause", () => {
                if (!this.micAllowed) {
                    this.isPlaying = false;
                    this.isPaused = true;
                }
            });
            el.addEventListener("ended", () => {
                if (!el.loop && this.onEnded) {
                    this.onEnded();
                }
            });

            this.audioEl = el;
            // createMediaElementSource must only be called ONCE per <audio> element
            this.mediaSource = this.audioContext.createMediaElementSource(el);
        }
    }

    _applyEqBand(band) {
        if (!this.eqNodes || !this.eqNodes[band] || !this.audioContext) return;
        const targetDb = this.eqKilled[band] ? -36 : this.eq[band];
        this.eqNodes[band].gain.setTargetAtTime(targetDb, this.audioContext.currentTime, 0.015);
    }

    _applyAllEqBands() {
        this._applyEqBand("low");
        this._applyEqBand("mid");
        this._applyEqBand("high");
    }

    setEqBand(band, dbValue) {
        if (!(band in this.eq)) return;
        this.eq[band] = Math.max(-24, Math.min(12, Number(dbValue) || 0));
        this._applyEqBand(band);
    }

    toggleEqKill(band) {
        if (!(band in this.eqKilled)) return false;
        this.eqKilled[band] = !this.eqKilled[band];
        this._applyEqBand(band);
        return this.eqKilled[band];
    }

    setEqPreset(lowDb, midDb, highDb) {
        this.eq.low = Math.max(-24, Math.min(12, lowDb));
        this.eq.mid = Math.max(-24, Math.min(12, midDb));
        this.eq.high = Math.max(-24, Math.min(12, highDb));
        this.eqKilled.low = false;
        this.eqKilled.mid = false;
        this.eqKilled.high = false;
        this._applyAllEqBands();
        return this.getEqState();
    }

    resetEq() {
        return this.setEqPreset(0, 0, 0);
    }

    getEqState() {
        return {
            eq: { ...this.eq },
            killed: { ...this.eqKilled }
        };
    }

    _disconnectInputs() {
        if (this.audioEl) {
            try {
                this.audioEl.pause();
                this.audioEl.removeAttribute("src");
                this.audioEl.load();
            } catch (_) {}
        }

        if (this._objectUrl) {
            URL.revokeObjectURL(this._objectUrl);
            this._objectUrl = null;
        }

        if (this.mediaSource) {
            try {
                this.mediaSource.disconnect();
            } catch (_) {}
        }

        if (this.micSource) {
            try {
                this.micSource.disconnect();
            } catch (_) {}
            this.micSource = null;
        }

        if (this.micStream) {
            for (const track of this.micStream.getTracks()) {
                track.stop();
            }
            this.micStream = null;
        }

        if (this.analyser) {
            try {
                this.analyser.disconnect();
            } catch (_) {}
        }
    }

    _initBuffers() {
        const binCount = this.analyser.frequencyBinCount;
        this.freqByteData = new Uint8Array(binCount);
        this.timeFloatData = new Float32Array(binCount);
        this.sampleRate = this.audioContext.sampleRate || 44100;
        this.calculateFreqSections();
        this.readyToPlay = true;
    }

    /**
     * Prepare a streaming URL (e.g. bundled MP3) synchronously inside the user gesture
     * so mobile Safari & Android Chrome can call play() immediately with zero async delay.
     */
    loadTrackUrl(url, isSample = true) {
        this.unlockForMobile();
        this._disconnectInputs();
        this._initNodes();

        this.mediaSource.connect(this.eqNodes.low);
        this.analyser.connect(this.gainNode);

        this.audioEl.src = url;
        this.audioEl.currentTime = 0;

        this.isSampleTrack = isSample;
        this.micAllowed = false;
        this.isPlaying = false;
        this.isPaused = false;

        this._initBuffers();
    }

    /**
     * Convenience wrapper for the bundled sample track.
     */
    loadSampleTrack(url = "music/Normlicht-DownThePits.mp3") {
        this.loadTrackUrl(url, true);
    }

    /**
     * Load a user-selected local File directly via Blob URL (no 170 MB PCM decode spike!).
     */
    loadAudioFile(file) {
        this.unlockForMobile();
        this._disconnectInputs();
        this._initNodes();

        this._objectUrl = URL.createObjectURL(file);
        this.mediaSource.connect(this.eqNodes.low);
        this.analyser.connect(this.gainNode);

        this.audioEl.src = this._objectUrl;
        this.audioEl.currentTime = 0;

        this.isSampleTrack = false;
        this.micAllowed = false;
        this.isPlaying = false;
        this.isPaused = false;

        this._initBuffers();
    }

    async setMicrophone() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error("Microphone access is unavailable in this browser or requires HTTPS.");
        }

        await this.ensureContext();
        this._disconnectInputs();
        this._initNodes();

        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false
            },
            video: false
        });
        await this.tryResumeContext();
        this.micStream = stream;
        this.micSource = this.audioContext.createMediaStreamSource(stream);
        // Connect mic through 3-band EQ -> volumeGain -> analyser ONLY (never to destination)
        this.micSource.connect(this.eqNodes.low);

        this.micAllowed = true;
        this.isSampleTrack = false;
        this.isPlaying = true;
        this.isPaused = false;

        this._initBuffers();
        return true;
    }

    async play() {
        if (!this.readyToPlay) return false;
        this.unlockForMobile();

        if (this.micAllowed) {
            await this.tryResumeContext();
            this.isPlaying = true;
            this.isPaused = false;
            return true;
        }

        if (!this.audioEl || !this.audioEl.src) return false;

        try {
            // Kick off <audio>.play() directly inside the user gesture for iOS Safari / Android Chrome
            const playPromise = this.audioEl.play();
            const ctxRunning = await this.tryResumeContext();
            await playPromise;

            if (!ctxRunning && this.audioContext.state !== "running") {
                this.audioEl.pause();
                this.isPlaying = false;
                this.isPaused = true;
                return false;
            }

            this.isPlaying = true;
            this.isPaused = false;
            return true;
        } catch (err) {
            // Autoplay blocked (e.g. Firefox after drag-and-drop) or unsupported codec
            if (err && err.name === "NotSupportedError") {
                throw new Error("This audio format is not supported by your mobile browser (try MP3, WAV, or M4A).");
            }
            this.isPlaying = false;
            this.isPaused = true;
            return false;
        }
    }

    pause() {
        if (this.micAllowed) return;
        if (this.audioEl) {
            this.audioEl.pause();
        }
        this.isPlaying = false;
        this.isPaused = true;
    }

    stop() {
        this._disconnectInputs();
        this.readyToPlay = false;
        this.isPlaying = false;
        this.isPaused = false;
        this.micAllowed = false;
        this.isSampleTrack = false;
    }

    _volumeToAudioGain(val) {
        if (val <= 0) return 0;
        // Perceptual fader curve (1.0 = unity 0 dB; < 1 attenuates smoothly; > 1 up to 1.4 boosts quiet sources)
        return Math.pow(val, 2.0);
    }

    setVolume(value) {
        this.volume = Math.max(0, Math.min(1.4, Number(value) || 0));
        if (this.volumeGainNode && this.audioContext) {
            const gain = this._volumeToAudioGain(this.volume);
            this.volumeGainNode.gain.setTargetAtTime(gain, this.audioContext.currentTime, 0.02);
        }
    }

    toggleMute() {
        this.isMuted = !this.isMuted;
        if (this.gainNode && this.audioContext) {
            const target = this.isMuted ? 0 : 1;
            this.gainNode.gain.setTargetAtTime(target, this.audioContext.currentTime, 0.02);
        }
        return this.isMuted;
    }

    getSongLength() {
        if (this.audioEl && Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
            return this.audioEl.duration;
        }
        return 180;
    }

    /**
     * Divide the FFT spectrum into perceptual frequency bands based on actual sampleRate & fftSize.
     */
    calculateFreqSections() {
        this.sectionArray = [];
        if (!this.sampleRate || !this.analyser) return;

        const maxBin = this.analyser.frequencyBinCount - 1;
        const binSize = this.sampleRate / this.fftSize;
        const cutoffs = [60, 250, 700, 2000, 5500, 10000, 15000];

        for (const hz of cutoffs) {
            this.sectionArray.push(Math.min(maxBin, Math.max(1, Math.round(hz / binSize))));
        }
        this.sectionArray.push(maxBin);
    }
}

export const audioHandler = new AudioHandler();
export default audioHandler;
