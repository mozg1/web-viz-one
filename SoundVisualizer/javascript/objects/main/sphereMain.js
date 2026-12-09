import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * Central audio-reactive sphere with crisp ~1px synthwave squares (matching Torus)
 * while pulsating along the original vertex lines (GPU FFT).
 */
export class SphereMain {
    constructor(fftTexture) {
        const geometry = new THREE.SphereGeometry(115, 48, 32);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "central",
            name: "mainSphereMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            opacity: 0.95,
            amplitude: 52.0,
            gridDensity: [48, 32],
            fftTexture,
            quadGrid: true
        });

        this.geometry = geometry;
        this.mesh = this.dual.mesh;
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.dual.dispose();
    }
}

export default SphereMain;
