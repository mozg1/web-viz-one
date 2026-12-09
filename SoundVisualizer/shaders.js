/**
 * Async GLSL Shader Loader (ES Module)
 * Fetches external .glsl vertex/fragment shader pairs cleanly via fetch().
 */

const SHADER_FILES = {
    central: {
        vs: "shaders/centralshader_vs.glsl",
        fs: "shaders/centralshader_fs.glsl"
    },
    line: {
        vs: "shaders/lineshader_vs.glsl",
        fs: "shaders/lineshader_fs.glsl"
    },
    floor: {
        vs: "shaders/floorshader_vs.glsl",
        fs: "shaders/floorshader_fs.glsl"
    },
    CW: {
        vs: "shaders/CWshader_vs.glsl",
        fs: "shaders/CWshader_fs.glsl"
    }
};

const shaderStore = {};
let loaded = false;

async function fetchText(path) {
    const res = await fetch(path);
    if (!res.ok) {
        throw new Error(`Failed to load shader "${path}" (${res.status})`);
    }
    return res.text();
}

export async function loadShaders() {
    if (loaded) return shaders;

    const entries = Object.entries(SHADER_FILES);
    await Promise.all(
        entries.map(async ([name, paths]) => {
            const [vertex, fragment] = await Promise.all([
                fetchText(paths.vs),
                fetchText(paths.fs)
            ]);
            shaderStore[name] = { vertex, fragment };
        })
    );

    loaded = true;
    return shaders;
}

export const shaders = {
    getVertexShader(name) {
        if (!shaderStore[name]) {
            throw new Error(`shaders: unknown shader "${name}"`);
        }
        return shaderStore[name].vertex;
    },
    getFragmentShader(name) {
        if (!shaderStore[name]) {
            throw new Error(`shaders: unknown shader "${name}"`);
        }
        return shaderStore[name].fragment;
    }
};

export default shaders;
