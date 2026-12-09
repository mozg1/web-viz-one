import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * Subdivided 4-sided 3D pyramid with crisp ~1px synthwave squares (matching Torus)
 * while pulsating along the original vertex lines (GPU FFT).
 */
export class Pyramid {
    constructor(fftTexture) {
        const geometry = new THREE.ConeGeometry(92, 170, 4, 20, false);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "central",
            name: "mainPyramidMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            opacity: 0.95,
            amplitude: 36.0,
            gridDensity: [16, 20],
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

export default Pyramid;
