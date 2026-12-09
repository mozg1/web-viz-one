/**
 * ThreeJS Sound Visualizer — Modern ES Module Entry Point
 */
import * as THREE from "three";
import { loadShaders } from "./shaders.js";
import { audioHandler } from "./javascript/audioscript/mainAudioHandler.js";
import { AudioProcessor } from "./javascript/audioscript/audioProcessor.js";
import { Scene } from "./javascript/scene/scene.js";
import { MainController } from "./javascript/controllers/mainController.js";

async function init() {
    const container = document.getElementById("drawing_container");
    const statusText = document.getElementById("statusText");

    try {
        // Load all external .glsl vertex/fragment shaders before initializing WebGL objects
        await loadShaders();

        const width = window.innerWidth;
        const height = window.innerHeight;

        const renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: "high-performance"
        });
        const isMobile = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
        renderer.setSize(width, height);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;

        container.appendChild(renderer.domElement);

        const audioProcessor = new AudioProcessor(audioHandler);
        const scene = new Scene(renderer, width, height, audioHandler, audioProcessor);
        scene.startRenderLoop();

        new MainController(scene, audioHandler);

        window.addEventListener("resize", () => {
            scene.resize(window.innerWidth, window.innerHeight);
        });
    } catch (err) {
        console.error("Failed to initialize ThreeJS Sound Visualizer:", err);
        if (statusText) {
            statusText.textContent = `Initialization error: ${err.message}`;
            statusText.classList.remove("hidden");
        }
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}
