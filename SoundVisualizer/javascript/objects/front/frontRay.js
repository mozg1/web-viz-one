import * as THREE from "three";

const sharedFrontRayGeometry = new THREE.CylinderGeometry(4, 18, 2400, 6, 6, true);
sharedFrontRayGeometry.rotateZ(Math.PI / 2);

/**
 * 3D volumetric foreground wireframe beam (replaces flat 2D PlaneBufferGeometry).
 */
export class FrontRay {
    constructor() {
        this.material = new THREE.MeshBasicMaterial({
            color: 0xf472b6,
            wireframe: true,
            transparent: true,
            opacity: 0.35,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.mesh = new THREE.Mesh(sharedFrontRayGeometry, this.material);
        this.mesh.name = "frontRayMesh";
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.material.dispose();
    }
}

export default FrontRay;
