import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * Subdivided 4-sided 3D 1px wireframe pyramid with depth-occluding shaded core (GPU FFT).
 */
export class Pyramid {
    constructor(fftTexture) {
        const geometry = new THREE.ConeGeometry(92, 170, 4, 24, false);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "central",
            name: "mainPyramidMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            coreInset: 1.1,
            opacity: 0.92,
            amplitude: 36.0,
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

export default Pyramid;
