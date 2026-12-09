uniform sampler2D uFftTex;
uniform float amplitude;
uniform float time;
uniform float uCoreInset;
uniform float uPhaseOffset;
uniform vec2 uGridDensity;

varying vec3 vNormal;
varying vec3 vViewPos;
varying float vDisp;
varying float vDepth;
varying vec2 vGridCoord;

void main(void) {
    // Original vertex-line symmetric spectrum fold, sampled directly on the GPU via uFftTex
    float symU = abs(uv.x * 2.0 - 1.0);
    float symV = abs(uv.y * 2.0 - 1.0);
    float t = clamp(fract(symU * 0.65 + symV * 0.35 + uPhaseOffset), 0.0, 1.0);

    float disp = texture2D(uFftTex, vec2(t, 0.5)).r;
    vDisp = disp;
    vGridCoord = uv * uGridDensity;

    // Gentle organic harmonic motion layered with audio-driven normal displacement
    float ripple = sin(position.x * 0.04 + time * 1.8) * cos(position.y * 0.04 - time * 1.4) * 2.5;
    float totalDisp = disp * amplitude + ripple - uCoreInset;
    vec3 newPosition = position + normal * totalDisp;

    vNormal = normalize(normalMatrix * normal);

    vec4 mvPosition = modelViewMatrix * vec4(newPosition, 1.0);
    vViewPos = -mvPosition.xyz;
    vDepth = length(mvPosition.xyz);

    gl_Position = projectionMatrix * mvPosition;
}
