import * as THREE from "three";

const sharedRayGeometry = new THREE.CylinderGeometry(2.5, 9, 2600, 6, 8, true);
sharedRayGeometry.rotateZ(Math.PI / 2);

/**
 * 3D tapered wireframe laser beam (replaces flat 2D PlaneBufferGeometry strip).
 */
export class Ray {
    constructor() {
        this.material = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            wireframe: true,
            transparent: true,
            opacity: 0.45,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.mesh = new THREE.Mesh(sharedRayGeometry, this.material);
        this.mesh.name = "rayMesh";
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.material.dispose();
    }
}

export default Ray;
