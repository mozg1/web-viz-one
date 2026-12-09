import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * True 3D thick 1px wireframe torus wave ring with dark core (GPU FFT).
 */
export class CircleWave {
    constructor(fftTexture) {
        const geometry = new THREE.TorusGeometry(135, 16, 16, 64);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "CW",
            name: "circleWaveMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            coreInset: 0.8,
            opacity: 0.85,
            amplitude: 26.0,
            fftTexture,
            quadGrid: false
        });

        this.geometry = geometry;
        this.mesh = this.dual.group;
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.dual.dispose();
    }
}

export default CircleWave;
