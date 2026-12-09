precision highp float;

uniform vec3 color;
uniform vec3 uAccentColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uOpacity;

varying vec3 vNormal;
varying vec3 vViewPos;
varying float vDisp;
varying float vDepth;
varying float vRadial;
varying vec2 vGridCoord;

void main() {
    vec3 N = normalize(vNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(vViewPos);

    // 3D wave lighting (key light + Fresnel sheen)
    vec3 lightDir = normalize(vec3(0.3, 0.85, 0.6));
    float diff = max(dot(N, lightDir), 0.0);
    vec3 halfVec = normalize(lightDir + V);
    float spec = pow(max(dot(N, halfVec), 0.0), 28.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);

    // Screen-space derivative anti-aliased synthwave square grid (zero diagonals!)
    vec2 fw = max(fwidth(vGridCoord), vec2(0.0001));
    vec2 cellDist = abs(fract(vGridCoord - 0.5) - 0.5) / fw;
    float minDist = min(cellDist.x, cellDist.y);

    // Crisp ~1px neon grid line + subtle edge glow along each square edge
    float lineCore = 1.0 - smoothstep(0.0, 1.0, minDist);
    float lineHalo = 1.0 - smoothstep(0.5, 2.2, minDist);

    // Anti-moire damping as distant squares shrink below ~1.5px near the horizon
    float moireDamp = 1.0 - smoothstep(0.42, 0.95, max(fw.x, fw.y));
    lineCore *= moireDamp;
    lineHalo *= moireDamp;

    float ridge = clamp(vDisp * 1.15, 0.0, 1.0);
    vec3 ridgeColor = mix(color, uAccentColor, ridge);

    // Dark reflective obsidian square interior with subtle 3D wave shading
    vec3 darkInterior = ridgeColor * (0.025 + 0.08 * diff)
                      + vec3(0.75, 0.88, 1.0) * spec * 0.14
                      + uAccentColor * fresnel * 0.12;

    // Bright neon square lines catching bloom on elevated crests
    vec3 neonLine = ridgeColor * (0.45 + 0.75 * diff)
                  + uAccentColor * (0.35 + ridge * 0.95)
                  + vec3(0.9, 0.96, 1.0) * spec * 0.45
                  + ridgeColor * fresnel * 0.35;

    // Combine interior + soft edge halo + crisp neon square border
    vec3 finalCol = darkInterior + neonLine * (lineHalo * 0.22);
    finalCol = mix(finalCol, neonLine, lineCore);

    // Horizon exponential depth fog + smooth radial border fade
    float fogFactor = 1.0 - exp(-pow(vDepth * uFogDensity, 2.0));
    finalCol = mix(finalCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

    float radialFade = 1.0 - smoothstep(0.68, 1.05, vRadial);
    float alpha = uOpacity * radialFade * (1.0 - fogFactor * 0.85);

    gl_FragColor = vec4(finalCol, alpha);
}
