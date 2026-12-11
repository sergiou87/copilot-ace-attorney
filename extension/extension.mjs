// Copilot CLI Canvas Extension: Ace Attorney Courtroom
// Turns live Copilot agent conversations into a real-time courtroom trial.

import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CanvasError, createCanvas, joinSession } from "@microsoft/copilot-sdk/extension";
import { buildEvidenceBeat, createDemoTrial, eventToBeats, extractToolEvidence, makeBeat } from "./director.mjs";
import { getMimeType, resolveAssetsDir, resolveSafeAssetPath, scanAssetPack } from "./assets.mjs";

const EXTENSION_DIR = dirname(fileURLToPath(import.meta.url));
const UI_DIR = join(EXTENSION_DIR, "ui");

const MAX_BEATS = 200;
const EVIDENCE_BATCH_MS = 1200;
const servers = new Map(); // instanceId -> { server, url, sseClients }
const allSseClients = new Set();
let pendingEvidence = [];
let evidenceFlushTimer = null;

const trialState = {
    beats: [],
    penalty: 5,
    maxPenalty: 5,
    userName: "Prosecutor (You)",
    assetManifest: scanAssetPack(EXTENSION_DIR),
};

let stateFilePath = null;

function loadPersistedState() {
    if (!stateFilePath || !existsSync(stateFilePath)) return;
    try {
        const parsed = JSON.parse(readFileSync(stateFilePath, "utf8"));
        if (Array.isArray(parsed.beats)) {
            trialState.beats = parsed.beats.slice(-MAX_BEATS);
        }
        if (typeof parsed.penalty === "number") {
            trialState.penalty = parsed.penalty;
        }
    } catch {
        // Ignore corrupt/partial state file
    }
}

function savePersistedState() {
    if (!stateFilePath) return;
    try {
        mkdirSync(dirname(stateFilePath), { recursive: true });
        writeFileSync(
            stateFilePath,
            JSON.stringify({ beats: trialState.beats.slice(-MAX_BEATS), penalty: trialState.penalty }, null, 2),
            "utf8"
        );
    } catch {
        // Non-fatal
    }
}

function broadcast(eventName, payload) {
    const chunk = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of allSseClients) {
        try {
            res.write(chunk);
        } catch {
            allSseClients.delete(res);
        }
    }
}

function pushBeats(newBeats) {
    if (!newBeats || !newBeats.length) return;
    for (const beat of newBeats) {
        trialState.beats.push(beat);
        if (beat.penaltyDelta) {
            trialState.penalty = Math.max(0, Math.min(trialState.maxPenalty, trialState.penalty + beat.penaltyDelta));
        }
        if (beat.callout === "NOT_GUILTY") {
            trialState.penalty = trialState.maxPenalty;
        }
    }
    if (trialState.beats.length > MAX_BEATS) {
        trialState.beats = trialState.beats.slice(-MAX_BEATS);
    }
    savePersistedState();
    broadcast("beats", { beats: newBeats, penalty: trialState.penalty });
}

function clearTrial() {
    if (evidenceFlushTimer) {
        clearTimeout(evidenceFlushTimer);
        evidenceFlushTimer = null;
    }
    pendingEvidence = [];
    trialState.beats = [];
    trialState.penalty = trialState.maxPenalty;
    savePersistedState();
    broadcast("reset", getSnapshot());
}

function getSnapshot() {
    return {
        beats: trialState.beats,
        penalty: trialState.penalty,
        maxPenalty: trialState.maxPenalty,
        assetManifest: trialState.assetManifest,
    };
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let data = "";
        req.on("data", (chunk) => {
            data += chunk;
            if (data.length > 128 * 1024) {
                reject(new Error("Payload too large"));
                req.destroy();
            }
        });
        req.on("end", () => {
            if (!data) return resolve({});
            try {
                resolve(JSON.parse(data));
            } catch (err) {
                reject(err);
            }
        });
        req.on("error", reject);
    });
}

const UI_FILES = {
    "/": { file: "index.html", type: "text/html; charset=utf-8" },
    "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
    "/styles.css": { file: "styles.css", type: "text/css; charset=utf-8" },
    "/sprites.js": { file: "sprites.js", type: "application/javascript; charset=utf-8" },
    "/audio.js": { file: "audio.js", type: "application/javascript; charset=utf-8" },
    "/app.js": { file: "app.js", type: "application/javascript; charset=utf-8" },
};

async function startServer(instanceId) {
    const instanceClients = new Set();

    const server = createServer(async (req, res) => {
        const url = new URL(req.url || "/", "http://127.0.0.1");
        const pathname = url.pathname;

        // Static UI files
        if (req.method === "GET" && UI_FILES[pathname]) {
            const entry = UI_FILES[pathname];
            const fullPath = join(UI_DIR, entry.file);
            res.setHeader("Content-Type", entry.type);
            res.setHeader("Cache-Control", "no-store");
            res.end(readFileSync(fullPath));
            return;
        }

        // Optional local custom asset pack files (with Range support for reliable HTML5 audio looping)
        if (req.method === "GET" && pathname.startsWith("/assets/")) {
            const assetsDir = resolveAssetsDir(EXTENSION_DIR);
            const filePath = resolveSafeAssetPath(assetsDir, pathname);
            if (!filePath) {
                res.writeHead(404);
                res.end("Not found");
                return;
            }
            const mime = getMimeType(filePath);
            const totalSize = statSync(filePath).size;
            const range = req.headers.range;
            if (range) {
                const m = /^bytes=(\d*)-(\d*)$/.exec(range);
                if (m) {
                    const start = m[1] ? parseInt(m[1], 10) : 0;
                    const end = m[2] ? Math.min(parseInt(m[2], 10), totalSize - 1) : totalSize - 1;
                    if (start <= end && start < totalSize) {
                        res.writeHead(206, {
                            "Content-Type": mime,
                            "Accept-Ranges": "bytes",
                            "Content-Range": `bytes ${start}-${end}/${totalSize}`,
                            "Content-Length": end - start + 1,
                            "Cache-Control": "public, max-age=3600, immutable",
                        });
                        createReadStream(filePath, { start, end }).pipe(res);
                        return;
                    }
                }
                res.writeHead(416, { "Content-Range": `bytes */${totalSize}` });
                res.end();
                return;
            }
            res.writeHead(200, {
                "Content-Type": mime,
                "Accept-Ranges": "bytes",
                "Content-Length": totalSize,
                "Cache-Control": "public, max-age=3600, immutable",
            });
            createReadStream(filePath).pipe(res);
            return;
        }

        // SSE live stream
        if (req.method === "GET" && pathname === "/events") {
            res.writeHead(200, {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache",
                Connection: "keep-alive",
            });
            res.write(`event: init\ndata: ${JSON.stringify(getSnapshot())}\n\n`);
            instanceClients.add(res);
            allSseClients.add(res);
            const keepAlive = setInterval(() => {
                try {
                    res.write(": ping\n\n");
                } catch {
                    clearInterval(keepAlive);
                }
            }, 25000);
            req.on("close", () => {
                clearInterval(keepAlive);
                instanceClients.delete(res);
                allSseClients.delete(res);
            });
            return;
        }

        // REST endpoints for iframe UI buttons
        if (req.method === "GET" && pathname === "/api/state") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(getSnapshot()));
            return;
        }

        if (req.method === "POST" && pathname === "/api/demo") {
            clearTrial();
            pushBeats(createDemoTrial());
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true, count: trialState.beats.length }));
            return;
        }

        if (req.method === "POST" && pathname === "/api/clear") {
            clearTrial();
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true }));
            return;
        }

        if (req.method === "POST" && pathname === "/api/rescan-assets") {
            trialState.assetManifest = scanAssetPack(EXTENSION_DIR);
            broadcast("assets", trialState.assetManifest);
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(trialState.assetManifest));
            return;
        }

        if (req.method === "POST" && pathname === "/api/callout") {
            try {
                const body = await readJsonBody(req);
                const callout = body.callout || "OBJECTION";
                const role = body.role || (callout === "OBJECTION" ? "prosecution" : "defense");
                const beat = makeBeat({
                    role,
                    speaker: body.speaker || (role === "prosecution" ? trialState.userName : "Copilot"),
                    pose: "pointing",
                    callout,
                    sfx: callout.toLowerCase().replace("_", ""),
                    shake: true,
                    flash: callout === "OBJECTION" ? "red" : callout === "TAKE_THAT" ? "gold" : "white",
                    text: body.text || `${callout.replace("_", " ")}!!`,
                });
                pushBeats([beat]);
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: true, beat }));
            } catch (err) {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ error: err.message }));
            }
            return;
        }

        res.writeHead(404);
        res.end("Not found");
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    return { server, url: `http://127.0.0.1:${port}/`, instanceClients };
}

const aceAttorneyCanvas = createCanvas({
    id: "ace-attorney",
    displayName: "Ace Attorney Courtroom",
    description: "Real-time Ace Attorney courtroom trial visualizer that turns this Copilot conversation into dramatic courtroom drama.",
    inputSchema: {
        type: "object",
        properties: {
            startDemo: {
                type: "boolean",
                description: "If true and no trial beats exist yet, seed the courtroom with a sample demo trial.",
            },
        },
        additionalProperties: false,
    },
    actions: [
        {
            name: "add_beat",
            description: "Add a custom courtroom dialogue beat to the live trial.",
            inputSchema: {
                type: "object",
                properties: {
                    role: { type: "string", enum: ["defense", "prosecution", "judge", "witness"] },
                    speaker: { type: "string" },
                    text: { type: "string" },
                    pose: { type: "string", enum: ["normal", "deskslam", "pointing", "shocked", "thinking", "confident", "gavel"] },
                    callout: { type: "string", enum: ["OBJECTION", "HOLD_IT", "TAKE_THAT", "GUILTY", "NOT_GUILTY"] },
                    evidenceTitle: { type: "string" },
                    evidenceDetail: { type: "string" },
                },
                required: ["role", "text"],
                additionalProperties: false,
            },
            handler: async (ctx) => {
                const { role, speaker, text, pose, callout, evidenceTitle, evidenceDetail } = ctx.input || {};
                const defaultSpeakers = {
                    defense: "Copilot",
                    prosecution: trialState.userName,
                    judge: "Judge",
                    witness: "Witness",
                };
                const beat = makeBeat({
                    role,
                    speaker: speaker || defaultSpeakers[role] || "Court",
                    pose: pose || (callout ? "pointing" : "normal"),
                    callout: callout || null,
                    sfx: callout ? callout.toLowerCase().replace("_", "") : pose === "gavel" ? "gavel" : pose === "deskslam" ? "deskslam" : null,
                    shake: Boolean(callout || pose === "deskslam" || pose === "gavel" || pose === "shocked"),
                    flash: callout === "OBJECTION" ? "red" : callout === "TAKE_THAT" || callout === "NOT_GUILTY" ? "gold" : callout ? "white" : null,
                    evidence: evidenceTitle ? { title: evidenceTitle, detail: evidenceDetail || "", icon: "📜" } : null,
                    text,
                });
                pushBeats([beat]);
                return { beatId: beat.id, totalBeats: trialState.beats.length };
            },
        },
        {
            name: "trigger_callout",
            description: "Fire an immediate dramatic Ace Attorney callout (OBJECTION, HOLD_IT, TAKE_THAT, GUILTY, NOT_GUILTY).",
            inputSchema: {
                type: "object",
                properties: {
                    callout: { type: "string", enum: ["OBJECTION", "HOLD_IT", "TAKE_THAT", "GUILTY", "NOT_GUILTY"] },
                    role: { type: "string", enum: ["defense", "prosecution", "judge", "witness"] },
                    text: { type: "string" },
                },
                required: ["callout"],
                additionalProperties: false,
            },
            handler: async (ctx) => {
                const { callout, role, text } = ctx.input || {};
                const resolvedRole = role || (callout === "OBJECTION" ? "prosecution" : callout === "GUILTY" || callout === "NOT_GUILTY" ? "judge" : "defense");
                const beat = makeBeat({
                    role: resolvedRole,
                    speaker: resolvedRole === "prosecution" ? trialState.userName : resolvedRole === "judge" ? "Judge" : "Copilot",
                    pose: resolvedRole === "judge" ? "gavel" : "pointing",
                    callout,
                    sfx: callout.toLowerCase().replace("_", ""),
                    shake: true,
                    flash: callout === "OBJECTION" || callout === "GUILTY" ? "red" : callout === "TAKE_THAT" || callout === "NOT_GUILTY" ? "gold" : "white",
                    text: text || `${callout.replace("_", " ")}!!`,
                });
                pushBeats([beat]);
                return { beatId: beat.id, callout };
            },
        },
        {
            name: "play_demo",
            description: "Load and play the built-in sample Ace Attorney trial.",
            inputSchema: { type: "object", properties: {}, additionalProperties: false },
            handler: async () => {
                clearTrial();
                pushBeats(createDemoTrial());
                return { loaded: trialState.beats.length };
            },
        },
        {
            name: "clear_trial",
            description: "Clear all courtroom beats and reset penalty badges.",
            inputSchema: { type: "object", properties: {}, additionalProperties: false },
            handler: async () => {
                clearTrial();
                return { cleared: true };
            },
        },
        {
            name: "get_state",
            description: "Inspect current courtroom beat count, penalty bar, and custom asset pack status.",
            inputSchema: { type: "object", properties: {}, additionalProperties: false },
            handler: async () => {
                return {
                    beatCount: trialState.beats.length,
                    penalty: trialState.penalty,
                    maxPenalty: trialState.maxPenalty,
                    customPackActive: trialState.assetManifest.customPackActive,
                    customAssetCount: trialState.assetManifest.count,
                    assetsDir: trialState.assetManifest.assetsDir,
                };
            },
        },
    ],
    open: async (ctx) => {
        if (ctx.input?.startDemo && trialState.beats.length === 0) {
            pushBeats(createDemoTrial());
        } else if (trialState.beats.length === 0) {
            pushBeats([
                makeBeat({
                    role: "judge",
                    speaker: "Judge",
                    pose: "gavel",
                    sfx: "gavel",
                    bgmMood: "trial",
                    shake: true,
                    text: "Court is in session! Send a message to Copilot — or click 'Demo Trial' below to see it in action!",
                }),
            ]);
        }

        let entry = servers.get(ctx.instanceId);
        if (!entry) {
            entry = await startServer(ctx.instanceId);
            servers.set(ctx.instanceId, entry);
        }
        return {
            title: "Ace Attorney Courtroom",
            url: entry.url,
        };
    },
    onClose: async (ctx) => {
        const entry = servers.get(ctx.instanceId);
        if (entry) {
            servers.delete(ctx.instanceId);
            for (const client of entry.instanceClients) {
                allSseClients.delete(client);
                try {
                    client.end();
                } catch {}
            }
            await new Promise((resolve) => entry.server.close(() => resolve()));
        }
    },
});

const session = await joinSession({
    canvases: { definitions: [aceAttorneyCanvas] },
});

if (session.workspacePath) {
    stateFilePath = join(session.workspacePath, "ace-attorney-trial.json");
    loadPersistedState();
}

// Subscribe to live conversation events so the courtroom reacts in real time
const WATCHED_EVENTS = [
    "session.start",
    "user.message",
    "assistant.reasoning",
    "assistant.message",
    "tool.execution_start",
    "tool.execution_complete",
    "subagent.started",
    "subagent.completed",
    "subagent.failed",
    "permission.requested",
    "session.error",
    "session.task_complete",
];

// Group consecutive tool.execution_start events into a single exhibit beat
function flushPendingEvidence() {
    if (evidenceFlushTimer) {
        clearTimeout(evidenceFlushTimer);
        evidenceFlushTimer = null;
    }
    if (!pendingEvidence.length) return;
    const batch = pendingEvidence;
    pendingEvidence = [];
    const lastBeat = trialState.beats[trialState.beats.length - 1];
    const isFollowUp = lastBeat?.kind === "evidence";
    const beat = buildEvidenceBeat(batch, isFollowUp);
    if (beat) pushBeats([beat]);
}

function queueToolEvidence(event) {
    const item = extractToolEvidence(event);
    if (!item) return;
    pendingEvidence.push(item);
    if (evidenceFlushTimer) clearTimeout(evidenceFlushTimer);
    evidenceFlushTimer = setTimeout(flushPendingEvidence, EVIDENCE_BATCH_MS);
}

for (const eventType of WATCHED_EVENTS) {
    session.on(eventType, (event) => {
        if (eventType === "tool.execution_start") {
            queueToolEvidence(event);
            return;
        }
        // Successful tool completions stay quiet so consecutive tool calls keep batching
        if (eventType === "tool.execution_complete" && event?.data?.success !== false) {
            return;
        }
        flushPendingEvidence();
        const beats = eventToBeats(event, trialState);
        if (beats.length) {
            pushBeats(beats);
        }
    });
}
