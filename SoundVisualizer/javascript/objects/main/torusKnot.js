import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * Central sculptural 1px wireframe TorusKnot with depth-occluding shaded core (GPU FFT).
 */
export class TorusKnot {
    constructor(fftTexture) {
        const geometry = new THREE.TorusKnotGeometry(78, 22, 160, 24, 2, 3);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "central",
            name: "mainTorusKnotMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            coreInset: 0.9,
            opacity: 0.92,
            amplitude: 34.0,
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

export default TorusKnot;
