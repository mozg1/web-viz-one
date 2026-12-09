import * as THREE from "three";
import { createStandardDualWireframe } from "../../utils/util.js";

/**
 * 3D faceted wireframe Octahedron with dark depth-occluding inner core.
 */
export class Octahedron {
    constructor(radius = 58) {
        this.radius = radius;
        const geometry = new THREE.OctahedronGeometry(this.radius, 0);

        this.dual = createStandardDualWireframe({
            geometry,
            name: "3dNoiseMesh",
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.85,
            coreColor: 0x060918,
            opacity: 0.85,
            coreOpacity: 0.88
        });

        this.mesh = this.dual.group;
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.dual.dispose();
    }
}

export default Octahedron;
