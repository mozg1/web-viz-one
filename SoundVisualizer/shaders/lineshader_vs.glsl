uniform sampler2D uFftTex;
uniform float amplitude;
uniform float time;
uniform float uCoreInset;
uniform float uPhaseOffset;

varying vec3 vNormal;
varying vec3 vViewPos;
varying float vDisp;
varying float vDepth;
varying vec2 vUv;

void main(void) {
    vUv = uv;

    float symU = abs(uv.x * 2.0 - 1.0);
    float symV = abs(uv.y * 2.0 - 1.0);
    float t = clamp(fract(symU * 0.65 + symV * 0.35 + uPhaseOffset), 0.0, 1.0);

    float disp = texture2D(uFftTex, vec2(t, 0.5)).r;
    vDisp = disp;

    float wave = sin(position.x * 0.004 + time * 2.2) * 14.0;
    vec3 newPosition = position + normal * (disp * amplitude + wave - uCoreInset);

    vNormal = normalize(normalMatrix * normal);

    vec4 mvPosition = modelViewMatrix * vec4(newPosition, 1.0);
    vViewPos = -mvPosition.xyz;
    vDepth = length(mvPosition.xyz);

    gl_Position = projectionMatrix * mvPosition;
}
