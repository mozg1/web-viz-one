uniform float amplitude;
uniform float time;

varying vec3 vNormal;
varying vec3 vViewPos;
varying float vDisp;
varying float vDepth;
varying float vRadial;
varying vec2 vGridCoord;

void main(void) {
    // Smooth travelling synthwave terrain swells driven purely by overall audio gain (amplitude)
    float w1 = sin(position.x * 0.0020 + time * 0.9) * cos(position.z * 0.0020 + time * 0.7);
    float w2 = sin((position.x + position.z) * 0.0012 - time * 0.55) * 0.45;
    float wavePattern = (w1 + w2) / 1.45; // normalized roughly to [-1, 1]

    float height = wavePattern * amplitude;
    vec3 newPosition = position + normal * height;

    // Analytical perturbed surface normal scaled by current gain amplitude for true 3D ridge shading
    float slopeScale = clamp(amplitude / 180.0, 0.15, 1.5);
    float dx = (cos(position.x * 0.0020 + time * 0.9) * cos(position.z * 0.0020 + time * 0.7) * 0.16
             + cos((position.x + position.z) * 0.0012 - time * 0.55) * 0.06) * slopeScale;
    float dz = (-sin(position.x * 0.0020 + time * 0.9) * sin(position.z * 0.0020 + time * 0.7) * 0.16
             + cos((position.x + position.z) * 0.0012 - time * 0.55) * 0.06) * slopeScale;
    vec3 approxNormal = normalize(normal + vec3(-dx, 0.0, -dz));

    vNormal = normalize(normalMatrix * approxNormal);

    vec4 mvPosition = modelViewMatrix * vec4(newPosition, 1.0);
    vViewPos = -mvPosition.xyz;
    vDepth = length(mvPosition.xyz);

    // Crest factor for neon grid ridge highlighting
    vDisp = clamp((wavePattern * 0.5 + 0.5) * (amplitude / 160.0), 0.0, 1.25);
    vRadial = length(position.xz) / 6500.0;

    // True square grid coordinates in floor XZ space (175 world units per square)
    vGridCoord = position.xz / 175.0;

    gl_Position = projectionMatrix * mvPosition;
}
