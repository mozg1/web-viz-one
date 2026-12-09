import * as THREE from "three";

/**
 * Curved 3D panoramic FFT spectrum backdrop built with a single pre-allocated BufferGeometry.
 * Zero per-frame Vector3 allocations — updates Float32Array positions directly in place.
 */
export class FftLines {
    constructor(barCount = 256) {
        this.barCount = barCount;
        // 2 vertices per vertical bar * 2 sides (mirrored symmetric panorama) = barCount * 4 vertices
        this.totalBars = barCount * 2;
        const vertexCount = this.totalBars * 2;

        this.positions = new Float32Array(vertexCount * 3);
        this.colors = new Float32Array(vertexCount * 3);

        this.arcRadius = 1550;
        this.arcSpan = Math.PI * 0.78;
        this.baseY = -260;
        this.maxHeight = 760;

        this.geometry = new THREE.BufferGeometry();
        this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
        this.geometry.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));

        this._baseColor = new THREE.Color(0x1d4ed8);
        this._tipColor = new THREE.Color(0x38bdf8);
        this._accentColor = new THREE.Color(0xf472b6);

        this._initGeometry();

        this.material = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.line = new THREE.LineSegments(this.geometry, this.material);
        this.line.name = "fftLinesMesh";
        this.mesh = this.line;
    }

    _initGeometry() {
        const tmpColor = new THREE.Color();

        for (let b = 0; b < this.barCount; b++) {
            const t = b / (this.barCount - 1);
            // Symmetric left and right wings curving around the back of the scene
            const angles = [
                -t * (this.arcSpan * 0.5),
                t * (this.arcSpan * 0.5)
            ];

            for (let side = 0; side < 2; side++) {
                const barIdx = b * 2 + side;
                const angle = angles[side];
                const x = Math.sin(angle) * this.arcRadius;
                const z = -Math.cos(angle) * this.arcRadius + 150;

                const v0 = barIdx * 6;
                this.positions[v0] = x;
                this.positions[v0 + 1] = this.baseY;
                this.positions[v0 + 2] = z;

                this.positions[v0 + 3] = x;
                this.positions[v0 + 4] = this.baseY + 8;
                this.positions[v0 + 5] = z;

                // Base vertex color
                tmpColor.copy(this._baseColor).lerp(this._tipColor, t * 0.5);
                this.colors[v0] = tmpColor.r;
                this.colors[v0 + 1] = tmpColor.g;
                this.colors[v0 + 2] = tmpColor.b;

                // Tip vertex color
                tmpColor.copy(this._tipColor).lerp(this._accentColor, t);
                this.colors[v0 + 3] = tmpColor.r;
                this.colors[v0 + 4] = tmpColor.g;
                this.colors[v0 + 5] = tmpColor.b;
            }
        }

        this.geometry.attributes.position.needsUpdate = true;
        this.geometry.attributes.color.needsUpdate = true;
    }

    setPalette(baseCol, tipCol, accentCol) {
        this._baseColor.copy(baseCol);
        this._tipColor.copy(tipCol);
        this._accentColor.copy(accentCol);

        const tmp = new THREE.Color();
        for (let b = 0; b < this.barCount; b++) {
            const t = b / (this.barCount - 1);
            for (let side = 0; side < 2; side++) {
                const barIdx = b * 2 + side;
                const v0 = barIdx * 6;

                tmp.copy(this._baseColor).lerp(this._tipColor, t * 0.45);
                this.colors[v0] = tmp.r;
                this.colors[v0 + 1] = tmp.g;
                this.colors[v0 + 2] = tmp.b;

                tmp.copy(this._tipColor).lerp(this._accentColor, t);
                this.colors[v0 + 3] = tmp.r;
                this.colors[v0 + 4] = tmp.g;
                this.colors[v0 + 5] = tmp.b;
            }
        }
        this.geometry.attributes.color.needsUpdate = true;
    }

    /**
     * Updates vertical bar heights in-place using logarithmic frequency sampling.
     */
    updateFromAudio(audioProcessor) {
        const pos = this.positions;
        for (let b = 0; b < this.barCount; b++) {
            const t = b / (this.barCount - 1);
            const amp = audioProcessor.sampleSpectrum(t);
            const h = 10 + Math.pow(amp, 1.25) * this.maxHeight;

            for (let side = 0; side < 2; side++) {
                const barIdx = b * 2 + side;
                pos[barIdx * 6 + 4] = this.baseY + h;
            }
        }
        this.geometry.attributes.position.needsUpdate = true;
    }

    getMesh() {
        return this.line;
    }

    dispose() {
        this.geometry.dispose();
        this.material.dispose();
    }
}

export default FftLines;
