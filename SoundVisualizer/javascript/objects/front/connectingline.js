import * as THREE from "three";

/**
 * Single pooled LineSegments BufferGeometry for constellation connections between nearby 3D points.
 * Eliminates all per-frame THREE.Shape / Mesh allocations and GPU memory leaks.
 */
export class ConnectingLinesPool {
    constructor(maxSegments = 200) {
        this.maxSegments = maxSegments;
        this.positions = new Float32Array(maxSegments * 2 * 3);
        this.colors = new Float32Array(maxSegments * 2 * 3);

        this.geometry = new THREE.BufferGeometry();
        this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
        this.geometry.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));
        this.geometry.setDrawRange(0, 0);

        this.material = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.mesh = new THREE.LineSegments(this.geometry, this.material);
        this.mesh.name = "connectingLinesPool";
        this.mesh.frustumCulled = false;
    }

    /**
     * Recomputes all active line segments in-place between pairs of 3D nodes within maxDist.
     */
    updateFromPoints(points, maxDist, primaryColor, accentColor) {
        let segIdx = 0;
        const maxDistSq = maxDist * maxDist;

        for (let i = 0; i < points.length && segIdx < this.maxSegments; i++) {
            const p1 = points[i].object.mesh.position;
            for (let j = i + 1; j < points.length && segIdx < this.maxSegments; j++) {
                const p2 = points[j].object.mesh.position;
                const dx = p1.x - p2.x;
                const dy = p1.y - p2.y;
                const dz = p1.z - p2.z;
                const distSq = dx * dx + dy * dy + dz * dz;

                if (distSq > 25 && distSq <= maxDistSq) {
                    const strength = 1.0 - Math.sqrt(distSq) / maxDist;
                    const o = segIdx * 6;

                    this.positions[o] = p1.x;
                    this.positions[o + 1] = p1.y;
                    this.positions[o + 2] = p1.z;
                    this.positions[o + 3] = p2.x;
                    this.positions[o + 4] = p2.y;
                    this.positions[o + 5] = p2.z;

                    this.colors[o] = primaryColor.r * strength;
                    this.colors[o + 1] = primaryColor.g * strength;
                    this.colors[o + 2] = primaryColor.b * strength;

                    this.colors[o + 3] = accentColor.r * strength;
                    this.colors[o + 4] = accentColor.g * strength;
                    this.colors[o + 5] = accentColor.b * strength;

                    segIdx++;
                }
            }
        }

        this.geometry.setDrawRange(0, segIdx * 2);
        this.geometry.attributes.position.needsUpdate = true;
        this.geometry.attributes.color.needsUpdate = true;
    }

    clear() {
        this.geometry.setDrawRange(0, 0);
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.geometry.dispose();
        this.material.dispose();
    }
}

export default ConnectingLinesPool;
