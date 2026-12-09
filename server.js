/**
 * Lightweight, zero-dependency Node.js static server for ThreeJS Sound Visualizer.
 * Kubernetes-ready: supports PORT/HOST env vars, /healthz & /readyz probes,
 * HTTP Range requests for audio, path-traversal protection, and graceful SIGTERM shutdown.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.resolve(__dirname, "SoundVisualizer");
const PORT = Number.parseInt(process.env.PORT || "8080", 10);
const HOST = process.env.HOST || "0.0.0.0";

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".glsl": "text/plain; charset=utf-8",
    ".vert": "text/plain; charset=utf-8",
    ".frag": "text/plain; charset=utf-8",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".webm": "audio/webm",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon"
};

const SECURITY_HEADERS = {
    "Content-Security-Policy": "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net 'sha256-BphLCwsL2YGbH7fpRGMsqZUeq/To4YyljkP/5YhJZSU='; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://cdn.jsdelivr.net; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin"
};

let isShuttingDown = false;

function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(body),
        "Cache-Control": "no-store"
    });
    res.end(body);
}

function sendError(res, statusCode, message) {
    res.writeHead(statusCode, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store"
    });
    res.end(message);
}

/**
 * Safely resolves a URL pathname inside PUBLIC_DIR, preventing directory traversal.
 */
function resolveSafeFilePath(urlPath) {
    let decoded;
    try {
        decoded = decodeURIComponent(urlPath);
    } catch {
        return null;
    }

    // Strip legacy /SoundVisualizer prefix if someone navigates there
    if (decoded === "/SoundVisualizer" || decoded === "/SoundVisualizer/") {
        decoded = "/";
    } else if (decoded.startsWith("/SoundVisualizer/")) {
        decoded = decoded.slice("/SoundVisualizer".length);
    }

    const relativePath = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
    const resolved = path.resolve(PUBLIC_DIR, relativePath);

    // Ensure resolved path is strictly inside PUBLIC_DIR and never exposes dotfiles (.idea, etc.)
    const rel = path.relative(PUBLIC_DIR, resolved);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
        return null;
    }
    if (rel.split(path.sep).some((seg) => seg.startsWith("."))) {
        return null;
    }

    return resolved;
}

function serveFile(req, res, filePath) {
    fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
            sendError(res, 404, "404 Not Found");
            return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || "application/octet-stream";
        const isMedia = ext === ".mp3" || ext === ".wav" || ext === ".ogg" || ext === ".flac" || ext === ".png";
        const cacheControl = isMedia ? "public, max-age=3600" : "no-cache";
        const etag = `W/"${stats.size}-${Math.trunc(stats.mtimeMs)}"`;

        if (req.headers["if-none-match"] === etag) {
            res.writeHead(304, { ETag: etag, "Cache-Control": cacheControl });
            res.end();
            return;
        }

        const baseHeaders = {
            ...SECURITY_HEADERS,
            "Content-Type": contentType,
            "Cache-Control": cacheControl,
            "ETag": etag,
            "Accept-Ranges": "bytes"
        };

        // Support HTTP Range requests (useful for audio streaming/seeking)
        const range = req.headers.range;
        if (range) {
            const match = /^bytes=(\d*)-(\d*)$/.exec(range);
            if (!match) {
                res.writeHead(416, { "Content-Range": `bytes */${stats.size}` });
                res.end();
                return;
            }

            const start = match[1] ? Number.parseInt(match[1], 10) : 0;
            const end = match[2] ? Number.parseInt(match[2], 10) : stats.size - 1;

            if (start >= stats.size || end >= stats.size || start > end) {
                res.writeHead(416, { "Content-Range": `bytes */${stats.size}` });
                res.end();
                return;
            }

            res.writeHead(206, {
                ...baseHeaders,
                "Content-Range": `bytes ${start}-${end}/${stats.size}`,
                "Content-Length": end - start + 1
            });

            if (req.method === "HEAD") {
                res.end();
                return;
            }

            fs.createReadStream(filePath, { start, end }).pipe(res);
            return;
        }

        res.writeHead(200, {
            ...baseHeaders,
            "Content-Length": stats.size
        });

        if (req.method === "HEAD") {
            res.end();
            return;
        }

        const stream = fs.createReadStream(filePath);
        stream.on("error", () => {
            if (!res.headersSent) {
                sendError(res, 500, "500 Internal Server Error");
            } else {
                res.destroy();
            }
        });
        stream.pipe(res);
    });
}

const server = http.createServer((req, res) => {
    const method = req.method || "GET";
    if (method !== "GET" && method !== "HEAD") {
        sendError(res, 405, "405 Method Not Allowed");
        return;
    }

    if ((req.url || "").length > 1024) {
        sendError(res, 414, "414 URI Too Long");
        return;
    }

    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = reqUrl.pathname;

    // Avoid noisy 404s when browsers automatically request /favicon.ico
    if (pathname === "/favicon.ico") {
        res.writeHead(204, { "Cache-Control": "public, max-age=86400" });
        res.end();
        return;
    }

    // Kubernetes liveness & readiness probes
    if (pathname === "/healthz") {
        sendJson(res, 200, { status: "ok" });
        return;
    }
    if (pathname === "/readyz") {
        if (isShuttingDown) {
            sendJson(res, 503, { status: "shutting_down" });
            return;
        }
        sendJson(res, 200, { status: "ready" });
        return;
    }

    const filePath = resolveSafeFilePath(pathname);
    if (!filePath) {
        sendError(res, 403, "403 Forbidden");
        return;
    }

    serveFile(req, res, filePath);
});

// Mitigate Slowloris / lingering socket DoS attacks
server.headersTimeout = 10000;
server.requestTimeout = 30000;
server.keepAliveTimeout = 5000;

server.listen(PORT, HOST, () => {
    const displayHost = HOST === "0.0.0.0" ? "localhost" : HOST;
    console.log(`ThreeJS Sound Visualizer listening on http://${displayHost}:${PORT}`);
    console.log(`Serving static files from ${PUBLIC_DIR}`);
});

function shutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`Received ${signal}, draining connections...`);
    server.close(() => {
        console.log("Server closed cleanly.");
        process.exit(0);
    });
    // Force exit if keep-alive sockets linger beyond Kubernetes terminationGracePeriod
    setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
