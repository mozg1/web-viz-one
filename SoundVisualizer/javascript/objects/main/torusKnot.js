import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * Central sculptural TorusKnot with crisp ~1px synthwave squares (matching Torus)
 * while pulsating along the original vertex lines (GPU FFT).
 */
export class TorusKnot {
    constructor(fftTexture) {
        const geometry = new THREE.TorusKnotGeometry(78, 22, 128, 20, 2, 3);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "central",
            name: "mainTorusKnotMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            opacity: 0.95,
            amplitude: 34.0,
            gridDensity: [128, 20],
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

export default TorusKnot;
