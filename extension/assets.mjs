// Optional local custom asset pack scanner.
// Scans an `assets/` folder (either $COPILOT_ACE_ATTORNEY_ASSETS or <extDir>/assets)
// so users can drop in their own sprites, backgrounds, music, and SFX without
// bundling any third-party copyrighted assets in this repository.

import { existsSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";

const IMAGE_EXTS = new Set([".gif", ".png", ".webp", ".jpg", ".jpeg", ".svg"]);
const AUDIO_EXTS = new Set([".mp3", ".ogg", ".wav", ".m4a"]);

// Maps common character folder aliases (including objection_engine naming) to courtroom roles
const ROLE_ALIASES = {
    defense: ["defense", "phoenix", "apollo", "athena", "wright"],
    prosecution: ["prosecution", "edgeworth", "franziska", "godot", "klavier", "blackquill"],
    judge: ["judge"],
    witness: ["witness", "gumshoe", "maya", "larry", "payne", "ema", "pearl"],
};

const POSE_ALIASES = {
    normal: ["normal", "idle", "stand", "neutral", "default"],
    talking: ["talking", "talk", "speak", "speaking"],
    deskslam: ["deskslam", "slam", "desk", "confident", "smug"],
    pointing: ["pointing", "point", "objection", "finger"],
    shocked: ["shocked", "damage", "sweat", "sweating", "panic", "scared"],
    thinking: ["thinking", "think", "paper", "read", "document"],
    confident: ["confident", "smug", "smile", "grin", "happy", "nod"],
    gavel: ["gavel", "hammer", "warning", "stern"],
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
};

export function getMimeType(filePath) {
    return MIME_TYPES[extname(filePath).toLowerCase()] || "application/octet-stream";
}

export function resolveAssetsDir(extensionDir) {
    if (process.env.COPILOT_ACE_ATTORNEY_ASSETS && existsSync(process.env.COPILOT_ACE_ATTORNEY_ASSETS)) {
        return resolve(process.env.COPILOT_ACE_ATTORNEY_ASSETS);
    }
    const localAssets = resolve(extensionDir, "assets");
    if (existsSync(localAssets)) {
        return localAssets;
    }
    return null;
}

function safeReaddir(dir) {
    try {
        return readdirSync(dir);
    } catch {
        return [];
    }
}

function findMatchingFiles(dir, allowedExts) {
    const out = {};
    for (const entry of safeReaddir(dir)) {
        const full = join(dir, entry);
        try {
            if (!statSync(full).isFile()) continue;
        } catch {
            continue;
        }
        const ext = extname(entry).toLowerCase();
        if (!allowedExts.has(ext)) continue;
        const base = entry.slice(0, -ext.length).toLowerCase();
        out[base] = entry;
    }
    return out;
}

function pickByAlias(fileMap, aliases) {
    for (const alias of aliases) {
        if (fileMap[alias]) return fileMap[alias];
        // Partial match (e.g., "phoenix-pointing.gif" matches "pointing")
        const partial = Object.keys(fileMap).find((k) => k.includes(alias));
        if (partial) return fileMap[partial];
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
        music: {},
        sounds: {},
        count: 0,
    };

    if (!assetsDir) return manifest;

    // 1. Scan character sprites in assets/characters/<role> or assets/character/<role>
    const charRoot = ["characters", "character", "sprites"]
        .map((d) => join(assetsDir, d))
        .find((d) => existsSync(d));

    if (charRoot) {
        const subdirs = safeReaddir(charRoot).filter((d) => {
            try {
                return statSync(join(charRoot, d)).isDirectory();
            } catch {
                return false;
            }
        });
        const charRootRel = charRoot.slice(assetsDir.length + 1).split(sep).join("/");

        for (const [role, aliases] of Object.entries(ROLE_ALIASES)) {
            const matchedDir = subdirs.find((d) => aliases.some((a) => d.toLowerCase().includes(a)));
            if (!matchedDir) continue;
            const files = findMatchingFiles(join(charRoot, matchedDir), IMAGE_EXTS);
            for (const [pose, poseAliases] of Object.entries(POSE_ALIASES)) {
                const file = pickByAlias(files, poseAliases);
                if (file) {
                    manifest.characters[role][pose] = `/assets/${charRootRel}/${encodeURIComponent(matchedDir)}/${encodeURIComponent(file)}`;
                    manifest.count++;
                }
            }
        }
    }

    // 2. Scan backgrounds in assets/backgrounds/
    const bgDir = join(assetsDir, "backgrounds");
    if (existsSync(bgDir)) {
        const files = findMatchingFiles(bgDir, IMAGE_EXTS);
        for (const role of ["defense", "prosecution", "judge", "witness", "wide"]) {
            const file = pickByAlias(files, [role]);
            if (file) {
                manifest.backgrounds[role] = `/assets/backgrounds/${encodeURIComponent(file)}`;
                manifest.count++;
            }
        }
    }

    // 3. Scan music in assets/music/
    const musicDir = join(assetsDir, "music");
    if (existsSync(musicDir)) {
        const files = findMatchingFiles(musicDir, AUDIO_EXTS);
        const musicAliases = {
            lounge: ["lounge", "lobby", "idle"],
            trial: ["trial", "court", "courtroom", "examination"],
            pursuit: ["pursuit", "cornered", "allegro", "objection"],
            victory: ["victory", "won", "verdict", "congratulations"],
        };
        for (const [mood, aliases] of Object.entries(musicAliases)) {
            const file = pickByAlias(files, aliases);
            if (file) {
                manifest.music[mood] = `/assets/music/${encodeURIComponent(file)}`;
                manifest.count++;
            }
        }
    }

    // 4. Scan sound effects in assets/sounds/ or assets/sfx/
    const sfxDir = ["sounds", "sfx"].map((d) => join(assetsDir, d)).find((d) => existsSync(d));
    if (sfxDir) {
        const sfxRel = sfxDir.slice(assetsDir.length + 1).split(sep).join("/");
        const files = findMatchingFiles(sfxDir, AUDIO_EXTS);
        const sfxAliases = {
            objection: ["objection"],
            holdit: ["holdit", "hold_it", "hold-it"],
            takethat: ["takethat", "take_that", "take-that"],
            deskslam: ["deskslam", "desk", "slam", "smack"],
            gavel: ["gavel", "hammer", "bang"],
            shock: ["shock", "damage", "dramapound", "stab", "realization"],
            evidence: ["evidence", "shooop", "present", "whoosh"],
            blip_male: ["blip_male", "male", "blip"],
            blip_female: ["blip_female", "female"],
        };
        for (const [key, aliases] of Object.entries(sfxAliases)) {
            const file = pickByAlias(files, aliases);
            if (file) {
                manifest.sounds[key] = `/assets/${sfxRel}/${encodeURIComponent(file)}`;
                manifest.count++;
            }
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
