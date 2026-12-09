precision highp float;

uniform vec3 color;
uniform vec3 uAccentColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uCoreMode; // 0.0 = 1px wireframe shell, 1.0 = dark depth-occluding core, 2.0 = single-pass quad grid (Torus)
uniform float uOpacity;
uniform float uKick;

varying vec3 vNormal;
varying vec3 vViewPos;
varying float vDisp;
varying float vDepth;
varying vec2 vGridCoord;

void main() {
    vec3 N = normalize(vNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(vViewPos);

    // Two-light view-space rig: key light (front-top-right) + cool fill light (bottom-left)
    vec3 keyDir = normalize(vec3(0.55, 0.75, 0.85));
    vec3 fillDir = normalize(vec3(-0.75, -0.35, 0.55));

    float keyDiff = max(dot(N, keyDir), 0.0);
    float fillDiff = max(dot(N, fillDir), 0.0);

    vec3 halfVec = normalize(keyDir + V);
    float spec = pow(max(dot(N, halfVec), 0.0), 36.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);

    float peakFactor = clamp(vDisp * 1.35, 0.0, 1.0);
    vec3 baseCol = mix(color, uAccentColor, peakFactor * 0.75);

    vec3 darkBody = baseCol * (0.04 + 0.14 * keyDiff + 0.05 * fillDiff)
                  + mix(color, uAccentColor, 0.6) * fresnel * (0.55 + uKick * 0.45)
                  + vec3(0.9, 0.95, 1.0) * spec * 0.28;

    float lighting = 0.28 + 0.72 * keyDiff + 0.28 * fillDiff;
    vec3 wireLit = baseCol * lighting
                 + uAccentColor * (peakFactor * (0.65 + uKick * 0.55))
                 + mix(uAccentColor, vec3(1.0), 0.35) * fresnel * (0.85 + uKick * 0.35)
                 + vec3(1.0) * spec * 0.55;

    vec3 litColor;
    float alpha = uOpacity;

    if (uCoreMode > 1.5) {
        // Mode 2.0: Single-pass crisp ~1px synthwave squares (used on Torus)
        vec2 fw = max(fwidth(vGridCoord), vec2(0.0001));
        vec2 cellDist = abs(fract(vGridCoord - 0.5) - 0.5) / fw;
        float minDist = min(cellDist.x, cellDist.y);
        float lineCore = 1.0 - smoothstep(0.0, 0.9, minDist);
        float moireDamp = 1.0 - smoothstep(0.45, 0.98, max(fw.x, fw.y));
        litColor = mix(darkBody, wireLit, lineCore * moireDamp);
        alpha = 0.95;
    } else if (uCoreMode > 0.5) {
        // Mode 1.0: Dark depth-occluding inner core behind 1px wireframe
        litColor = darkBody;
        alpha = 0.94;
    } else {
        // Mode 0.0: Crisp 1px WebGL wireframe shell
        litColor = wireLit;
    }

    // Exponential 3D depth fog
    float fogFactor = 1.0 - exp(-pow(vDepth * uFogDensity, 2.0));
    litColor = mix(litColor, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(litColor, alpha);
}
