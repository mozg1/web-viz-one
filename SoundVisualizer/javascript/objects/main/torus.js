import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * Central sculptural Torus keeping crisp ~1px synthwave squares (single mesh, GPU FFT).
 */
export class Torus {
    constructor(fftTexture) {
        const geometry = new THREE.TorusGeometry(95, 28, 24, 72);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "central",
            name: "mainTorusMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            opacity: 0.95,
            amplitude: 38.0,
            gridDensity: [72, 24],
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

export default Torus;
