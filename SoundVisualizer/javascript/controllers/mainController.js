/**
 * Modern UI & Visualizer Controller (ES Module, zero jQuery dependency)
 */
import { SCENE_LAYERS } from "../scene/scene.js";

const SUPPORTED_EXTENSIONS = new Set(["mp3", "wav", "ogg", "flac", "m4a", "webm"]);
const MAX_AUDIO_FILE_BYTES = 50 * 1024 * 1024; // 50 MiB cap to protect browser memory

/**
 * Verifies actual binary magic-byte signatures so renamed/spoofed non-audio files
 * (e.g. scripts, executables, HTML, archives masked as .mp3) are rejected before decoding.
 */
function hasValidAudioSignature(arrayBuffer) {
    if (!arrayBuffer || arrayBuffer.byteLength < 12) return false;
    const b = new Uint8Array(arrayBuffer, 0, Math.min(32, arrayBuffer.byteLength));

    // MP3 with ID3v2 tag ("ID3")
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true;
    // Raw MP3 / MPEG ADTS frame sync (11 leading 1-bits: 0xFF 0xE0..0xFF, valid layer bits != 00)
    if (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0 && (b[1] & 0x06) !== 0x00) return true;
    // WAV ("RIFF....WAVE")
    if (
        b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x41 && b[10] === 0x56 && b[11] === 0x45
    ) return true;
    // OGG ("OggS")
    if (b[0] === 0x4F && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return true;
    // FLAC ("fLaC")
    if (b[0] === 0x66 && b[1] === 0x4C && b[2] === 0x61 && b[3] === 0x43) return true;
    // M4A / MP4 ISO Base Media ("....ftyp")
    if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return true;
    // WebM / Matroska EBML header (0x1A 0x45 0xDF 0xA3)
    if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return true;

    return false;
}

export class MainController {
    constructor(scene, audioHandler) {
        this.scene = scene;
        this.audioHandler = audioHandler;

        // DOM references
        this.overlay = document.getElementById("overlay");
        this.statusText = document.getElementById("statusText");
        this.inputChooser = document.getElementById("inputChooser");
        this.spinner = document.getElementById("spinner");
        this.controlsBar = document.getElementById("controls");

        this.dropZone = document.getElementById("dropTrack");
        this.fileInput = document.getElementById("trackFileInput");
        this.micBtn = document.getElementById("microphone");
        this.sampleBtn = document.getElementById("playDefault");

        this.playPauseBtn = document.getElementById("playAudio");
        this.controlsHideBtn = document.getElementById("controlsHideBtn");
        this.controlsShowBtn = document.getElementById("controlsShowBtn");
        this.muteBtn = document.getElementById("volumecontrol");
        this.volumeSlider = document.getElementById("volumeSlider");
        this.chooseInputBtn = document.getElementById("chooseInput");
        this.modeSelector = document.getElementById("modeSelector");
        this.shapeSelector = document.getElementById("shapeSelector");
        this.cameraCheckbox = document.getElementById("cameraanimation");
        this.bloomCheckbox = document.getElementById("bloomToggle");
        this.trackLabel = document.getElementById("trackLabel");

        this.layerDrawer = document.getElementById("layerDrawer");
        this.layerDrawerToggle = document.getElementById("layerDrawerToggle");
        this.layerListContainer = document.getElementById("layerListContainer");
        this.layersAllOnBtn = document.getElementById("layersAllOn");
        this.layersMinimalBtn = document.getElementById("layersMinimal");
        this.layersAllOffBtn = document.getElementById("layersAllOff");
        this._layerCheckboxes = new Map();

        this.eqDrawer = document.getElementById("eqDrawer");
        this.eqDrawerToggle = document.getElementById("eqDrawerToggle");
        this.eqResetBtn = document.getElementById("eqResetBtn");
        this.eqPresetBassBtn = document.getElementById("eqPresetBass");
        this.eqPresetNoBassBtn = document.getElementById("eqPresetNoBass");
        this.eqPresetVocalBtn = document.getElementById("eqPresetVocal");
        this.eqPresetBrightBtn = document.getElementById("eqPresetBright");
        this.eqBands = {
            low: {
                slider: document.getElementById("eqSliderLow"),
                val: document.getElementById("eqValLow"),
                kill: document.getElementById("eqKillLow")
            },
            mid: {
                slider: document.getElementById("eqSliderMid"),
                val: document.getElementById("eqValMid"),
                kill: document.getElementById("eqKillMid")
            },
            high: {
                slider: document.getElementById("eqSliderHigh"),
                val: document.getElementById("eqValHigh"),
                kill: document.getElementById("eqKillHigh")
            }
        };

        this._buildLayerDrawer();
        this._syncEqUi(this.audioHandler.getEqState());
        this._bindEvents();
        this._showReadyOverlay();
    }

    _formatDb(val) {
        const num = Number(val);
        const sign = num > 0 ? "+" : "";
        return `${sign}${num.toFixed(1)} dB`;
    }

    _syncEqUi(state) {
        for (const band of ["low", "mid", "high"]) {
            const ui = this.eqBands[band];
            if (!ui || !ui.slider) continue;
            const db = state.eq[band];
            const killed = Boolean(state.killed[band]);
            ui.slider.value = String(db);
            if (ui.val) {
                ui.val.textContent = killed ? "-∞ dB" : this._formatDb(db);
            }
            if (ui.kill) {
                ui.kill.classList.toggle("active", killed);
                ui.kill.setAttribute("aria-pressed", String(killed));
            }
            const container = ui.slider.closest(".eq-band");
            if (container) {
                container.classList.toggle("killed", killed);
            }
        }
    }

    _buildLayerDrawer() {
        if (!this.layerListContainer) return;
        const states = this.scene.getLayerStates();
        this.layerListContainer.innerHTML = "";
        this._layerCheckboxes.clear();

        for (const group of SCENE_LAYERS) {
            const sectionEl = document.createElement("div");
            sectionEl.className = "layer-section";

            const titleEl = document.createElement("div");
            titleEl.className = "layer-section-title";
            titleEl.textContent = group.section;
            sectionEl.appendChild(titleEl);

            for (const item of group.items) {
                const labelEl = document.createElement("label");
                labelEl.className = "layer-item";

                const cb = document.createElement("input");
                cb.type = "checkbox";
                cb.checked = states[item.key] !== false;
                cb.dataset.layerKey = item.key;
                cb.addEventListener("change", () => {
                    this.scene.setLayerEnabled(item.key, cb.checked);
                });

                const span = document.createElement("span");
                span.textContent = item.label;

                labelEl.appendChild(cb);
                labelEl.appendChild(span);
                sectionEl.appendChild(labelEl);
                this._layerCheckboxes.set(item.key, cb);
            }

            this.layerListContainer.appendChild(sectionEl);
        }
    }

    _syncLayerCheckboxes(states) {
        for (const [key, cb] of this._layerCheckboxes.entries()) {
            if (key in states) {
                cb.checked = Boolean(states[key]);
            }
        }
    }

    _setControlsCollapsed(collapsed) {
        this._controlsCollapsed = Boolean(collapsed);
        if (this.controlsBar) {
            this.controlsBar.classList.toggle("controls-collapsed", this._controlsCollapsed);
        }
        if (this.controlsShowBtn) {
            this.controlsShowBtn.classList.toggle("hidden", !this._controlsCollapsed);
        }
    }

    _showReadyOverlay() {
        this._setLoading(false);
        this.overlay.classList.remove("hidden");
        this.controlsBar.classList.add("hidden");
        this.controlsBar.classList.remove("controls-collapsed");
        this._controlsCollapsed = false;
        if (this.controlsShowBtn) {
            this.controlsShowBtn.classList.add("hidden");
        }
        if (this.layerDrawer) {
            this.layerDrawer.classList.add("hidden");
        }
        if (this.eqDrawer) {
            this.eqDrawer.classList.add("hidden");
        }
    }

    _setLoading(isLoading, message = "") {
        if (this.spinner) {
            this.spinner.classList.toggle("hidden", !isLoading);
        }
        if (this.statusText) {
            this.statusText.textContent = message;
            this.statusText.classList.toggle("hidden", !message);
        }
        if (this.inputChooser) {
            this.inputChooser.classList.toggle("disabled", isLoading);
        }
    }

    async _enterVisualizer(label, autoStart = true) {
        this._currentTrackName = label;
        this.overlay.classList.add("hidden");
        this.controlsBar.classList.remove("hidden");
        this._setControlsCollapsed(false);
        if (this.layerDrawer) {
            this.layerDrawer.classList.remove("hidden");
        }
        if (this.eqDrawer) {
            this.eqDrawer.classList.remove("hidden");
        }
        if (this.trackLabel) {
            this.trackLabel.textContent = label;
            this.trackLabel.title = label;
        }

        this.scene.initializeVisualizerObjects();

        if (autoStart) {
            await this._startPlayback();
        } else {
            this._updatePlayButton();
        }
    }

    async _startPlayback() {
        try {
            const ok = await this.audioHandler.play();
            if (ok) {
                this.scene.activateAnimation();
                if (this._currentTrackName && this.trackLabel) {
                    this.trackLabel.textContent = this._currentTrackName;
                    this.trackLabel.title = this._currentTrackName;
                }
            } else if (this.audioHandler.readyToPlay && !this.audioHandler.micAllowed) {
                // Track ready, but browser requires a direct tap/click/Space to start audio
                if (this.trackLabel) {
                    const msg = `${this._currentTrackName} — tap Play to start`;
                    this.trackLabel.textContent = msg;
                    this.trackLabel.title = msg;
                }
            }
        } catch (err) {
            console.error("Playback error:", err);
            if (this.trackLabel) {
                this.trackLabel.textContent = err.message || "Audio playback failed";
                this.trackLabel.title = this.trackLabel.textContent;
            }
        }
        this._updatePlayButton();
    }

    _pausePlayback() {
        this.audioHandler.pause();
        this.scene.deactivateAnimation();
        this._updatePlayButton();
    }

    _updatePlayButton() {
        if (!this.playPauseBtn) return;
        if (this.audioHandler.micAllowed) {
            this.playPauseBtn.textContent = "Live Mic";
            this.playPauseBtn.disabled = true;
            return;
        }
        this.playPauseBtn.disabled = false;
        this.playPauseBtn.textContent = this.audioHandler.isPlaying ? "Pause" : "Play";
    }

    async _handleAudioFile(file) {
        if (!file) return;
        const ext = file.name.split(".").pop().toLowerCase();
        if (!SUPPORTED_EXTENSIONS.has(ext)) {
            this._setLoading(false, `Unsupported file format ".${ext}". Use MP3, WAV, OGG, FLAC, M4A, or WebM.`);
            return;
        }
        if (file.size === 0 || file.size > MAX_AUDIO_FILE_BYTES) {
            this._setLoading(false, `File size must be between 1 byte and 50 MB.`);
            return;
        }

        try {
            // Unlock Web Audio synchronously inside the tap/change/drop gesture
            this.audioHandler.unlockForMobile();
            this._setLoading(true, `Validating "${file.name}"...`);

            // Read ONLY the first 32 bytes for magic-byte verification (instant, zero mobile RAM spike)
            const headerBuffer = await file.slice(0, 32).arrayBuffer();
            if (!hasValidAudioSignature(headerBuffer)) {
                this._setLoading(false, `Rejected "${file.name}": file header does not match a valid audio format.`);
                return;
            }

            this.audioHandler.loadAudioFile(file);
            this._setLoading(false);
            await this._enterVisualizer(file.name, true);
        } catch (err) {
            console.error("Audio load failed:", err);
            this._setLoading(false, `Could not load audio: ${err.message}`);
        }
    }

    _bindEvents() {
        // Sample track button — calls loadSampleTrack() and play() synchronously inside the tap gesture
        this.sampleBtn.addEventListener("click", async () => {
            try {
                this.audioHandler.loadSampleTrack("music/AldousHuxleyWasRight2021_Master.mp3");
                await this._enterVisualizer("Soulwriter - Aldous Huxley Was Right (2021)", true);
            } catch (err) {
                console.error("Failed to load sample track:", err);
                this._setLoading(false, `Failed to load sample track: ${err.message}`);
            }
        });

        // Microphone button
        this.micBtn.addEventListener("click", async () => {
            try {
                this._setLoading(true, "Requesting microphone access...");
                await this.audioHandler.setMicrophone();
                this._setLoading(false);
                await this._enterVisualizer("Live Microphone", true);
            } catch (err) {
                console.error("Microphone error:", err);
                this._setLoading(false, err.message || "Microphone permission denied.");
            }
        });

        // Drag & drop + click-to-browse
        const preventDefaults = (e) => {
            e.preventDefault();
            e.stopPropagation();
        };

        // Prevent browser from opening dropped audio files in a new tab anywhere on the page
        window.addEventListener("dragover", preventDefaults);
        window.addEventListener("drop", (e) => {
            preventDefaults(e);
            const files = e.dataTransfer?.files;
            if (files && files.length > 0 && !this.overlay.classList.contains("hidden")) {
                this.dropZone.classList.remove("drag-active");
                this._handleAudioFile(files[0]);
            }
        });

        ["dragenter", "dragover"].forEach((evt) => {
            this.dropZone.addEventListener(evt, (e) => {
                preventDefaults(e);
                this.dropZone.classList.add("drag-active");
            });
        });

        ["dragleave", "drop"].forEach((evt) => {
            this.dropZone.addEventListener(evt, (e) => {
                preventDefaults(e);
                this.dropZone.classList.remove("drag-active");
            });
        });

        this.dropZone.addEventListener("drop", (e) => {
            preventDefaults(e);
            const files = e.dataTransfer?.files;
            if (files && files.length > 0) {
                this._handleAudioFile(files[0]);
            }
        });

        this.dropZone.addEventListener("click", () => {
            if (this.fileInput) this.fileInput.click();
        });

        if (this.fileInput) {
            this.fileInput.addEventListener("change", (e) => {
                const files = e.target.files;
                if (files && files.length > 0) {
                    this._handleAudioFile(files[0]);
                }
                e.target.value = "";
            });
        }

        // Play / Pause button
        this.playPauseBtn.addEventListener("click", async () => {
            if (this.audioHandler.micAllowed) return;
            if (this.audioHandler.isPlaying) {
                this._pausePlayback();
            } else {
                await this._startPlayback();
            }
        });

        // Collapse / restore main controls bar to bottom-left corner
        if (this.controlsHideBtn) {
            this.controlsHideBtn.addEventListener("click", () => {
                this._setControlsCollapsed(true);
            });
        }
        if (this.controlsShowBtn) {
            this.controlsShowBtn.addEventListener("click", () => {
                this._setControlsCollapsed(false);
            });
            ["pointerdown", "wheel"].forEach((evt) => {
                this.controlsShowBtn.addEventListener(evt, (e) => e.stopPropagation());
            });
        }
        if (this.controlsBar) {
            ["pointerdown", "wheel"].forEach((evt) => {
                this.controlsBar.addEventListener(evt, (e) => e.stopPropagation());
            });
        }

        // Back to input selector
        this.chooseInputBtn.addEventListener("click", () => {
            this.audioHandler.stop();
            this.scene.deactivateAnimation();
            this.scene.clearCanvas();
            this._showReadyOverlay();
        });

        // Color palette selector
        this.modeSelector.addEventListener("change", (e) => {
            const map = { mode80s: 0, modeDeepBlue: 1, modeDarkRed: 2 };
            this.scene.setCurrentMode(map[e.target.value] ?? 0);
        });

        // Central 3D sculpture selector
        if (this.shapeSelector) {
            this.shapeSelector.addEventListener("change", (e) => {
                this.scene.setShapeMode(e.target.value);
            });
        }

        // Mute toggle
        this.muteBtn.addEventListener("click", () => {
            const muted = this.audioHandler.toggleMute();
            this.muteBtn.classList.toggle("muted", muted);
            this.muteBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
        });

        // Volume slider
        if (this.volumeSlider) {
            this.volumeSlider.addEventListener("input", (e) => {
                const val = parseFloat(e.target.value);
                if (this.audioHandler.isMuted && val > 0) {
                    this.audioHandler.toggleMute();
                    this.muteBtn.classList.remove("muted");
                }
                this.audioHandler.setVolume(val);
            });
        }

        // Camera animation toggle
        this.cameraCheckbox.addEventListener("change", (e) => {
            if (e.target.checked) {
                this.scene.activateCameraAnimation();
            } else {
                this.scene.deactivateCameraAnimation();
            }
        });

        // Bloom glow toggle
        if (this.bloomCheckbox) {
            this.bloomCheckbox.addEventListener("change", (e) => {
                this.scene.setBloomEnabled(e.target.checked);
            });
        }

        // Slide-out Scene Objects drawer toggle & presets
        if (this.layerDrawer && this.layerDrawerToggle) {
            this.layerDrawerToggle.addEventListener("click", () => {
                const isCollapsed = this.layerDrawer.classList.toggle("collapsed");
                this.layerDrawerToggle.setAttribute("aria-expanded", String(!isCollapsed));
            });

            // Prevent scrolling/dragging inside the drawer from zooming/orbiting OrbitControls
            ["pointerdown", "wheel"].forEach((evt) => {
                this.layerDrawer.addEventListener(evt, (e) => e.stopPropagation());
            });
        }

        if (this.layersAllOnBtn) {
            this.layersAllOnBtn.addEventListener("click", () => {
                this._syncLayerCheckboxes(this.scene.setAllLayers("all"));
            });
        }
        if (this.layersMinimalBtn) {
            this.layersMinimalBtn.addEventListener("click", () => {
                this._syncLayerCheckboxes(this.scene.setAllLayers("minimal"));
            });
        }
        if (this.layersAllOffBtn) {
            this.layersAllOffBtn.addEventListener("click", () => {
                this._syncLayerCheckboxes(this.scene.setAllLayers("none"));
            });
        }

        // Slide-out 3-Band Live EQ drawer toggle, sliders, Kill switches & presets
        if (this.eqDrawer && this.eqDrawerToggle) {
            this.eqDrawerToggle.addEventListener("click", () => {
                const isCollapsed = this.eqDrawer.classList.toggle("collapsed");
                this.eqDrawerToggle.setAttribute("aria-expanded", String(!isCollapsed));
            });

            ["pointerdown", "wheel"].forEach((evt) => {
                this.eqDrawer.addEventListener(evt, (e) => e.stopPropagation());
            });
        }

        for (const band of ["low", "mid", "high"]) {
            const ui = this.eqBands[band];
            if (!ui) continue;

            if (ui.slider) {
                ui.slider.addEventListener("input", (e) => {
                    const db = parseFloat(e.target.value);
                    if (this.audioHandler.eqKilled[band]) {
                        this.audioHandler.toggleEqKill(band);
                    }
                    this.audioHandler.setEqBand(band, db);
                    this._syncEqUi(this.audioHandler.getEqState());
                });

                ui.slider.addEventListener("dblclick", () => {
                    if (this.audioHandler.eqKilled[band]) {
                        this.audioHandler.toggleEqKill(band);
                    }
                    this.audioHandler.setEqBand(band, 0);
                    this._syncEqUi(this.audioHandler.getEqState());
                });
            }

            if (ui.kill) {
                ui.kill.addEventListener("click", () => {
                    this.audioHandler.toggleEqKill(band);
                    this._syncEqUi(this.audioHandler.getEqState());
                });
            }
        }

        if (this.eqResetBtn) {
            this.eqResetBtn.addEventListener("click", () => {
                this._syncEqUi(this.audioHandler.resetEq());
            });
        }
        if (this.eqPresetBassBtn) {
            this.eqPresetBassBtn.addEventListener("click", () => {
                this._syncEqUi(this.audioHandler.setEqPreset(9, -2, 1));
            });
        }
        if (this.eqPresetNoBassBtn) {
            this.eqPresetNoBassBtn.addEventListener("click", () => {
                this._syncEqUi(this.audioHandler.setEqPreset(-24, 1, 2));
            });
        }
        if (this.eqPresetVocalBtn) {
            this.eqPresetVocalBtn.addEventListener("click", () => {
                this._syncEqUi(this.audioHandler.setEqPreset(-10, 8, -6));
            });
        }
        if (this.eqPresetBrightBtn) {
            this.eqPresetBrightBtn.addEventListener("click", () => {
                this._syncEqUi(this.audioHandler.setEqPreset(-2, 1, 9));
            });
        }

        // Spacebar shortcut for Play/Pause while visualizer is open
        window.addEventListener("keydown", async (e) => {
            if (e.code === "Space" && this.overlay.classList.contains("hidden") && !this.audioHandler.micAllowed) {
                if (document.activeElement && ["SELECT", "INPUT", "BUTTON"].includes(document.activeElement.tagName)) {
                    return;
                }
                e.preventDefault();
                if (this.audioHandler.isPlaying) {
                    this._pausePlayback();
                } else {
                    await this._startPlayback();
                }
            }
        });
    }
}

export default MainController;
