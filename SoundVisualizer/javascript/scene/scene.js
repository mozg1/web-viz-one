/**
 * Modern Three.js Audio Visualizer Scene (ES Module)
 * Wireframe-first with true 3D depth: dual-layer depth occlusion, 3-point + hemisphere lighting,
 * exponential depth fog, UnrealBloomPass post-processing, interactive OrbitControls, and
 * bug-free Level Memory Loop choreography with full WebGL GPU disposal.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import Stats from "three/addons/libs/stats.module.js";

import { SphereMain } from "../objects/main/sphereMain.js";
import { TorusKnot } from "../objects/main/torusKnot.js";
import { Pyramid } from "../objects/main/pyramid.js";
import { Torus } from "../objects/main/torus.js";
import { Floor } from "../objects/main/floor.js";
import { Line } from "../objects/main/line.js";
import { CircleWave } from "../objects/main/circleWave.js";

import { FftLines } from "../objects/background/fftLines.js";
import { Star } from "../objects/background/star.js";
import { Octahedron } from "../objects/background/octahedron.js";
import { BackgroundParticle } from "../objects/background/backgroundParticle.js";

import { OrbitalSphere } from "../objects/midfield/orbitalSphere.js";
import { Plane } from "../objects/midfield/plane.js";
import { Shape } from "../objects/midfield/shape.js";
import { TParametric } from "../objects/midfield/TParametric.js";

import { Ray } from "../objects/front/ray.js";
import { FrontRay } from "../objects/front/frontRay.js";
import { FrontalPlane } from "../objects/front/frontalPlane.js";
import { ConnectingLinesPool } from "../objects/front/connectingline.js";

import {
    DEFAULT_FOG_COLOR,
    DEFAULT_FOG_DENSITY,
    getRandomArbitrary,
    clamp
} from "../utils/util.js";

/**
 * Three curated neon wireframe palettes:
 *   0: 80s Synthwave (Electric Cyan / Hot Magenta / Deep Violet)
 *   1: Deep Blue     (Arctic Cyan / Cobalt / Royal Indigo)
 *   2: Code Red      (Laser Crimson / Molten Amber / Deep Ruby)
 */
const PALETTES = [
    {
        name: "80s",
        primary: new THREE.Color(0x22d3ee),
        accent: new THREE.Color(0xf43f9e),
        secondary: new THREE.Color(0x818cf8),
        floorBase: new THREE.Color(0x4c1d95),
        floorAccent: new THREE.Color(0x22d3ee),
        rimLight: new THREE.Color(0xf43f9e),
        fog: new THREE.Color(0x050412)
    },
    {
        name: "Deep Blue",
        primary: new THREE.Color(0x38bdf8),
        accent: new THREE.Color(0x818cf8),
        secondary: new THREE.Color(0x0ea5e9),
        floorBase: new THREE.Color(0x0c2461),
        floorAccent: new THREE.Color(0x38bdf8),
        rimLight: new THREE.Color(0x38bdf8),
        fog: new THREE.Color(0x030714)
    },
    {
        name: "Code Red",
        primary: new THREE.Color(0xf43f5e),
        accent: new THREE.Color(0xfbbf24),
        secondary: new THREE.Color(0xe11d48),
        floorBase: new THREE.Color(0x450a1a),
        floorAccent: new THREE.Color(0xf97316),
        rimLight: new THREE.Color(0xf43f5e),
        fog: new THREE.Color(0x0d0308)
    }
];

const MAIN_SHAPES = ["sphere", "torusKnot", "pyramid", "torus"];

/**
 * Toggleable scene object layers grouped into UI sections.
 */
export const SCENE_LAYERS = [
    {
        section: "Core",
        items: [
            { key: "mainSculpture", label: "Central Sculpture", minimal: true },
            { key: "floor", label: "Wireframe Floor", minimal: true },
            { key: "fftLines", label: "Background Panoramic EQ", minimal: true },
            { key: "upperRibbon", label: "Upper EQ Ribbon", minimal: false },
            { key: "lowerRibbon", label: "Lower EQ Ribbon", minimal: false },
            { key: "stars", label: "Starfield", minimal: true }
        ]
    },
    {
        section: "Midfield",
        items: [
            { key: "orbitalSpheres", label: "Orbiting Planetoids", minimal: false },
            { key: "spiralParticles", label: "Spiral Nodes", minimal: false },
            { key: "octahedrons", label: "Flying Octahedrons", minimal: false },
            { key: "planes", label: "Floating Monoliths", minimal: false },
            { key: "constellations", label: "Constellation Network", minimal: false },
            { key: "parametrics", label: "Parametric Surfaces", minimal: false },
            { key: "circleWaves", label: "3D Circle Waves", minimal: false }
        ]
    },
    {
        section: "Particles & Beams",
        items: [
            { key: "backgroundParticles", label: "Background Particles", minimal: false },
            { key: "continuousParticles", label: "Fast Burst Particles", minimal: false },
            { key: "skyRays", label: "Sky Rays", minimal: false },
            { key: "fastRays", label: "Fast Rays", minimal: false },
            { key: "frontalRays", label: "Frontal Rays", minimal: false },
            { key: "strobe", label: "Strobe Flash", minimal: false }
        ]
    }
];

export class Scene {
    constructor(renderer, width, height, audioHandler, audioProcessor) {
        this.renderer = renderer;
        this.audioHandler = audioHandler;
        this.audioProcessor = audioProcessor;

        this.clock = new THREE.Clock();
        this.elapsed = 0;

        this.currentColorMode = 0;
        this.bloomEnabled = true;
        this.shouldAnimate = false;
        this.animateCameraEnabled = false;
        this.shapeMode = "auto";
        this.currentShapeIndex = 0;

        // Core Three.js scene + atmospheric exponential fog
        this.scene = new THREE.Scene();
        this.scene.background = DEFAULT_FOG_COLOR.clone();
        this.scene.fog = new THREE.FogExp2(DEFAULT_FOG_COLOR.getHex(), DEFAULT_FOG_DENSITY);

        // Closer camera with wider FOV for dramatic 3D perspective depth
        this.camera = new THREE.PerspectiveCamera(54, width / height, 10, 25000);
        this.camera.position.set(0, 90, 760);
        this.camera.lookAt(0, 0, -120);

        // Interactive OrbitControls
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.target.set(0, 0, -120);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.06;
        this.controls.minDistance = 260;
        this.controls.maxDistance = 2800;
        this.controls.maxPolarAngle = Math.PI * 0.62;
        this.controls.update();

        // Post-processing pipeline with tasteful UnrealBloomPass
        this.composer = new EffectComposer(this.renderer);
        this.renderPass = new RenderPass(this.scene, this.camera);
        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(width, height),
            0.52, // strength
            0.42, // radius
            0.34  // threshold
        );
        this.outputPass = new OutputPass();

        this.composer.addPass(this.renderPass);
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(this.outputPass);

        // Performance Stats overlay (bottom-right corner)
        this.stats = new Stats();
        this.stats.showPanel(0);
        this.stats.dom.style.opacity = "0.7";
        this.stats.dom.style.zIndex = "25";
        this.stats.dom.style.top = "auto";
        this.stats.dom.style.left = "auto";
        this.stats.dom.style.bottom = "16px";
        this.stats.dom.style.right = "16px";
        document.body.appendChild(this.stats.dom);

        // Reusable scratch colors (zero per-frame Color allocations)
        this._tmpColorA = new THREE.Color();
        this._tmpColorB = new THREE.Color();

        // Two tiny 256x1 GPU DataTextures (512 bytes total/frame) replacing ~13,000+ CPU vertex loops
        this._fftTexSize = 256;
        this._bassFftFloat = new Float32Array(this._fftTexSize);
        this._bassFftBytes = new Uint8Array(this._fftTexSize);
        this.bassFftTexture = this._create1dFftTexture(this._bassFftBytes);

        this._fullFftFloat = new Float32Array(this._fftTexSize);
        this._fullFftBytes = new Uint8Array(this._fftTexSize);
        this.fullFftTexture = this._create1dFftTexture(this._fullFftBytes);

        // Scene object collections
        this.currentMainObjects = [];
        this.lineObjects = [];
        this.fftLines = null;
        this.floor = null;
        this.frontalPlane = null;
        this.connectingLinesPool = null;

        this.spiralParticles = [];
        this.orbitalSpheres = [];
        this.skyRays = [];
        this.fastRays = [];
        this.octahedrons = [];
        this.planes = [];
        this.constellationPoints = [];
        this.stars = [];
        this.backgroundParticles = [];
        this.frontalRays = [];
        this.continuousParticles = [];
        this.parametrics = [];
        this.circleWaves = [];

        // Level Memory Loop (clean rolling ring buffer + active level flags)
        this.currentLevel = 0;
        this.levelFlags = new Array(12).fill(false);
        this.levelHistory = new Uint8Array(1000);
        this.levelHistoryLength = 0;
        this.levelHistoryHead = 0;

        this.skyRaysActive = false;
        this.fastRaysActive = false;
        this.stroboActive = false;
        this.shootContinuousActive = false;

        this.mainObjectTimer = null;
        this._cameraAngle = 0;
        this._circleT = 0;
        this._floorGain = 0;
        this._tdPosY = 650;
        this._skyRayZ = -900;

        // Dedicated THREE.Group container per visual layer for instant independent toggling
        this.layerGroups = {};
        this.layerEnabled = {};
        for (const groupDef of SCENE_LAYERS) {
            for (const item of groupDef.items) {
                const g = new THREE.Group();
                g.name = `layer_${item.key}`;
                this.scene.add(g);
                this.layerGroups[item.key] = g;
                this.layerEnabled[item.key] = true;
            }
        }

        // Lighting & persistent base environment
        this._setupLights();
        this._setupBaseEnvironment();
        this.setCurrentMode(0);
    }

    _create1dFftTexture(byteArray) {
        const tex = new THREE.DataTexture(
            byteArray,
            byteArray.length,
            1,
            THREE.RedFormat,
            THREE.UnsignedByteType
        );
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.unpackAlignment = 1;
        tex.needsUpdate = true;
        return tex;
    }

    /**
     * Uploads smoothed bass & full-spectrum FFT curves once per frame into tiny 256-byte GPU textures.
     */
    _updateFftTextures() {
        const ap = this.audioProcessor;
        const n = this._fftTexSize;
        const inv = 1 / (n - 1);

        for (let i = 0; i < n; i++) {
            const t = i * inv;

            // Bass-focused asymmetric attack/release curve for the central 3D sculpture
            const bassTarget = Math.min(1.0, ap.sampleBassSpectrum(t) * 1.05);
            const bassAlpha = bassTarget > this._bassFftFloat[i] ? 0.56 : 0.23;
            this._bassFftFloat[i] += (bassTarget - this._bassFftFloat[i]) * bassAlpha;
            this._bassFftBytes[i] = Math.round(clamp(this._bassFftFloat[i], 0, 1) * 255);

            // Full-spectrum smooth curve for EQ ribbons & 3D circle waves
            const fullTarget = ap.sampleSpectrum(t);
            this._fullFftFloat[i] += (fullTarget - this._fullFftFloat[i]) * 0.35;
            this._fullFftBytes[i] = Math.round(clamp(this._fullFftFloat[i], 0, 1) * 255);
        }

        this.bassFftTexture.needsUpdate = true;
        this.fullFftTexture.needsUpdate = true;
    }

    setLayerEnabled(key, enabled) {
        if (!(key in this.layerGroups)) return;
        const next = Boolean(enabled);
        this.layerEnabled[key] = next;
        this.layerGroups[key].visible = next;
    }

    setAllLayers(mode) {
        for (const groupDef of SCENE_LAYERS) {
            for (const item of groupDef.items) {
                const next = mode === "all" ? true : mode === "minimal" ? item.minimal : false;
                this.setLayerEnabled(item.key, next);
            }
        }
        return this.getLayerStates();
    }

    getLayerStates() {
        return { ...this.layerEnabled };
    }

    _setupLights() {
        // Hemisphere light: cool sky tint, deep dark ground (no flat 100% white AmbientLight!)
        this.hemiLight = new THREE.HemisphereLight(0x88b4ff, 0x0b0518, 0.55);
        this.scene.add(this.hemiLight);

        // Front-top-right key directional light facing the camera side of meshes
        this.keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
        this.keyLight.position.set(450, 620, 850);
        this.scene.add(this.keyLight);

        // Cool back-left fill light for 3D edge separation
        this.fillLight = new THREE.DirectionalLight(0x60a5fa, 0.85);
        this.fillLight.position.set(-600, -180, -450);
        this.scene.add(this.fillLight);

        // Audio-reactive core rim point light behind the central sculpture (decay=0 for large scene scale)
        this.rimLight = new THREE.PointLight(0xf43f9e, 2.2, 2600, 0);
        this.rimLight.position.set(0, -40, -340);
        this.scene.add(this.rimLight);
    }

    _setupBaseEnvironment() {
        // Synthwave wireframe floor
        this.floor = new Floor();
        this.floor.mesh.position.set(0, -280, -1200);
        this.layerGroups.floor.add(this.floor.mesh);

        // Ambient 3D geometric starfield right from the start
        this._spawnInitialStars(140);

        // Lightweight strobe overlay (invisible unless peak level triggers)
        this.frontalPlane = new FrontalPlane();
        this.frontalPlane.mesh.position.set(0, 0, 500);
        this.layerGroups.strobe.add(this.frontalPlane.mesh);

        // Pooled constellation connecting lines
        this.connectingLinesPool = new ConnectingLinesPool(220);
        this.layerGroups.constellations.add(this.connectingLinesPool.mesh);
    }

    _spawnInitialStars(count) {
        const pal = PALETTES[this.currentColorMode];
        for (let i = 0; i < count; i++) {
            const radius = getRandomArbitrary(8, 26);
            const star = new Star(radius);
            star.material.color.copy(pal.primary);
            star.material.emissive.copy(pal.secondary);
            star.mesh.position.set(
                getRandomArbitrary(-4200, 4200),
                getRandomArbitrary(-600, 2200),
                getRandomArbitrary(-4200, -900)
            );
            this.layerGroups.stars.add(star.mesh);
            this.stars.push({
                object: star,
                glow: Math.random() > 0.5,
                speed: getRandomArbitrary(0.004, 0.014)
            });
        }
    }

    /**
     * Initialize primary audio-reactive elements (central 3D sculpture, FFT arc, top/bottom wave ribbons).
     */
    initializeVisualizerObjects() {
        this._clearMainObjects();
        this._spawnMainShape(this.shapeMode === "auto" ? MAIN_SHAPES[0] : this.shapeMode);
        this.currentShapeIndex = 0;

        if (!this.fftLines) {
            this.fftLines = new FftLines(220);
            this.layerGroups.fftLines.add(this.fftLines.mesh);
            this._applyPaletteToFft();
        }

        if (this.lineObjects.length === 0) {
            const topLine = new Line(this.fullFftTexture);
            topLine.mesh.name = "line1";
            topLine.mesh.position.set(0, 390, -280);
            topLine.mesh.rotation.x = 0.22;
            topLine.dual.setPhaseOffset(0.0);
            this.layerGroups.upperRibbon.add(topLine.mesh);

            const bottomLine = new Line(this.fullFftTexture);
            bottomLine.mesh.name = "line2";
            bottomLine.mesh.position.set(0, -220, -280);
            bottomLine.mesh.rotation.x = Math.PI - 0.18;
            bottomLine.dual.setPhaseOffset(0.25);
            this.layerGroups.lowerRibbon.add(bottomLine.mesh);

            this.lineObjects.push(topLine, bottomLine);
        }
    }

    _clearMainObjects() {
        for (const obj of this.currentMainObjects) {
            obj.mesh.removeFromParent();
            obj.dispose();
        }
        this.currentMainObjects = [];
    }

    _spawnMainShape(shapeKey) {
        this._clearMainObjects();

        switch (shapeKey) {
            case "torusKnot": {
                const obj = new TorusKnot(this.bassFftTexture);
                obj.mesh.position.set(0, 10, -140);
                this.layerGroups.mainSculpture.add(obj.mesh);
                this.currentMainObjects.push(obj);
                break;
            }
            case "pyramid": {
                const offsets = [-250, 0, 250];
                offsets.forEach((x, idx) => {
                    const p = new Pyramid(this.bassFftTexture);
                    p.mesh.position.set(x, 0, -160);
                    p.dual.setPhaseOffset(idx * 0.12);
                    this.layerGroups.mainSculpture.add(p.mesh);
                    this.currentMainObjects.push(p);
                });
                break;
            }
            case "torus": {
                const obj = new Torus(this.bassFftTexture);
                obj.mesh.position.set(0, 10, -140);
                this.layerGroups.mainSculpture.add(obj.mesh);
                this.currentMainObjects.push(obj);
                break;
            }
            case "sphere":
            default: {
                const obj = new SphereMain(this.bassFftTexture);
                obj.mesh.position.set(0, 10, -140);
                this.layerGroups.mainSculpture.add(obj.mesh);
                this.currentMainObjects.push(obj);
                break;
            }
        }
    }

    setShapeMode(mode) {
        this.shapeMode = mode;
        if (this.shouldAnimate || this.currentMainObjects.length > 0) {
            if (mode === "auto") {
                this._spawnMainShape(MAIN_SHAPES[this.currentShapeIndex % MAIN_SHAPES.length]);
            } else {
                this._spawnMainShape(mode);
            }
        }
    }

    setCurrentMode(modeIndex) {
        this.currentColorMode = clamp(modeIndex, 0, PALETTES.length - 1);
        const pal = PALETTES[this.currentColorMode];

        this.scene.background.copy(pal.fog);
        this.scene.fog.color.copy(pal.fog);
        this.rimLight.color.copy(pal.rimLight);

        if (this.floor) {
            this.floor.dual.setColors(pal.floorBase, pal.floorAccent);
            this.floor.dual.coreMaterial.uniforms.uFogColor.value.copy(pal.fog);
            this.floor.dual.wireMaterial.uniforms.uFogColor.value.copy(pal.fog);
        }

        this._applyPaletteToFft();
    }

    _applyPaletteToFft() {
        if (!this.fftLines) return;
        const pal = PALETTES[this.currentColorMode];
        this.fftLines.setPalette(pal.floorBase, pal.primary, pal.accent);
    }

    setBloomEnabled(enabled) {
        this.bloomEnabled = Boolean(enabled);
    }

    activateCameraAnimation() {
        this.animateCameraEnabled = true;
    }

    deactivateCameraAnimation() {
        this.animateCameraEnabled = false;
    }

    activateAnimation() {
        this.shouldAnimate = true;

        if (this.mainObjectTimer) {
            clearInterval(this.mainObjectTimer);
            this.mainObjectTimer = null;
        }

        const duration = Math.max(40, this.audioHandler.getSongLength());
        const cycleMs = clamp(Math.round((duration / 12) * 1000), 10000, 22000);

        this.mainObjectTimer = setInterval(() => {
            if (!this.shouldAnimate || this.shapeMode !== "auto") return;
            if (this.currentLevel > 0) {
                this.currentShapeIndex = (this.currentShapeIndex + 1) % MAIN_SHAPES.length;
                this._spawnMainShape(MAIN_SHAPES[this.currentShapeIndex]);
            }
        }, cycleMs);
    }

    deactivateAnimation() {
        this.shouldAnimate = false;
        if (this.mainObjectTimer) {
            clearInterval(this.mainObjectTimer);
            this.mainObjectTimer = null;
        }
    }

    resize(width, height) {
        if (width <= 0 || height <= 0) return;
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
        this.composer.setSize(width, height);
        this.bloomPass.setSize(width, height);
    }

    /**
     * Main requestAnimationFrame loop.
     */
    startRenderLoop() {
        const tick = () => {
            requestAnimationFrame(tick);
            this.stats.begin();

            const dt = Math.min(this.clock.getDelta(), 0.05);
            this.elapsed += dt;

            if (this.shouldAnimate) {
                this._updateVisualizer(dt);
            } else {
                this._updateIdlePreview(dt);
            }

            if (!this.animateCameraEnabled) {
                this.controls.update();
            }

            if (this.bloomEnabled) {
                this.composer.render();
            } else {
                this.renderer.render(this.scene, this.camera);
            }

            this.stats.end();
        };

        requestAnimationFrame(tick);
    }

    /**
     * Gentle breathing idle background behind the welcome overlay.
     */
    _updateIdlePreview(dt) {
        const pal = PALETTES[this.currentColorMode];
        if (this.floor) {
            this.floor.dual.setTime(this.elapsed * 0.8);
            this.floor.dual.setAmplitude(70);
            this.floor.dual.setColors(pal.floorBase, pal.floorAccent);
            this.floor.mesh.rotation.y += dt * 0.03;
        }
        this._animateStars(dt, 0.15);
    }

    /**
     * Core per-frame audio-reactive update pipeline.
     */
    _updateVisualizer(dt) {
        // 1. Single-pass FFT & beat extraction + 256-byte GPU FFT texture uploads
        this.audioProcessor.update();
        this._updateFftTextures();
        const avg = this.audioProcessor.smoothedAverage;
        const kick = this.audioProcessor.kickIntensity;
        const bands = this.audioProcessor.bands;
        const pal = PALETTES[this.currentColorMode];

        // 2. Dynamic rim light & bloom kick pulse
        this.rimLight.intensity = 1.8 + avg * 2.4 + kick * 1.8;
        this.bloomPass.strength = 0.44 + avg * 0.28 + kick * 0.22;

        // 3. Level Memory Loop (quantize, latch, rolling history)
        this._updateLevel(avg);
        this._processLevelTriggers(avg);

        // 4. Camera choreography
        if (this.animateCameraEnabled) {
            this._animateCamera(dt, avg, kick);
        }

        // 5. Primary displaced wireframe sculptures & ribbons
        if (this.layerEnabled.mainSculpture) {
            this._animateMainObjects(dt, avg, kick, bands, pal);
        }
        this._animateRibbons(avg, pal);

        // 6. Environment (floor, panoramic FFT arc, starfield)
        if (this.layerEnabled.floor) {
            this._animateFloor(dt, avg, pal);
        }
        if (this.fftLines && this.layerEnabled.fftLines) {
            this.fftLines.updateFromAudio(this.audioProcessor);
        }
        if (this.layerEnabled.stars) {
            this._animateStars(dt, avg);
        }

        // 7. Midfield & foreground 3D wireframe layers
        if (this.layerEnabled.spiralParticles) this._animateSpiralParticles(dt, avg, pal);
        if (this.layerEnabled.orbitalSpheres) this._animateOrbitSpheres(dt, avg, pal);
        if (this.layerEnabled.octahedrons) this._animateOctahedrons(dt, avg, pal);
        if (this.layerEnabled.planes) this._animatePlanes(dt, avg, pal);
        if (this.layerEnabled.constellations) this._animateConstellationPoints(dt, avg, pal);
        if (this.layerEnabled.backgroundParticles) this._animateBackgroundParticles(dt, avg, pal);
        if (this.layerEnabled.continuousParticles) this._animateContinuousParticles(dt, avg, pal);
        if (this.layerEnabled.parametrics) this._animateParametrics(dt, avg, pal);
        if (this.layerEnabled.circleWaves) this._animateCircleWaves(dt, avg, kick, pal);
        this._animateRays(dt, avg, pal);
        if (this.layerEnabled.frontalRays) this._animateFrontalRays(dt, avg, pal);
        if (this.layerEnabled.strobe) this._animateStrobe(avg, kick, bands);

        // 8. Clean GPU-disposing garbage collection (reverse-looped)
        this._cleanupOutOfBounds();
    }

    // -------------------------------------------------------------------------
    // LEVEL MEMORY LOOP (fixed ring buffer + proper flag transitions)
    // -------------------------------------------------------------------------

    _updateLevel(avg) {
        const thresholds = [0.06, 0.13, 0.20, 0.27, 0.34, 0.41, 0.48, 0.55, 0.63, 0.72, 0.82];
        let lvl = 0;
        for (let i = 0; i < thresholds.length; i++) {
            if (avg >= thresholds[i]) {
                lvl = i + 1;
            }
        }
        this.currentLevel = lvl; // guaranteed 0..11

        // Record into true fixed-size 1000-frame ring buffer
        this.levelHistory[this.levelHistoryHead] = lvl;
        this.levelHistoryHead = (this.levelHistoryHead + 1) % this.levelHistory.length;
        if (this.levelHistoryLength < this.levelHistory.length) {
            this.levelHistoryLength++;
        }
    }

    _checkForPeaks(peakLevel, historySize = 400) {
        const countToCheck = Math.min(historySize, this.levelHistoryLength);
        const cap = this.levelHistory.length;
        let matches = 0;
        for (let i = 0; i < countToCheck; i++) {
            const idx = (this.levelHistoryHead - 1 - i + cap) % cap;
            if (this.levelHistory[idx] === peakLevel) {
                matches++;
            }
        }
        return matches;
    }

    _processLevelTriggers(avg) {
        const lvl = this.currentLevel;
        const f = this.levelFlags;

        // Clean active-band latching: nearby levels stay active while distant ones cleanly clear
        for (let i = 0; i < 12; i++) {
            if (Math.abs(i - lvl) > 3) {
                f[i] = false;
            }
        }
        f[lvl] = true;

        switch (lvl) {
            case 0:
            case 1:
                this.skyRaysActive = false;
                this.fastRaysActive = false;
                this.stroboActive = false;
                this.shootContinuousActive = false;
                this._createOrbitSphere();
                break;

            case 2:
                this._createOctahedron();
                this._createOrbitSphere();
                break;

            case 3:
                this.skyRaysActive = true;
                this.stroboActive = false;
                this._createBackgroundParticle();
                this._createSkyRays();
                this._createParametric();
                break;

            case 4:
                this.fastRaysActive = false;
                this._deleteCircleWaves();
                this._createSpiralParticle();
                this._createConstellationPoint();
                break;

            case 5:
                this.skyRaysActive = false;
                this._createPlane();
                this._createParametric();
                break;

            case 6:
                this._createConstellationPoint();
                this._createPlane();
                break;

            case 7:
                this.stroboActive = false;
                this.shootContinuousActive = false;
                this._createCircleWave();
                this._createFrontalRays();
                break;

            case 8:
                this.fastRaysActive = true;
                this.shootContinuousActive = true;
                this._createFastRay();
                this._createCircleWave();
                break;

            case 9:
            case 10:
            case 11:
                this.stroboActive = true;
                this.shootContinuousActive = true;
                this._createFastRay();
                this._createCircleWave();
                break;
        }

        // Clean up rays when deactivated
        if (!this.skyRaysActive && this.skyRays.length > 0) {
            this._disposeList(this.skyRays, (item) => item.mesh);
            this._skyRayZ = -900;
        }
        if (!this.fastRaysActive && this.fastRays.length > 0) {
            this._disposeList(this.fastRays, (item) => item.object.mesh);
        }
    }

    // -------------------------------------------------------------------------
    // COLOR & AUDIO SHADER DISPLACEMENT
    // -------------------------------------------------------------------------

    _computeDynamicColors(avg, pal) {
        const intensity = clamp(0.45 + avg * 1.15, 0.35, 1.35);
        const shift = clamp(this.currentLevel / 11, 0, 1);

        this._tmpColorA.copy(pal.primary).lerp(pal.secondary, shift * 0.5).multiplyScalar(intensity);
        this._tmpColorB.copy(pal.accent).lerp(pal.primary, (1 - shift) * 0.25).multiplyScalar(intensity * 1.15);
    }

    // -------------------------------------------------------------------------
    // MAIN SCULPTURES, RIBBONS, FLOOR (GPU-displaced via uFftTex, zero CPU vertex loops)
    // -------------------------------------------------------------------------

    _animateMainObjects(dt, avg, kick, bands, pal) {
        this._computeDynamicColors(avg, pal);

        // Nonlinear sub-bass + bass drive: calm on pure highs, explosive on low-end hits
        const rawBass = clamp(bands.subbass * 0.62 + bands.bass * 0.38, 0, 1);
        const bassDrive = Math.pow(rawBass, 1.55);

        for (let i = 0; i < this.currentMainObjects.length; i++) {
            const obj = this.currentMainObjects[i];
            const mesh = obj.mesh;

            // Calm drift on highs, punchy rotational pulse on bass & kicks
            const spin = 0.2 + avg * 0.3 + bassDrive * 1.35 + kick * 1.5;
            mesh.rotation.y += dt * spin * (i % 2 === 0 ? 1 : -1);
            mesh.rotation.x += dt * (0.1 + bassDrive * 0.68 + kick * 0.55);
            mesh.rotation.z += dt * (0.06 + bassDrive * 0.45 + kick * 0.38);

            // Punchy asymmetric scale hit on bass/kicks
            const targetScale = 0.95 + bassDrive * 0.44 + kick * 0.28;
            const currentS = mesh.scale.x;
            const scaleSmooth = targetScale > currentS ? 0.38 : 0.14;
            const nextS = currentS + (targetScale - currentS) * scaleSmooth;
            mesh.scale.setScalar(nextS);

            obj.dual.setTime(this.elapsed);
            obj.dual.setAmplitude(14 + bassDrive * 95 + kick * 52);
            obj.dual.setKick(kick);
            obj.dual.setColors(this._tmpColorA, this._tmpColorB);
            obj.dual.setFogColor(pal.fog);
        }
    }

    _animateRibbons(avg, pal) {
        if (!this.layerEnabled.upperRibbon && !this.layerEnabled.lowerRibbon) return;
        this._computeDynamicColors(avg, pal);

        for (let i = 0; i < this.lineObjects.length; i++) {
            const enabled = i === 0 ? this.layerEnabled.upperRibbon : this.layerEnabled.lowerRibbon;
            if (!enabled) continue;
            const line = this.lineObjects[i];
            line.dual.setTime(this.elapsed * (i === 0 ? 1.0 : -1.0));
            line.dual.setAmplitude(55 + avg * 145);
            line.dual.setColors(this._tmpColorA, this._tmpColorB);
            line.dual.setFogColor(pal.fog);
        }
    }

    _animateFloor(dt, avg, pal) {
        if (!this.floor) return;

        // Smooth overall-gain swell only (no per-bin high-frequency FFT jitter)
        this._floorGain += (avg - this._floorGain) * 0.12;

        this.floor.dual.setTime(this.elapsed);
        this.floor.dual.setAmplitude(26 + this._floorGain * 145);
        this.floor.dual.setColors(pal.floorBase, pal.floorAccent);

        // Gentle terrain rotation modulated by level & overall gain
        const dir = this.levelFlags[3] || this.levelFlags[4] || this.levelFlags[5] ? -1 : 1;
        this.floor.mesh.rotation.y += dt * (0.018 + this._floorGain * 0.06) * dir;
    }

    // -------------------------------------------------------------------------
    // SECONDARY 3D WIREFRAME LAYERS
    // -------------------------------------------------------------------------

    _animateStars(dt, avg) {
        for (const s of this.stars) {
            s.object.mesh.rotation.y += dt * 0.35;
            s.object.mesh.rotation.x += dt * 0.2;

            if (s.glow) {
                s.object.material.opacity += s.speed;
                if (s.object.material.opacity > 0.75) s.glow = false;
            } else {
                s.object.material.opacity -= s.speed;
                if (s.object.material.opacity < 0.15) s.glow = true;
            }
            s.object.material.emissiveIntensity = 0.6 + avg * 1.2;
        }
    }

    _createSpiralParticle() {
        if (!this.layerEnabled.spiralParticles || this.spiralParticles.length >= 120) return;

        const node = new Shape();
        const angle = this.spiralParticles.length * 0.35;
        const radius = 190 + this.spiralParticles.length * 1.4;
        const y = -320 + this.spiralParticles.length * 5.2;

        node.mesh.position.set(radius * Math.cos(angle), y, radius * Math.sin(angle) - 140);
        this.layerGroups.spiralParticles.add(node.mesh);

        this.spiralParticles.push({
            object: node,
            angle,
            radius,
            y,
            direction: 1
        });
    }

    _animateSpiralParticles(dt, avg, pal) {
        if (this.spiralParticles.length === 0) return;

        const shoot = this.levelFlags[8] || this.levelFlags[9];
        for (const p of this.spiralParticles) {
            const m = p.object.mesh;
            m.rotation.x += dt * 1.6;
            m.rotation.y += dt * 1.2;
            p.object.material.color.copy(pal.primary);
            p.object.material.emissive.copy(shoot ? pal.accent : pal.secondary);
            p.object.material.emissiveIntensity = 0.6 + avg * 1.4;

            if (!shoot) {
                p.angle += dt * (1.2 + avg * 2.4);
                p.y += dt * 80 * p.direction;
                if (p.y > 380) p.direction = -1;
                if (p.y < -260) p.direction = 1;

                const r = p.radius * (0.88 + avg * 0.32);
                m.position.set(r * Math.cos(p.angle), p.y, r * Math.sin(p.angle) - 140);
            } else {
                m.position.x += getRandomArbitrary(-18, 18) * avg;
                m.position.y += getRandomArbitrary(-12, 18) * avg;
                m.position.z += dt * (520 + avg * 900);
            }
        }
    }

    _createOrbitSphere() {
        if (!this.layerEnabled.orbitalSpheres || this.orbitalSpheres.length >= 8) return;
        if (this.levelHistoryLength % 35 !== 0) return;

        const pal = PALETTES[this.currentColorMode];
        const radius = getRandomArbitrary(12, 24);
        const orb = new OrbitalSphere(radius, pal.primary.getHex(), 0.85);
        const orbitRadius = 210 + this.orbitalSpheres.length * 46;
        const speed = getRandomArbitrary(0.4, 1.1) * (this.orbitalSpheres.length % 2 === 0 ? 1 : -1);
        const tilt = getRandomArbitrary(-0.45, 0.45);
        const angle = Math.random() * Math.PI * 2;

        orb.mesh.position.set(
            orbitRadius * Math.cos(angle),
            Math.sin(angle) * orbitRadius * tilt,
            orbitRadius * Math.sin(angle) - 140
        );
        this.layerGroups.orbitalSpheres.add(orb.mesh);

        this.orbitalSpheres.push({
            object: orb,
            orbitRadius,
            angle,
            speed,
            tilt
        });
    }

    _animateOrbitSpheres(dt, avg, pal) {
        if (this.orbitalSpheres.length === 0) return;

        const fading = this.levelFlags[5] || this.levelFlags[6];
        for (let i = this.orbitalSpheres.length - 1; i >= 0; i--) {
            const o = this.orbitalSpheres[i];
            o.angle += dt * o.speed * (0.7 + avg * 1.5);

            const m = o.object.mesh;
            m.position.set(
                o.orbitRadius * Math.cos(o.angle),
                Math.sin(o.angle * 1.5) * o.orbitRadius * o.tilt,
                o.orbitRadius * Math.sin(o.angle) - 140
            );
            m.rotation.y += dt * 1.2;
            o.object.dual.wireMat.color.copy(pal.primary);
            o.object.dual.wireMat.emissive.copy(pal.accent);

            if (fading) {
                o.object.dual.wireMat.opacity -= dt * 0.45;
                o.object.dual.coreMat.opacity -= dt * 0.45;
                if (o.object.dual.wireMat.opacity <= 0.05) {
                    m.removeFromParent();
                    o.object.dispose();
                    this.orbitalSpheres.splice(i, 1);
                }
            }
        }
    }

    _createOctahedron() {
        if (!this.layerEnabled.octahedrons || this.octahedrons.length >= 24) return;
        if (this._checkForPeaks(2, 60) % 4 !== 0) return;

        const oct = new Octahedron(getRandomArbitrary(38, 72));
        this._tdPosY -= 160;
        if (this._tdPosY < -240) this._tdPosY = 720;

        oct.mesh.position.set(2400, this._tdPosY, getRandomArbitrary(-2600, -550));
        this.layerGroups.octahedrons.add(oct.mesh);
        this.octahedrons.push(oct);
    }

    _animateOctahedrons(dt, avg, pal) {
        for (const oct of this.octahedrons) {
            oct.mesh.position.x -= dt * (280 + avg * 650);
            oct.mesh.rotation.z += dt * (0.6 + avg * 2.0);
            oct.mesh.rotation.y += dt * 1.1;
            oct.dual.wireMat.color.copy(pal.primary);
            oct.dual.wireMat.emissive.copy(pal.secondary);
        }
    }

    _createPlane() {
        if (!this.layerEnabled.planes || this.planes.length >= 26) return;
        if (Math.random() > 0.25) return;

        const p = new Plane();
        const isLeft = this.planes.length % 2 === 0;
        const x = isLeft ? getRandomArbitrary(-1100, -460) : getRandomArbitrary(460, 1100);
        const y = getRandomArbitrary(-200, 300);
        const z = getRandomArbitrary(-1100, -260);

        p.mesh.position.set(x, y, z);
        p.mesh.rotation.set(
            getRandomArbitrary(-0.4, 0.4),
            isLeft ? 0.35 : -0.35,
            getRandomArbitrary(-0.25, 0.25)
        );
        this.layerGroups.planes.add(p.mesh);
        this.planes.push({ object: p, isLeft });
    }

    _animatePlanes(dt, avg, pal) {
        if (this.planes.length === 0) return;

        for (const item of this.planes) {
            const m = item.object.mesh;
            const drift = dt * (45 + avg * 180);
            // Keep monoliths framing the left/right flanks without drifting into the center camera lane
            if (Math.abs(m.position.x) > 340) {
                m.position.x += item.isLeft ? drift * 0.3 : -drift * 0.3;
            }
            m.position.y += drift * 0.7;
            m.position.z += drift * 0.45;
            m.rotation.y += dt * 0.25 * (item.isLeft ? 1 : -1);

            const s = 0.75 + avg * 0.75;
            m.scale.setScalar(s);

            // Fade cleanly well before reaching the camera at z = 760
            const zFade = m.position.z > 120 ? clamp(1 - (m.position.z - 120) / 240, 0, 1) : 1;
            item.object.dual.wireMat.color.copy(pal.primary);
            item.object.dual.wireMat.emissive.copy(this.levelFlags[7] ? pal.accent : pal.secondary);
            item.object.dual.wireMat.opacity = clamp(0.35 + avg * 0.65, 0.25, 0.95) * zFade;
            item.object.dual.coreMat.opacity = 0.85 * zFade;
        }
    }

    _createConstellationPoint() {
        if (!this.layerEnabled.constellations || this.constellationPoints.length >= 22) return;

        const node = new Shape();
        node.mesh.position.set(
            getRandomArbitrary(-680, 680),
            getRandomArbitrary(-220, 340),
            getRandomArbitrary(-360, 260)
        );
        this.layerGroups.constellations.add(node.mesh);

        this.constellationPoints.push({
            object: node,
            vx: getRandomArbitrary(-1, 1),
            vy: getRandomArbitrary(-1, 1),
            vz: getRandomArbitrary(-0.5, 0.5)
        });
    }

    _animateConstellationPoints(dt, avg, pal) {
        const active = this.levelFlags[3] || this.levelFlags[4] || this.levelFlags[5] || this.levelFlags[6];
        if (!active) {
            if (this.constellationPoints.length > 0) {
                this._disposeList(this.constellationPoints, (p) => p.object.mesh);
                this.connectingLinesPool.clear();
            }
            return;
        }

        const speed = 35 + avg * 140;
        for (let i = this.constellationPoints.length - 1; i >= 0; i--) {
            const p = this.constellationPoints[i];
            const m = p.object.mesh;
            m.position.x += p.vx * speed * dt;
            m.position.y += p.vy * speed * dt;
            m.position.z += p.vz * speed * dt;
            m.rotation.x += dt * 1.4;
            m.rotation.y += dt * 1.0;

            p.object.material.color.copy(pal.primary);
            p.object.material.emissive.copy(pal.accent);

            if (
                Math.abs(m.position.x) > 850 ||
                m.position.y < -260 ||
                m.position.y > 460 ||
                Math.abs(m.position.z) > 650
            ) {
                m.removeFromParent();
                p.object.dispose();
                this.constellationPoints.splice(i, 1);
            }
        }

        // Update pooled BufferGeometry lines in-place (zero allocations)
        this.connectingLinesPool.updateFromPoints(
            this.constellationPoints,
            260,
            pal.primary,
            pal.accent
        );
    }

    _createBackgroundParticle() {
        if (!this.layerEnabled.backgroundParticles || this.backgroundParticles.length >= 160) return;

        const part = new BackgroundParticle();
        part.mesh.position.set(
            getRandomArbitrary(-950, 950),
            getRandomArbitrary(-220, 420),
            getRandomArbitrary(-1600, -500)
        );
        this.layerGroups.backgroundParticles.add(part.mesh);
        this.backgroundParticles.push(part);
    }

    _animateBackgroundParticles(dt, avg, pal) {
        if (this.backgroundParticles.length === 0) return;

        const rushForward = this.levelFlags[6] || this.levelFlags[7];
        for (const part of this.backgroundParticles) {
            const m = part.mesh;
            m.rotation.x += dt * 1.8;
            m.rotation.y += dt * 1.5;
            m.position.x += getRandomArbitrary(-40, 40) * dt;
            m.position.y += getRandomArbitrary(-40, 40) * dt;

            if (rushForward) {
                m.position.z += dt * (450 + avg * 1100);
            } else {
                m.position.z += dt * (60 + avg * 160);
            }

            part.material.color.copy(pal.primary);
            part.material.emissive.copy(pal.secondary);
        }
    }

    _animateContinuousParticles(dt, avg, pal) {
        if (this.layerEnabled.continuousParticles && this.shootContinuousActive && this.continuousParticles.length < 110) {
            for (let k = 0; k < 6 && this.continuousParticles.length < 110; k++) {
                const p = new BackgroundParticle();
                p.material.color.copy(pal.accent);
                p.material.emissive.copy(pal.accent);
                p.mesh.position.set(
                    getRandomArbitrary(-850, 850),
                    getRandomArbitrary(-220, 420),
                    getRandomArbitrary(-1500, -650)
                );
                this.layerGroups.continuousParticles.add(p.mesh);
                this.continuousParticles.push(p);
            }
        }

        for (const p of this.continuousParticles) {
            p.mesh.position.z += dt * (620 + avg * 1400);
            p.mesh.rotation.z += dt * 3.0;
            p.material.color.copy(pal.accent);
            p.material.emissive.copy(pal.primary);
        }
    }

    _createParametric() {
        if (!this.layerEnabled.parametrics || this.parametrics.length >= 4) return;
        if (this._checkForPeaks(this.currentLevel, 120) % 24 !== 0) return;

        const spawnPair = [
            [getRandomArbitrary(-820, -440), getRandomArbitrary(-60, 220), getRandomArbitrary(-650, -280)],
            [getRandomArbitrary(440, 820), getRandomArbitrary(-60, 220), getRandomArbitrary(-650, -280)]
        ];

        const a = 5;
        const posFunc = (u0, v0, target) => {
            const u = 12 * u0 - 6;
            const v = 12 * v0 - 6;
            const denom = 1 + Math.cosh(u) * Math.cosh(v);
            const x = (Math.sinh(v) * Math.cos(a * u)) / denom;
            const y = (Math.sinh(v) * Math.sin(a * u)) / denom;
            const z = (Math.cosh(v) * Math.sinh(u)) / denom;
            target.set(x * 75, y * 75, z * 75);
        };

        for (const pos of spawnPair) {
            const obj = new TParametric(posFunc, 16);
            obj.mesh.position.set(pos[0], pos[1], pos[2]);
            obj.mesh.scale.setScalar(0.5);
            this.layerGroups.parametrics.add(obj.mesh);
            this.parametrics.push(obj);
        }
    }

    _animateParametrics(dt, avg, pal) {
        for (let i = this.parametrics.length - 1; i >= 0; i--) {
            const p = this.parametrics[i];
            const growth = dt * (0.25 + avg * 0.8);
            p.mesh.scale.addScalar(growth);
            p.mesh.rotation.x += dt * (0.5 + avg * 1.4);
            p.mesh.rotation.y += dt * (0.7 + avg * 1.2);
            p.mesh.position.y += dt * 18;

            p.dual.wireMat.color.copy(pal.secondary);
            p.dual.wireMat.emissive.copy(pal.accent);
            p.dual.wireMat.opacity -= dt * 0.22;
            p.dual.coreMat.opacity -= dt * 0.22;

            if (p.dual.wireMat.opacity <= 0.03) {
                p.mesh.removeFromParent();
                p.dispose();
                this.parametrics.splice(i, 1);
            }
        }
    }

    _createCircleWave() {
        if (!this.layerEnabled.circleWaves || this.circleWaves.length >= 6) return;
        if (Math.random() > 0.14) return;

        const phase = Math.random() * Math.PI * 2;
        const cw = new CircleWave(this.fullFftTexture);
        cw.dual.setPhaseOffset((phase * 0.1) % 1.0);
        const side = this.circleWaves.length % 2 === 0 ? -1 : 1;
        cw.mesh.position.set(
            side * getRandomArbitrary(220, 520),
            getRandomArbitrary(-80, 220),
            getRandomArbitrary(-360, 40)
        );
        cw.mesh.rotation.y = side * 0.45;
        this.layerGroups.circleWaves.add(cw.mesh);

        this.circleWaves.push({
            object: cw,
            side,
            phase
        });
    }

    _animateCircleWaves(dt, avg, kick, pal) {
        if (this.circleWaves.length === 0) return;

        this._circleT += dt * 1.4;
        this._computeDynamicColors(avg, pal);

        for (const item of this.circleWaves) {
            const cw = item.object;
            cw.mesh.rotation.y += dt * 0.8 * item.side;
            cw.mesh.rotation.x += dt * 0.45;
            cw.mesh.position.y += Math.sin(this._circleT + item.phase) * dt * 45;

            const s = 0.7 + avg * 0.65 + kick * 0.15;
            cw.mesh.scale.setScalar(s);

            cw.dual.setTime(this.elapsed);
            cw.dual.setAmplitude(18 + avg * 42);
            cw.dual.setColors(this._tmpColorA, this._tmpColorB);
            cw.dual.setFogColor(pal.fog);
        }
    }

    _deleteCircleWaves() {
        if (this.circleWaves.length === 0) return;
        this._disposeList(this.circleWaves, (item) => item.object.mesh);
    }

    _createSkyRays() {
        if (!this.layerEnabled.skyRays || this.skyRays.length >= 10) return;

        const rayL = new Ray();
        rayL.mesh.position.set(-220, 260, this._skyRayZ);
        rayL.mesh.rotation.y = 0.35;
        this.layerGroups.skyRays.add(rayL.mesh);
        this.skyRays.push(rayL);

        const rayR = new Ray();
        rayR.mesh.position.set(220, 260, this._skyRayZ);
        rayR.mesh.rotation.y = -0.35;
        this.layerGroups.skyRays.add(rayR.mesh);
        this.skyRays.push(rayR);

        this._skyRayZ += 120;
        if (this._skyRayZ > -100) this._skyRayZ = -900;
    }

    _createFastRay() {
        if (!this.layerEnabled.fastRays || this.fastRays.length >= 10) return;

        const ray = new Ray();
        ray.mesh.position.set(0, getRandomArbitrary(-60, 240), getRandomArbitrary(-400, 100));
        this.layerGroups.fastRays.add(ray.mesh);
        this.fastRays.push({
            object: ray,
            dir: Math.random() > 0.5 ? 1 : -1,
            speed: getRandomArbitrary(0.7, 1.8)
        });
    }

    _animateRays(dt, avg, pal) {
        if (this.skyRaysActive && this.layerEnabled.skyRays) {
            for (let i = 0; i < this.skyRays.length; i++) {
                const r = this.skyRays[i];
                r.mesh.rotation.y += dt * (i % 2 === 0 ? 0.35 : -0.35);
                r.mesh.position.y = 240 + Math.sin(this.elapsed * 1.5 + i) * 70;
                r.material.color.copy(pal.primary);
                r.material.opacity = clamp(0.18 + avg * 0.55, 0.1, 0.72);
            }
        }

        if (this.fastRaysActive && this.layerEnabled.fastRays) {
            for (const f of this.fastRays) {
                f.object.mesh.rotation.y += dt * f.speed * 2.2 * f.dir;
                f.object.mesh.rotation.z += dt * 0.4 * f.dir;
                f.object.material.color.copy(pal.accent);
                f.object.material.opacity = clamp(0.2 + avg * 0.65, 0.12, 0.8);
            }
        }
    }

    _createFrontalRays() {
        if (!this.layerEnabled.frontalRays || this.frontalRays.length >= 4) return;

        const idx = this.frontalRays.length / 2;
        const left = new FrontRay();
        left.mesh.position.set(-380 - idx * 140, 40, -100 - idx * 160);
        left.mesh.rotation.z = 0.75;
        this.layerGroups.frontalRays.add(left.mesh);
        this.frontalRays.push({ object: left, side: -1 });

        const right = new FrontRay();
        right.mesh.position.set(380 + idx * 140, 40, -100 - idx * 160);
        right.mesh.rotation.z = -0.75;
        this.layerGroups.frontalRays.add(right.mesh);
        this.frontalRays.push({ object: right, side: 1 });
    }

    _animateFrontalRays(dt, avg, pal) {
        const active = this.levelFlags[7] || this.levelFlags[8] || this.levelFlags[9];
        if (!active) {
            if (this.frontalRays.length > 0) {
                this._disposeList(this.frontalRays, (item) => item.object.mesh);
            }
            return;
        }

        for (const item of this.frontalRays) {
            item.object.mesh.rotation.z += dt * 0.9 * item.side * (0.5 + avg);
            item.object.material.color.copy(pal.accent);
            item.object.material.opacity = clamp(0.15 + avg * 0.55, 0.1, 0.7);
        }
    }

    _animateStrobe(avg, kick, bands) {
        if (!this.frontalPlane) return;
        if (this.stroboActive && kick > 0.55 && bands.bass > 0.55) {
            this.frontalPlane.material.opacity = clamp(kick * 0.18, 0, 0.18);
            this.frontalPlane.material.color.copy(PALETTES[this.currentColorMode].accent);
        } else {
            this.frontalPlane.material.opacity *= 0.78;
        }
    }

    // -------------------------------------------------------------------------
    // SMOOTH CINEMATIC CAMERA CHOREOGRAPHY
    // -------------------------------------------------------------------------

    _animateCamera(dt, avg, kick) {
        this._cameraAngle += dt * (0.22 + avg * 0.45);
        const radius = 740 - avg * 160 - kick * 45;
        const height = 95 + Math.sin(this._cameraAngle * 0.7) * 140;

        const targetX = Math.sin(this._cameraAngle) * radius;
        const targetZ = Math.cos(this._cameraAngle) * radius - 120;

        this.camera.position.x += (targetX - this.camera.position.x) * 0.04;
        this.camera.position.y += (height - this.camera.position.y) * 0.04;
        this.camera.position.z += (targetZ - this.camera.position.z) * 0.04;
        this.camera.lookAt(0, 0, -140);
    }

    // -------------------------------------------------------------------------
    // SAFE REVERSE-LOOP GARBAGE COLLECTION & FULL RESET
    // -------------------------------------------------------------------------

    _cleanupOutOfBounds() {
        for (let i = this.spiralParticles.length - 1; i >= 0; i--) {
            if (this.spiralParticles[i].object.mesh.position.z > 950) {
                this.spiralParticles[i].object.mesh.removeFromParent();
                this.spiralParticles[i].object.dispose();
                this.spiralParticles.splice(i, 1);
            }
        }

        for (let i = this.planes.length - 1; i >= 0; i--) {
            const pos = this.planes[i].object.mesh.position;
            if (pos.y > 680 || pos.z > 360) {
                this.planes[i].object.mesh.removeFromParent();
                this.planes[i].object.dispose();
                this.planes.splice(i, 1);
            }
        }

        for (let i = this.backgroundParticles.length - 1; i >= 0; i--) {
            if (this.backgroundParticles[i].mesh.position.z > 950) {
                this.backgroundParticles[i].mesh.removeFromParent();
                this.backgroundParticles[i].dispose();
                this.backgroundParticles.splice(i, 1);
            }
        }

        for (let i = this.continuousParticles.length - 1; i >= 0; i--) {
            if (this.continuousParticles[i].mesh.position.z > 950) {
                this.continuousParticles[i].mesh.removeFromParent();
                this.continuousParticles[i].dispose();
                this.continuousParticles.splice(i, 1);
            }
        }

        for (let i = this.octahedrons.length - 1; i >= 0; i--) {
            if (this.octahedrons[i].mesh.position.x < -2500) {
                this.octahedrons[i].mesh.removeFromParent();
                this.octahedrons[i].dispose();
                this.octahedrons.splice(i, 1);
            }
        }
    }

    _disposeList(list, getMeshFn) {
        for (let i = list.length - 1; i >= 0; i--) {
            const item = list[i];
            const mesh = getMeshFn(item);
            if (mesh) mesh.removeFromParent();
            if (item.dispose) item.dispose();
            else if (item.object && item.object.dispose) item.object.dispose();
        }
        list.length = 0;
    }

    clearCanvas() {
        this._clearMainObjects();
        this._disposeList(this.lineObjects, (l) => l.mesh);

        if (this.fftLines) {
            this.fftLines.mesh.removeFromParent();
            this.fftLines.dispose();
            this.fftLines = null;
        }

        this._disposeList(this.spiralParticles, (p) => p.object.mesh);
        this._disposeList(this.orbitalSpheres, (o) => o.object.mesh);
        this._disposeList(this.skyRays, (r) => r.mesh);
        this._disposeList(this.fastRays, (r) => r.object.mesh);
        this._disposeList(this.octahedrons, (o) => o.mesh);
        this._disposeList(this.planes, (p) => p.object.mesh);
        this._disposeList(this.constellationPoints, (p) => p.object.mesh);
        this._disposeList(this.backgroundParticles, (p) => p.mesh);
        this._disposeList(this.frontalRays, (r) => r.object.mesh);
        this._disposeList(this.continuousParticles, (p) => p.mesh);
        this._disposeList(this.parametrics, (p) => p.mesh);
        this._disposeList(this.circleWaves, (c) => c.object.mesh);

        if (this.connectingLinesPool) {
            this.connectingLinesPool.clear();
        }
        if (this.frontalPlane) {
            this.frontalPlane.material.opacity = 0;
        }

        this.levelFlags.fill(false);
        this.levelHistory.fill(0);
        this.levelHistoryLength = 0;
        this.levelHistoryHead = 0;
        this.currentLevel = 0;
        this.skyRaysActive = false;
        this.fastRaysActive = false;
        this.stroboActive = false;
        this.shootContinuousActive = false;

        // Reset camera cleanly
        this.camera.position.set(0, 90, 760);
        this.controls.target.set(0, 0, -120);
        this.controls.update();
    }
}

export default Scene;
