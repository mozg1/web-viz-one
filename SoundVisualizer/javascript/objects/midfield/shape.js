import * as THREE from "three";

const sharedNodeGeometry = new THREE.DodecahedronGeometry(9, 0);

/**
 * 3D wireframe dodecahedron node (replaces flat 2D THREE.Shape circle for spirals & constellations).
 */
export class Shape {
    constructor() {
        this.material = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x2563eb,
            emissiveIntensity: 0.95,
            wireframe: true,
            transparent: true,
            opacity: 0.88
        });

        this.mesh = new THREE.Mesh(sharedNodeGeometry, this.material);
        this.mesh.name = "shapeNodeMesh";
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.material.dispose();
    }
}

export default Shape;
