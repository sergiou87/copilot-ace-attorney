// Optional local custom asset pack scanner.
// Supports both clean custom packs (assets/characters/...) and
// ace-attorney-reddit-bot-assets / objection_engine packs dropped into assets/.

import { existsSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";

const IMAGE_EXTS = new Set([".gif", ".png", ".webp", ".jpg", ".jpeg", ".svg"]);
const AUDIO_EXTS = new Set([".mp3", ".ogg", ".wav", ".m4a"]);

const ROLE_ALIASES = {
    defense: ["defense", "phoenix", "apollo", "athena", "wright"],
    prosecution: ["prosecution", "edgeworth", "franziska", "godot", "klavier", "blackquill"],
    judge: ["judge"],
    witness: ["witness", "gumshoe", "maya", "larry", "payne", "ema", "pearl"],
};

const POSE_ALIASES = {
    normal: ["normal", "idle", "stand", "neutral", "default"],
    deskslam: ["handsondesk", "handondesk", "deskslam", "slam", "pumped", "warning"],
    pointing: ["pointing", "point", "objection", "objecting", "pumped"],
    shocked: ["sweating", "nervous", "surprised", "disheartened", "damage", "shocked", "ohshit", "strained"],
    thinking: ["thinking", "think", "document", "paper", "side"],
    confident: ["confident", "smirk", "smug", "nodding", "laughing", "smile"],
    gavel: ["warning", "gavel", "hammer", "nodding", "normal"],
};

const MIME_TYPES = {
    ".gif": "image/gif",
    ".png": "image/png",
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
};

export function getMimeType(filePath) {
    return MIME_TYPES[extname(filePath).toLowerCase()] || "application/octet-stream";
}

export function resolveAssetsDir(extensionDir) {
    let base = null;
    if (process.env.COPILOT_ACE_ATTORNEY_ASSETS && existsSync(process.env.COPILOT_ACE_ATTORNEY_ASSETS)) {
        base = resolve(process.env.COPILOT_ACE_ATTORNEY_ASSETS);
    } else {
        const localAssets = resolve(extensionDir, "assets");
        if (existsSync(localAssets)) base = localAssets;
    }
    if (!base) return null;

    // If assets/ contains a single wrapper directory (e.g., ace-attorney-reddit-bot-assets/), descend into it
    const entries = safeReaddir(base).filter((e) => !e.startsWith("."));
    if (entries.length === 1) {
        const child = join(base, entries[0]);
        try {
            if (statSync(child).isDirectory()) {
                const sub = safeReaddir(child);
                const looksLikePackRoot = sub.some((s) =>
                    /^(sprites-|characters|character|backgrounds|music|sounds|sfx|defenseempty\.png)/i.test(s)
                );
                if (looksLikePackRoot) return child;
            }
        } catch {}
    }
    return base;
}

function safeReaddir(dir) {
    try {
        return readdirSync(dir);
    } catch {
        return [];
    }
}

function listFiles(dir, allowedExts) {
    const out = [];
    for (const entry of safeReaddir(dir)) {
        const full = join(dir, entry);
        try {
            if (!statSync(full).isFile()) continue;
        } catch {
            continue;
        }
        const ext = extname(entry).toLowerCase();
        if (!allowedExts.has(ext)) continue;
        out.push({ name: entry, lower: entry.slice(0, -ext.length).toLowerCase(), ext });
    }
    return out;
}

function toAssetUrl(assetsDir, fullPath) {
    const rel = fullPath.slice(assetsDir.length + 1).split(sep).map(encodeURIComponent).join("/");
    return `/assets/${rel}`;
}

function pickPosePair(files, aliases, excludePrefix = null) {
    const pool = excludePrefix
        ? files.filter((f) => !f.lower.startsWith(excludePrefix))
        : files;

    for (const alias of aliases) {
        const matches = pool.filter((f) => f.lower.includes(alias));
        if (!matches.length) continue;

        const idle = matches.find((f) => f.lower.endsWith("(a)"))
            || matches.find((f) => !f.lower.endsWith("(b)"))
            || matches[0];
        const talking = matches.find((f) => f.lower.endsWith("(b)"))
            || idle;

        return { idle: idle.name, talking: talking.name };
    }
    return null;
}

function findFileByPatterns(files, patterns) {
    for (const pat of patterns) {
        const hit = files.find((f) => (pat instanceof RegExp ? pat.test(f.lower) : f.lower.includes(pat)));
        if (hit) return hit;
    }
    return null;
}

export function scanAssetPack(extensionDir) {
    const assetsDir = resolveAssetsDir(extensionDir);
    const manifest = {
        customPackActive: false,
        assetsDir: assetsDir || resolve(extensionDir, "assets"),
        characters: { defense: {}, prosecution: {}, judge: {}, witness: {} },
        backgrounds: {},
        callouts: {},
        ui: {},
        music: {},
        sounds: {},
        fontUrl: null,
        count: 0,
    };

    if (!assetsDir) return manifest;

    const rootEntries = safeReaddir(assetsDir);
    const rootImages = listFiles(assetsDir, IMAGE_EXTS);
    const rootAudio = listFiles(assetsDir, AUDIO_EXTS);

    // 1. Character sprites: check assets/characters/<role> OR root Sprites-<name>/ folders
    const charParent = ["characters", "character", "sprites"]
        .map((d) => join(assetsDir, d))
        .find((d) => existsSync(d)) || assetsDir;

    const charSubdirs = safeReaddir(charParent).filter((d) => {
        try {
            return statSync(join(charParent, d)).isDirectory();
        } catch {
            return false;
        }
    });

    const excludePrefixes = {
        prosecution: "edgeworthda",
        witness: "y-gumshoe",
    };

    for (const [role, aliases] of Object.entries(ROLE_ALIASES)) {
        const matchedDir = charSubdirs.find((d) => {
            const lower = d.toLowerCase();
            return aliases.some((a) => lower === a || lower === `sprites-${a}` || lower.includes(a));
        });
        if (!matchedDir) continue;
        const dirFull = join(charParent, matchedDir);
        const files = listFiles(dirFull, IMAGE_EXTS);

        for (const [pose, poseAliases] of Object.entries(POSE_ALIASES)) {
            const pair = pickPosePair(files, poseAliases, excludePrefixes[role]);
            if (pair) {
                manifest.characters[role][pose] = {
                    idle: toAssetUrl(assetsDir, join(dirFull, pair.idle)),
                    talking: toAssetUrl(assetsDir, join(dirFull, pair.talking)),
                };
                manifest.count++;
            }
        }
    }

    // 2. Backgrounds: assets/backgrounds/ or root files (defenseempty.png, prosecutorempty.png, judgestand.png, witnessempty.png)
    const bgDir = join(assetsDir, "backgrounds");
    const bgPool = existsSync(bgDir)
        ? listFiles(bgDir, IMAGE_EXTS).map((f) => ({ ...f, dir: bgDir }))
        : rootImages.map((f) => ({ ...f, dir: assetsDir }));

    const bgPatterns = {
        defense: ["defenseempty", /^defense$/],
        prosecution: ["prosecutorempty", /^prosecution$/, /^prosecutor$/],
        judge: ["judgestand", /^judge$/],
        witness: ["witnessempty", "witness_stand", /^witness$/],
        wide: ["courtroomoverview", "courtroom_clean", /^wide$/],
    };
    for (const [role, patterns] of Object.entries(bgPatterns)) {
        const hit = findFileByPatterns(bgPool, patterns);
        if (hit) {
            manifest.backgrounds[role] = toAssetUrl(assetsDir, join(hit.dir, hit.name));
            manifest.count++;
        }
    }

    // 3. Callout GIFs (objection.gif, holdit.gif, takethat.gif)
    const calloutPatterns = {
        OBJECTION: [/^objection$/],
        HOLD_IT: [/^holdit$/, /^hold[_-]?it$/],
        TAKE_THAT: [/^takethat$/, /^take[_-]?that$/],
    };
    for (const [key, patterns] of Object.entries(calloutPatterns)) {
        const hit = findFileByPatterns(rootImages, patterns);
        if (hit) {
            manifest.callouts[key] = toAssetUrl(assetsDir, join(assetsDir, hit.name));
            manifest.count++;
        }
    }

    // 3b. DS UI & foreground desk props (textbox4.png, arrow.png, defense bench, witness_stand.png)
    const uiPatterns = {
        textbox: [/^textbox\d*$/, /textbox/],
        arrow: [/^arrow$/],
        defenseBench: [/defense\s*bench/, /defensedesk/],
        witnessStand: [/^witness_stand$/, /witnessdesk/],
    };
    for (const [key, patterns] of Object.entries(uiPatterns)) {
        const hit = findFileByPatterns(rootImages, patterns);
        if (hit) {
            manifest.ui[key] = toAssetUrl(assetsDir, join(assetsDir, hit.name));
            manifest.count++;
        }
    }

    // 4. Music: assets/music/ or root MP3s
    const musicDir = join(assetsDir, "music");
    const musicPool = existsSync(musicDir)
        ? listFiles(musicDir, AUDIO_EXTS).map((f) => ({ ...f, dir: musicDir }))
        : rootAudio.map((f) => ({ ...f, dir: assetsDir }));

    const musicPatterns = {
        trial: ["turnabout courtroom", "trial", "examination"],
        lounge: ["logic and trick", "lounge", "lobby"],
        pursuit: ["pressing pursuit", "cornered", "pursuit", "allegro"],
        suspense: ["suspense"],
        victory: ["won the lawsuit", "victory", "variation", "logic and trick"],
    };
    for (const [mood, patterns] of Object.entries(musicPatterns)) {
        const hit = findFileByPatterns(musicPool, patterns);
        if (hit) {
            manifest.music[mood] = toAssetUrl(assetsDir, join(hit.dir, hit.name));
            manifest.count++;
        }
    }

    // 5. Sound effects + voice clips: assets/sounds/, assets/sfx/, assets/sfx general/, and root voice MP3s
    const sfxDirs = rootEntries
        .filter((e) => /^(sounds|sfx|sfx general)$/i.test(e))
        .map((e) => join(assetsDir, e))
        .filter((p) => {
            try { return statSync(p).isDirectory(); } catch { return false; }
        });

    const sfxPool = [
        ...rootAudio.map((f) => ({ ...f, dir: assetsDir })),
        ...sfxDirs.flatMap((d) => listFiles(d, AUDIO_EXTS).map((f) => ({ ...f, dir: d }))),
    ];

    const sfxPatterns = {
        objection_defense: ["phoenix - objection", "phoenix-objection"],
        objection_prosecution: ["edgeworth", "payne - objection"],
        objection: [/^sfx-objection$/, /^objection$/],
        holdit: ["holdit", "hold_it", "hold-it"],
        takethat: ["takethat", "take_that", "take-that"],
        deskslam: ["sfx-deskslam", "deskslam", "desk"],
        gavel: ["sfx-gavel", "gavel"],
        shock: ["sfx-dramapound", "sfx-realization", "sfx-stab", "shock", "damage"],
        evidence: ["sfx-evidenceshoop", "evidence", "shoop"],
        guilty: ["sfx-guilty", "guilty"],
        blip_male: ["sfx-blipmale", "blip_male", "blipmale"],
        blip_female: ["sfx-blipfemale", "blip_female", "blipfemale"],
    };
    for (const [key, patterns] of Object.entries(sfxPatterns)) {
        const hit = findFileByPatterns(sfxPool, patterns);
        if (hit) {
            manifest.sounds[key] = toAssetUrl(assetsDir, join(hit.dir, hit.name));
            manifest.count++;
        }
    }

    // 6. Optional Ace Attorney dialogue font (igiari/Igiari.woff or .ttf)
    const igiariDir = join(assetsDir, "igiari");
    if (existsSync(igiariDir)) {
        const fonts = listFiles(igiariDir, new Set([".woff2", ".woff", ".ttf", ".otf"]));
        const preferred = fonts.find((f) => f.ext === ".woff2")
            || fonts.find((f) => f.ext === ".woff")
            || fonts.find((f) => f.ext === ".ttf")
            || fonts[0];
        if (preferred) {
            manifest.fontUrl = toAssetUrl(assetsDir, join(igiariDir, preferred.name));
            manifest.count++;
        }
    }

    manifest.customPackActive = manifest.count > 0;
    return manifest;
}

export function resolveSafeAssetPath(assetsDir, urlPath) {
    if (!assetsDir) return null;
    const rel = decodeURIComponent(urlPath.replace(/^\/assets\//, ""));
    const full = resolve(assetsDir, rel);
    if (!full.startsWith(assetsDir + sep)) return null;
    if (!existsSync(full)) return null;
    try {
        if (!statSync(full).isFile()) return null;
    } catch {
        return null;
    }
    return full;
}
