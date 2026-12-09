precision highp float;

uniform vec3 color;
uniform vec3 uAccentColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uCoreMode;
uniform float uOpacity;

varying vec3 vNormal;
varying vec3 vViewPos;
varying float vDisp;
varying float vDepth;
varying vec2 vUv;

void main() {
    vec3 N = normalize(vNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(vViewPos);

    vec3 lightDir = normalize(vec3(0.5, 0.75, 0.85));
    float diff = max(dot(N, lightDir), 0.0);
    vec3 halfVec = normalize(lightDir + V);
    float spec = pow(max(dot(N, halfVec), 0.0), 32.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

    float peak = clamp(vDisp * 1.4, 0.0, 1.0);
    vec3 tint = mix(color, uAccentColor, peak);

    vec3 finalCol;
    float alpha = uOpacity;

    if (uCoreMode > 0.5) {
        finalCol = tint * (0.04 + 0.14 * diff) + uAccentColor * fresnel * 0.4;
        alpha = 0.88;
    } else {
        finalCol = tint * (0.3 + 0.7 * diff) + uAccentColor * peak * 0.85 + vec3(1.0) * spec * 0.55 + tint * fresnel * 0.75;
    }

    float fogFactor = 1.0 - exp(-pow(vDepth * uFogDensity, 2.0));
    finalCol = mix(finalCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(finalCol, alpha);
}
