import * as THREE from "three";
import { createStandardDualWireframe } from "../../utils/util.js";

/**
 * 3D wireframe monolith slab (replaces flat 2D PlaneBufferGeometry with real thickness & depth).
 */
export class Plane {
    constructor() {
        const geometry = new THREE.BoxGeometry(85, 170, 18, 2, 4, 1);

        this.dual = createStandardDualWireframe({
            geometry,
            name: "planeMesh",
            color: 0x38bdf8,
            emissive: 0x1d4ed8,
            emissiveIntensity: 0.7,
            coreColor: 0x050816,
            opacity: 0.8,
            coreOpacity: 0.85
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

export default Plane;
