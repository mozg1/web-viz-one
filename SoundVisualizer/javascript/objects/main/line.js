import * as THREE from "three";
import { createDualShaderWireframe } from "../../utils/util.js";

/**
 * Upper / lower 3D audio-reactive triangulated 1px wireframe EQ ribbons with dark core (GPU FFT).
 */
export class Line {
    constructor(fftTexture) {
        const geometry = new THREE.PlaneGeometry(4200, 180, 140, 8);
        geometry.rotateX(-Math.PI / 2);

        this.dual = createDualShaderWireframe({
            geometry,
            shaderName: "line",
            name: "lineMesh",
            color: 0x38bdf8,
            accentColor: 0xf472b6,
            coreInset: 1.5,
            opacity: 0.85,
            doubleSide: true,
            amplitude: 95.0,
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

export default Line;
