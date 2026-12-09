import * as THREE from "three";
import { ParametricGeometry } from "three/addons/geometries/ParametricGeometry.js";
import { createStandardDualWireframe } from "../../utils/util.js";

/**
 * 3D wireframe parametric surface with dark depth-occluding core (modern Three.js addon ParametricGeometry).
 */
export class TParametric {
    constructor(func, segments = 32) {
        const geometry = new ParametricGeometry(func, segments, segments);
        geometry.computeVertexNormals();

        this.dual = createStandardDualWireframe({
            geometry,
            name: "paramMesh",
            color: 0x818cf8,
            emissive: 0x4f46e5,
            emissiveIntensity: 0.85,
            coreColor: 0x06081a,
            opacity: 0.82,
            coreOpacity: 0.78,
            doubleSide: true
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

export default TParametric;
