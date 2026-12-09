/**
 * Shared 3D geometry, shader-material, math, and GPU cleanup utilities (ES Module)
 */
import * as THREE from "three";
import { shaders } from "../../shaders.js";

export const DEFAULT_FOG_COLOR = new THREE.Color(0x040510);
export const DEFAULT_FOG_DENSITY = 0.00028;

// Fallback 1x1 black 1D RedFormat texture so uFftTex is always valid before audio starts
const fallbackFftData = new Uint8Array([0]);
export const FALLBACK_FFT_TEXTURE = new THREE.DataTexture(
    fallbackFftData,
    1,
    1,
    THREE.RedFormat,
    THREE.UnsignedByteType
);
FALLBACK_FFT_TEXTURE.unpackAlignment = 1;
FALLBACK_FFT_TEXTURE.needsUpdate = true;

export function getRandomArbitrary(min, max) {
    return Math.random() * (max - min) + min;
}

export function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

export function componentToHex(c) {
    const hex = Math.round(clamp(c, 0, 255)).toString(16);
    return hex.length === 1 ? "0" + hex : hex;
}

export function rgbToHex(r, g, b) {
    return parseInt(componentToHex(r) + componentToHex(g) + componentToHex(b), 16);
}

/**
 * Builds a GPU-FFT-displaced 3D audio object:
 *  - quadGrid = false (default): dual-layer dark depth-occluding core + crisp 1px wireframe shell
 *  - quadGrid = true: single solid mesh with anti-aliased fwidth() synthwave squares (used on Torus)
 */
export function createDualShaderWireframe({
    geometry,
    shaderName,
    name,
    color = 0x38bdf8,
    accentColor = 0xf472b6,
    fogColor = DEFAULT_FOG_COLOR,
    fogDensity = DEFAULT_FOG_DENSITY,
    coreInset = 0.9,
    opacity = 0.92,
    doubleSide = false,
    amplitude = 28.0,
    gridDensity = [24, 16],
    phaseOffset = 0.0,
    fftTexture = FALLBACK_FFT_TEXTURE,
    quadGrid = false
}) {
    const makeUniforms = (modeVal, insetVal) => ({
        uFftTex: { value: fftTexture },
        amplitude: { value: amplitude },
        time: { value: 0.0 },
        uCoreInset: { value: insetVal },
        uCoreMode: { value: modeVal },
        uPhaseOffset: { value: phaseOffset },
        uGridDensity: { value: new THREE.Vector2(gridDensity[0], gridDensity[1]) },
        color: { value: new THREE.Color(color) },
        uAccentColor: { value: new THREE.Color(accentColor) },
        uFogColor: { value: fogColor.clone() },
        uFogDensity: { value: fogDensity },
        uOpacity: { value: opacity },
        uKick: { value: 0.0 }
    });

    const vertexShader = shaders.getVertexShader(shaderName);
    const fragmentShader = shaders.getFragmentShader(shaderName);

    if (quadGrid) {
        const material = new THREE.ShaderMaterial({
            uniforms: makeUniforms(2.0, 0.0),
            vertexShader,
            fragmentShader,
            wireframe: false,
            transparent: true,
            depthWrite: true,
            side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
        });

        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = name;

        return {
            group: mesh,
            mesh,
            geometry,
            material,
            coreMaterial: material,
            wireMaterial: material,
            setFftTexture(tex) {
                material.uniforms.uFftTex.value = tex;
            },
            setPhaseOffset(offset) {
                material.uniforms.uPhaseOffset.value = offset;
            },
            setColors(primaryColor, accent) {
                material.uniforms.color.value.copy(primaryColor);
                if (accent) material.uniforms.uAccentColor.value.copy(accent);
            },
            setFogColor(fog) {
                material.uniforms.uFogColor.value.copy(fog);
            },
            setTime(t) {
                material.uniforms.time.value = t;
            },
            setAmplitude(amp) {
                material.uniforms.amplitude.value = amp;
            },
            setKick(kick) {
                material.uniforms.uKick.value = kick;
            },
            dispose() {
                geometry.dispose();
                material.dispose();
            }
        };
    }

    const coreMaterial = new THREE.ShaderMaterial({
        uniforms: makeUniforms(1.0, coreInset),
        vertexShader,
        fragmentShader,
        wireframe: false,
        transparent: true,
        depthWrite: true,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
    });

    const wireMaterial = new THREE.ShaderMaterial({
        uniforms: makeUniforms(0.0, 0.0),
        vertexShader,
        fragmentShader,
        wireframe: true,
        transparent: true,
        depthWrite: false,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
    });

    const coreMesh = new THREE.Mesh(geometry, coreMaterial);
    coreMesh.name = `${name}_core`;

    const wireMesh = new THREE.Mesh(geometry, wireMaterial);
    wireMesh.name = `${name}_wire`;

    const group = new THREE.Group();
    group.name = name;
    group.add(coreMesh);
    group.add(wireMesh);

    return {
        group,
        mesh: group,
        geometry,
        material: wireMaterial,
        coreMesh,
        wireMesh,
        coreMaterial,
        wireMaterial,
        setFftTexture(tex) {
            coreMaterial.uniforms.uFftTex.value = tex;
            wireMaterial.uniforms.uFftTex.value = tex;
        },
        setPhaseOffset(offset) {
            coreMaterial.uniforms.uPhaseOffset.value = offset;
            wireMaterial.uniforms.uPhaseOffset.value = offset;
        },
        setColors(primaryColor, accent) {
            coreMaterial.uniforms.color.value.copy(primaryColor);
            wireMaterial.uniforms.color.value.copy(primaryColor);
            if (accent) {
                coreMaterial.uniforms.uAccentColor.value.copy(accent);
                wireMaterial.uniforms.uAccentColor.value.copy(accent);
            }
        },
        setFogColor(fog) {
            coreMaterial.uniforms.uFogColor.value.copy(fog);
            wireMaterial.uniforms.uFogColor.value.copy(fog);
        },
        setTime(t) {
            coreMaterial.uniforms.time.value = t;
            wireMaterial.uniforms.time.value = t;
        },
        setAmplitude(amp) {
            coreMaterial.uniforms.amplitude.value = amp;
            wireMaterial.uniforms.amplitude.value = amp;
        },
        setKick(kick) {
            coreMaterial.uniforms.uKick.value = kick;
            wireMaterial.uniforms.uKick.value = kick;
        },
        dispose() {
            geometry.dispose();
            coreMaterial.dispose();
            wireMaterial.dispose();
        }
    };
}

/**
 * Builds a dual-layer wireframe + dark shaded core using modern MeshStandardMaterial
 * (used for secondary 3D objects like octahedrons, monoliths, orbital spheres, parametric forms).
 */
export function createStandardDualWireframe({
    geometry,
    name,
    color = 0x38bdf8,
    emissive = 0x1d4ed8,
    emissiveIntensity = 0.85,
    coreColor = 0x070a18,
    opacity = 0.85,
    coreOpacity = 0.85,
    doubleSide = false
}) {
    const coreMat = new THREE.MeshStandardMaterial({
        color: coreColor,
        roughness: 0.42,
        metalness: 0.18,
        transparent: coreOpacity < 1,
        opacity: coreOpacity,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
    });

    const wireMat = new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity,
        roughness: 0.25,
        metalness: 0.4,
        wireframe: true,
        transparent: true,
        opacity,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
    });

    const coreMesh = new THREE.Mesh(geometry, coreMat);
    const wireMesh = new THREE.Mesh(geometry, wireMat);

    const group = new THREE.Group();
    group.name = name;
    group.add(coreMesh);
    group.add(wireMesh);

    return {
        group,
        geometry,
        coreMesh,
        wireMesh,
        coreMat,
        wireMat,
        dispose() {
            geometry.dispose();
            coreMat.dispose();
            wireMat.dispose();
        }
    };
}

/**
 * Recursively disposes geometries and materials of any Three.js Object3D.
 */
export function disposeObject3D(root) {
    if (!root) return;
    root.traverse((child) => {
        if (child.geometry) {
            child.geometry.dispose();
        }
        if (child.material) {
            if (Array.isArray(child.material)) {
                child.material.forEach((m) => m.dispose());
            } else {
                child.material.dispose();
            }
        }
    });
}
