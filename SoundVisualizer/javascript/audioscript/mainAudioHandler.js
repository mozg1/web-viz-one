/**
 * Modern Web Audio API handler (ES Module)
 * Supports bundled sample track, local file drag-and-drop / file picker, and live microphone input.
 */

class AudioHandler {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.gainNode = null;
        this.limiter = null;
        this.eqNodes = null;
        this.source = null;
        this.micStream = null;
        this.micSource = null;
        this.audioBuffer = null;

        // 3-band live DJ EQ state (in dB, applied BEFORE analyser so visuals + audio both react)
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
        this.volume = 0.85;

        this._startedAt = 0;
        this._pausedAt = 0;
        this.onEnded = null;
    }

    /**
     * Synchronously create the AudioContext if it does not exist yet.
     * Note: decodeAudioData() works even while the context is suspended, so decoding
     * should never block on resume().
     */
    getOrCreateContext() {
        if (!this.audioContext) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) {
                throw new Error("The Web Audio API is not supported in this browser.");
            }
            this.audioContext = new AudioCtx();
        }
        return this.audioContext;
    }

    /**
     * Attempts to resume a suspended AudioContext without hanging forever if the browser
     * (e.g. Firefox after a drag-and-drop event) withholds autoplay until a click/key gesture.
     * Returns true if the context is running, false if still suspended.
     */
    async tryResumeContext(timeoutMs = 200) {
        const ctx = this.getOrCreateContext();
        if (ctx.state === "running") return true;

        try {
            const resumePromise = ctx.resume();
            await Promise.race([
                resumePromise,
                new Promise((resolve) => setTimeout(resolve, timeoutMs))
            ]);
        } catch (_) {
            // Browser rejected resume outside a user gesture
        }

        return ctx.state === "running";
    }

    /**
     * Backwards-compatible alias that ensures the context exists and attempts a non-blocking resume.
     */
    async ensureContext() {
        const ctx = this.getOrCreateContext();
        await this.tryResumeContext();
        return ctx;
    }

    /**
     * Set up a clean single-path audio graph with a 3-band BiquadFilter EQ BEFORE analyser
     * so every live remix adjustment affects BOTH the audio and the 3D FFT visualization:
     *   track: source -> eqLow -> eqMid -> eqHigh -> analyser -> gainNode -> limiter -> destination
     *   mic:   micSource -> eqLow -> eqMid -> eqHigh -> analyser (no speaker routing = zero feedback)
     */
    _initNodes() {
        if (!this.analyser) {
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = this.fftSize;
            this.analyser.smoothingTimeConstant = this.smoothingTimeConstant;
            this.analyser.minDecibels = -85;
            this.analyser.maxDecibels = -15;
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
            high.connect(this.analyser);

            this.eqNodes = { low, mid, high };
            this._applyAllEqBands();
        }

        if (!this.gainNode) {
            this.gainNode = this.audioContext.createGain();
            this.gainNode.gain.value = this.isMuted ? 0 : this.volume;

            // Gentle master limiter prevents harsh speaker clipping when boosting EQ bands
            this.limiter = this.audioContext.createDynamicsCompressor();
            this.limiter.threshold.value = -3;
            this.limiter.knee.value = 6;
            this.limiter.ratio.value = 12;
            this.limiter.attack.value = 0.003;
            this.limiter.release.value = 0.15;

            this.gainNode.connect(this.limiter);
            this.limiter.connect(this.audioContext.destination);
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

    _disconnectSources() {
        if (this.source) {
            try {
                this.source.onended = null;
                this.source.stop();
            } catch (_) {
                // Source may not have started or already stopped
            }
            try {
                this.source.disconnect();
            } catch (_) {}
            this.source = null;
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
        this.calculateFreqSections();
        this.readyToPlay = true;
    }

    async loadSampleTrack(url = "music/AldousHuxleyWasRight2021_Master.mp3") {
        this.getOrCreateContext();
        this.stop();
        this._initNodes();

        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to fetch sample track (${response.status} ${response.statusText})`);
        }
        const arrayBuffer = await response.arrayBuffer();
        const decoded = await this.audioContext.decodeAudioData(arrayBuffer);

        this.audioBuffer = decoded;
        this.sampleRate = decoded.sampleRate;
        this.isSampleTrack = true;
        this.micAllowed = false;
        this._pausedAt = 0;
        this.isPaused = false;

        this._initBuffers();
        return decoded;
    }

    async loadArrayBuffer(arrayBuffer) {
        // Do NOT block on resume() here — decodeAudioData works while suspended
        // and Firefox hangs resume() indefinitely if called from a drop event.
        this.getOrCreateContext();
        this.stop();
        this._initNodes();

        const decoded = await this.audioContext.decodeAudioData(arrayBuffer.slice(0));

        this.audioBuffer = decoded;
        this.sampleRate = decoded.sampleRate;
        this.isSampleTrack = false;
        this.micAllowed = false;
        this._pausedAt = 0;
        this.isPaused = false;

        this._initBuffers();
        return decoded;
    }

    async setMicrophone() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error("Microphone access (navigator.mediaDevices.getUserMedia) is unavailable. Open via localhost or HTTPS.");
        }

        await this.ensureContext();
        this.stop();
        this._initNodes();

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        this.micStream = stream;
        this.micSource = this.audioContext.createMediaStreamSource(stream);
        // Connect mic through 3-band EQ -> analyser ONLY (never to destination) to prevent feedback
        this.micSource.connect(this.eqNodes.low);

        this.sampleRate = this.audioContext.sampleRate;
        this.micAllowed = true;
        this.isSampleTrack = false;
        this.isPlaying = true;
        this.isPaused = false;

        this._initBuffers();
        return true;
    }

    async play() {
        if (!this.readyToPlay) return false;

        const running = await this.tryResumeContext();
        if (!running) {
            // Browser blocked autoplay (e.g. Firefox after drag-and-drop); wait for explicit Play click
            this.isPlaying = false;
            this.isPaused = true;
            return false;
        }

        if (this.micAllowed) {
            this.isPlaying = true;
            this.isPaused = false;
            return true;
        }

        if (!this.audioBuffer) return false;

        if (this.source) {
            try {
                this.source.onended = null;
                this.source.stop();
                this.source.disconnect();
            } catch (_) {}
        }

        this._initNodes();
        try {
            this.analyser.disconnect();
        } catch (_) {}

        this.source = this.audioContext.createBufferSource();
        this.source.buffer = this.audioBuffer;
        this.source.loop = true;

        this.source.connect(this.eqNodes.low);
        this.analyser.connect(this.gainNode);

        const offset = this._pausedAt % this.audioBuffer.duration;
        this.source.start(0, offset);
        this._startedAt = this.audioContext.currentTime - offset;
        this.isPlaying = true;
        this.isPaused = false;

        this.source.onended = () => {
            if (this.isPlaying && !this.isPaused && this.onEnded) {
                this.onEnded();
            }
        };

        return true;
    }

    pause() {
        if (!this.isPlaying || this.micAllowed) return;

        if (this.source && this.audioContext) {
            this._pausedAt = this.audioContext.currentTime - this._startedAt;
            try {
                this.source.onended = null;
                this.source.stop();
                this.source.disconnect();
            } catch (_) {}
            this.source = null;
        }

        this.isPlaying = false;
        this.isPaused = true;
    }

    stop() {
        this._disconnectSources();
        this.readyToPlay = false;
        this.isPlaying = false;
        this.isPaused = false;
        this.micAllowed = false;
        this.isSampleTrack = false;
        this.audioBuffer = null;
        this._pausedAt = 0;
        this._startedAt = 0;
    }

    setVolume(value) {
        this.volume = Math.max(0, Math.min(1, value));
        if (this.gainNode && this.audioContext && !this.isMuted) {
            this.gainNode.gain.setTargetAtTime(this.volume, this.audioContext.currentTime, 0.02);
        }
    }

    toggleMute() {
        this.isMuted = !this.isMuted;
        if (this.gainNode && this.audioContext) {
            const target = this.isMuted ? 0 : this.volume;
            this.gainNode.gain.setTargetAtTime(target, this.audioContext.currentTime, 0.02);
        }
        return this.isMuted;
    }

    getSongLength() {
        if (this.audioBuffer) {
            return this.audioBuffer.duration;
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
