import * as THREE from "three";

const sharedStarGeometry = new THREE.OctahedronGeometry(1, 0);

/**
 * 3D wireframe geometric star node (shares geometry across instances for low GPU overhead).
 */
export class Star {
    constructor(radius = 18) {
        this.material = new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.9,
            wireframe: true,
            transparent: true,
            opacity: 0.55
        });

        this.mesh = new THREE.Mesh(sharedStarGeometry, this.material);
        this.mesh.scale.setScalar(radius);
        this.mesh.name = "starMesh";
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        // Shared geometry is kept alive; dispose per-instance material
        this.material.dispose();
    }
}

export default Star;
