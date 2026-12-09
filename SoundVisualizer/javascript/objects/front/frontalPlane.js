import * as THREE from "three";

/**
 * Lightweight 1x1 strobe flash overlay (replaces wasteful 32,000-triangle PlaneBufferGeometry).
 */
export class FrontalPlane {
    constructor() {
        this.geometry = new THREE.PlaneGeometry(4000, 4000, 1, 1);
        this.material = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide
        });

        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.mesh.name = "frontalPlaneMesh";
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.geometry.dispose();
        this.material.dispose();
    }
}

export default FrontalPlane;
