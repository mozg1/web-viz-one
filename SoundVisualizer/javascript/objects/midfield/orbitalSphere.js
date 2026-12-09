import * as THREE from "three";
import { createStandardDualWireframe } from "../../utils/util.js";

/**
 * Orbiting 3D wireframe planetoid with dark depth-occluding core.
 */
export class OrbitalSphere {
    constructor(rad = 18, color = 0x38bdf8, opacity = 0.85) {
        const geometry = new THREE.IcosahedronGeometry(rad, 1);

        this.dual = createStandardDualWireframe({
            geometry,
            name: "orbitalMesh",
            color,
            emissive: color,
            emissiveIntensity: 0.75,
            coreColor: 0x060814,
            opacity,
            coreOpacity: 0.9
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

export default OrbitalSphere;
