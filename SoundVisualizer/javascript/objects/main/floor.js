import * as THREE from "three";
import { shaders } from "../../../shaders.js";
import { DEFAULT_FOG_COLOR, DEFAULT_FOG_DENSITY } from "../../utils/util.js";

/**
 * Synthwave-inspired undulating 3D terrain floor rendered as a SINGLE solid mesh
 * with a procedural fwidth() anti-aliased square grid shader (no triangle diagonals).
 */
export class Floor {
    constructor() {
        // 48x48 = 2,401 verts (-75% GPU vertices); procedural fwidth() squares stay razor-sharp
        this.geometry = new THREE.PlaneGeometry(14000, 14000, 48, 48);
        this.geometry.rotateX(-Math.PI / 2);

        const uniforms = {
            amplitude: { value: 70.0 },
            time: { value: 0.0 },
            color: { value: new THREE.Color(0x4c1d95) },
            uAccentColor: { value: new THREE.Color(0x22d3ee) },
            uFogColor: { value: DEFAULT_FOG_COLOR.clone() },
            uFogDensity: { value: DEFAULT_FOG_DENSITY },
            uOpacity: { value: 0.96 }
        };

        this.material = new THREE.ShaderMaterial({
            uniforms,
            vertexShader: shaders.getVertexShader("floor"),
            fragmentShader: shaders.getFragmentShader("floor"),
            wireframe: false,
            transparent: true,
            depthWrite: true,
            side: THREE.DoubleSide
        });

        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.mesh.name = "floorMesh";

        // Compatible uniform interface matching dual-layer objects
        this.dual = {
            geometry: this.geometry,
            coreMaterial: this.material,
            wireMaterial: this.material,
            setColors: (primaryColor, accent) => {
                this.material.uniforms.color.value.copy(primaryColor);
                if (accent) {
                    this.material.uniforms.uAccentColor.value.copy(accent);
                }
            },
            setTime: (t) => {
                this.material.uniforms.time.value = t;
            },
            setAmplitude: (amp) => {
                this.material.uniforms.amplitude.value = amp;
            },
            dispose: () => this.dispose()
        };
    }

    getMesh() {
        return this.mesh;
    }

    dispose() {
        this.geometry.dispose();
        this.material.dispose();
    }
}

export default Floor;
