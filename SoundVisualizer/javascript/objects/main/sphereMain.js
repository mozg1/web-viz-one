import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * Central audio-reactive 1px wireframe sphere with depth-occluding shaded core (GPU FFT).
 */
export class SphereMain {
    constructor(fftTexture) {
        const geometry = new THREE.SphereGeometry(115, 64, 48);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "central",
            name: "mainSphereMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            coreInset: 1.2,
            opacity: 0.92,
            amplitude: 52.0,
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

export default SphereMain;
