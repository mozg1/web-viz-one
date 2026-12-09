import * as THREE from "three";

const sharedParticleGeometry = new THREE.OctahedronGeometry(7, 0);

/**
 * 3D glowing wireframe diamond particle (replaces flat 2D CircleBufferGeometry).
 */
export class BackgroundParticle {
    constructor() {
        this.material = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.95,
            wireframe: true,
            transparent: true,
            opacity: 0.85
        });

        this.mesh = new THREE.Mesh(sharedParticleGeometry, this.material);
        this.mesh.name = "backgroundParticleMesh";
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.material.dispose();
    }
}

export default BackgroundParticle;
