/**
 * Real-time Audio Feature Extractor (ES Module)
 * Reads FFT and time-domain buffers ONCE per animation frame and computes
 * normalized energy levels, frequency bands, and beat/kick transients.
 */

export class AudioProcessor {
    constructor(audioHandler) {
        this.audioHandler = audioHandler;

        this.freqData = new Uint8Array(2048);
        this.timeData = new Float32Array(2048);

        this.freqAverage = 0;
        this.smoothedAverage = 0;

        this.bands = {
            subbass: 0,
            bass: 0,
            lowMid: 0,
            mid: 0,
            upperMid: 0,
            high: 0,
            ultraHigh: 0
        };

        this.kickIntensity = 0;
        this.isBeat = false;

        this._bassHistory = new Float32Array(45);
        this._bassHistoryIdx = 0;
        this._lastKickTime = 0;
    }

    /**
     * Pull fresh FFT + waveform data once per frame.
     */
    update() {
        const ah = this.audioHandler;
        if (!ah.readyToPlay || !ah.analyser || !ah.freqByteData) {
            this.freqAverage *= 0.92;
            this.smoothedAverage *= 0.92;
            this.kickIntensity *= 0.88;
            this.isBeat = false;
            return;
        }

        ah.analyser.getByteFrequencyData(ah.freqByteData);
        ah.analyser.getFloatTimeDomainData(ah.timeFloatData);

        this.freqData = ah.freqByteData;
        this.timeData = ah.timeFloatData;

        const sections = ah.sectionArray;
        if (!sections || sections.length < 7) return;

        // Compute average across musically active spectrum (0 .. ~10kHz) so silent ultrasonic bins don't crush energy
        const activeEnd = Math.min(sections[5], this.freqData.length);
        let activeSum = 0;
        for (let i = 0; i < activeEnd; i++) {
            activeSum += this.freqData[i];
        }
        const rawAvg = activeEnd > 0 ? activeSum / (activeEnd * 255) : 0;

        // Compensate for AnalyserNode's 70 dB logarithmic compression so the volume fader
        // scales visual intensity proportionally across its entire 0..1.4 travel
        const faderScale = ah.volume <= 0 ? 0 : Math.min(1.35, Math.pow(ah.volume, 0.85));
        this._visualScale = faderScale;

        // Slight mic boost if needed, clamped cleanly to [0, 1]
        const boost = ah.micAllowed ? 1.35 : 1.0;
        this.freqAverage = Math.min(1.0, rawAvg * boost * faderScale);
        this.smoothedAverage += (this.freqAverage - this.smoothedAverage) * 0.22;

        // Per-band normalized energies
        this.bands.subbass = Math.min(1.0, this._bandAverage(0, sections[0]) * faderScale);
        this.bands.bass = Math.min(1.0, this._bandAverage(sections[0], sections[1]) * faderScale);
        this.bands.lowMid = Math.min(1.0, this._bandAverage(sections[1], sections[2]) * faderScale);
        this.bands.mid = Math.min(1.0, this._bandAverage(sections[2], sections[3]) * faderScale);
        this.bands.upperMid = Math.min(1.0, this._bandAverage(sections[3], sections[4]) * faderScale);
        this.bands.high = Math.min(1.0, this._bandAverage(sections[4], sections[5]) * faderScale);
        this.bands.ultraHigh = Math.min(1.0, this._bandAverage(sections[5], sections[6]) * faderScale);

        this._detectKick();
    }

    _bandAverage(start, end) {
        const len = this.freqData.length;
        const s = Math.max(0, Math.min(start, len - 1));
        const e = Math.max(s + 1, Math.min(end, len));
        let sum = 0;
        for (let i = s; i < e; i++) {
            sum += this.freqData[i];
        }
        return sum / ((e - s) * 255);
    }

    /**
     * Adaptive energy-based kick/transient detector using rolling bass average.
     */
    _detectKick() {
        const bassEnergy = this.bands.subbass * 0.55 + this.bands.bass * 0.45;

        let historyAvg = 0;
        for (let i = 0; i < this._bassHistory.length; i++) {
            historyAvg += this._bassHistory[i];
        }
        historyAvg /= this._bassHistory.length;

        this._bassHistory[this._bassHistoryIdx] = bassEnergy;
        this._bassHistoryIdx = (this._bassHistoryIdx + 1) % this._bassHistory.length;

        const now = performance.now();
        if (bassEnergy > Math.max(0.25, historyAvg * 1.20) && now - this._lastKickTime > 120) {
            this.isBeat = true;
            this.kickIntensity = Math.min(1.0, (bassEnergy - historyAvg) * 3.3 + 0.48);
            this._lastKickTime = now;
        } else {
            this.isBeat = false;
            this.kickIntensity *= 0.83;
        }
    }

    /**
     * Sample the musically active portion of the spectrum cleanly for a normalized t in [0, 1]
     * using logarithmic frequency mapping so bass, mids, and highs distribute evenly across geometry.
     */
    sampleSpectrum(t) {
        if (!this.freqData || this.freqData.length === 0) return 0;
        const maxUsefulBin = Math.min(
            this.audioHandler.sectionArray[5] || 480,
            this.freqData.length - 1
        );
        const clamped = Math.max(0, Math.min(1, t));
        // Logarithmic curve spreads bass/low-mid across more surface area
        const idx = Math.floor(Math.pow(clamped, 1.85) * maxUsefulBin);
        return Math.min(1.0, (this.freqData[idx] / 255) * (this._visualScale ?? 1));
    }

    /**
     * Bass-focused sampler for the central 3D sculpture:
     * restricts range to sub-bass / bass / lower low-mid (0..~700Hz), rolls off higher bins,
     * and applies a nonlinear punch curve so bass hits deform violently while highs stay calm.
     */
    sampleBassSpectrum(t) {
        if (!this.freqData || this.freqData.length === 0) return 0;
        const maxBassBin = Math.min(
            this.audioHandler.sectionArray[2] || 65,
            this.freqData.length - 1
        );
        const clamped = Math.max(0, Math.min(1, t));
        const idx = Math.floor(Math.pow(clamped, 1.55) * maxBassBin);
        const raw = Math.min(1.0, (this.freqData[idx] / 255) * (this._visualScale ?? 1));
        const highRolloff = 1.0 - clamped * 0.72;
        return Math.pow(raw, 1.85) * highRolloff;
    }
}
