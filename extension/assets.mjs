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
                    /^(sprites-|characters|character|backgrounds|bg|fg|exclamations|textbox|music|sounds|sound|sfx|defenseempty\.png)/i.test(s)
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

        const idle = matches.find((f) => f.lower.endsWith("-idle") || f.lower.endsWith("(a)"))
            || matches.find((f) => !f.lower.endsWith("-talk") && !f.lower.endsWith("(b)"))
            || matches[0];
        const talking = matches.find((f) => f.lower.endsWith("-talk") || f.lower.endsWith("(b)"))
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
        nameFontUrl: null,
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

    // 2. Backgrounds: assets/bg/, assets/backgrounds/, or root files
    const bgDir = [join(assetsDir, "bg"), join(assetsDir, "backgrounds")].find((d) => existsSync(d));
    const bgPool = bgDir
        ? listFiles(bgDir, IMAGE_EXTS).map((f) => ({ ...f, dir: bgDir }))
        : rootImages.map((f) => ({ ...f, dir: assetsDir }));

    const bgPatterns = {
        panoramic: [/^bg_main$/],
        action: [/^bg_action$/],
        defense: ["defenseempty", /^defense$/],
        prosecution: ["prosecutorempty", /^prosecution$/, /^prosecutor$/],
        judge: [/^bg_judge$/, "judgestand", /^judge$/],
        witness: ["witnessempty", "witness_stand", /^witness$/],
        wide: [/^bg_court$/, "courtroomoverview", "courtroom_clean", /^wide$/],
    };
    for (const [role, patterns] of Object.entries(bgPatterns)) {
        const hit = findFileByPatterns(bgPool, patterns);
        if (hit) {
            manifest.backgrounds[role] = toAssetUrl(assetsDir, join(hit.dir, hit.name));
            manifest.count++;
        }
    }

    // 3. Callout GIFs (exclamations/ or root: objection.gif, holdit.gif, takethat.gif)
    const exclamDir = join(assetsDir, "exclamations");
    const calloutPool = existsSync(exclamDir)
        ? listFiles(exclamDir, IMAGE_EXTS).map((f) => ({ ...f, dir: exclamDir }))
        : rootImages.map((f) => ({ ...f, dir: assetsDir }));

    const calloutPatterns = {
        OBJECTION: [/^objection$/],
        HOLD_IT: [/^holdit$/, /^hold[_-]?it$/],
        TAKE_THAT: [/^takethat$/, /^take[_-]?that$/],
        GUILTY: [/^guilty$/],
        NOT_GUILTY: [/^notguilty$/, /^not[_-]?guilty$/],
        GOTCHA: [/^gotcha$/],
        EUREKA: [/^eureka$/],
        SILENCE: [/^silence$/],
        OVERRULED: [/^overruled$/],
    };
    for (const [key, patterns] of Object.entries(calloutPatterns)) {
        const hit = findFileByPatterns(calloutPool, patterns);
        if (hit) {
            manifest.callouts[key] = toAssetUrl(assetsDir, join(hit.dir, hit.name));
            manifest.count++;
        }
    }

    // 3b. DS UI & foreground desk props (fg/, textbox/, or root)
    const fgDir = join(assetsDir, "fg");
    const tbDir = join(assetsDir, "textbox");
    const fgPool = existsSync(fgDir) ? listFiles(fgDir, IMAGE_EXTS).map((f) => ({ ...f, dir: fgDir })) : [];
    const tbPool = existsSync(tbDir) ? listFiles(tbDir, IMAGE_EXTS).map((f) => ({ ...f, dir: tbDir })) : [];
    const rootPool = rootImages.map((f) => ({ ...f, dir: assetsDir }));

    const uiSpecs = [
        ["mainbox", tbPool, [/^mainbox$/]],
        ["nametagLeft", tbPool, [/^nametag_left$/]],
        ["nametagCenter", tbPool, [/^nametag_center$/]],
        ["nametagRight", tbPool, [/^nametag_right$/]],
        ["textbox", rootPool, [/^textbox\d*$/, /textbox/]],
        ["arrow", [...tbPool, ...rootPool], [/^arrow$/]],
        ["defenseBench", [...fgPool, ...rootPool], [/^pr_bench$/, /^aj_bench_left$/, /defense\s*bench/, /defensedesk/]],
        ["witnessStand", [...fgPool, ...rootPool], [/^witness_stand$/, /witnessdesk/]],
    ];
    for (const [key, pool, patterns] of uiSpecs) {
        const hit = findFileByPatterns(pool, patterns);
        if (hit) {
            manifest.ui[key] = toAssetUrl(assetsDir, join(hit.dir, hit.name));
            if (key === "defenseBench" && hit.dir === fgDir) manifest.ui.benchFullFrame = true;
            if (key === "witnessStand" && hit.dir === fgDir) manifest.ui.witnessStandCentered = true;
            manifest.count++;
        }
    }

    // 4. Music: assets/music/pwr/, assets/music/, or root MP3s
    const musicDirs = [join(assetsDir, "music", "pwr"), join(assetsDir, "music")].filter((d) => existsSync(d));
    const musicPool = musicDirs.length
        ? musicDirs.flatMap((d) => listFiles(d, AUDIO_EXTS).map((f) => ({ ...f, dir: d })))
        : rootAudio.map((f) => ({ ...f, dir: assetsDir }));

    const musicPatterns = {
        trial: [/^trial$/, "turnabout courtroom", "trial", "examination"],
        lounge: [/^cross-moderato$/, "logic and trick", "lounge", "lobby"],
        pursuit: [/^press$/, /^pursuit$/, "pressing pursuit", "cornered", "pursuit", "allegro"],
        suspense: [/^objection$/, "suspense"],
        victory: ["won the lawsuit", "victory", "variation", /^objection$/, "logic and trick"],
    };
    for (const [mood, patterns] of Object.entries(musicPatterns)) {
        const hit = findFileByPatterns(musicPool, patterns);
        if (hit) {
            manifest.music[mood] = toAssetUrl(assetsDir, join(hit.dir, hit.name));
            manifest.count++;
        }
    }

    // 5. Sound effects + voice clips: exclamations/, sound/, sounds/, sfx/, sfx general/, root
    const sfxDirs = rootEntries
        .filter((e) => /^(exclamations|sound|sounds|sfx|sfx general)$/i.test(e))
        .map((e) => join(assetsDir, e))
        .filter((p) => {
            try { return statSync(p).isDirectory(); } catch { return false; }
        });

    const sfxPool = [
        ...sfxDirs.flatMap((d) => listFiles(d, AUDIO_EXTS).map((f) => ({ ...f, dir: d }))),
        ...rootAudio.map((f) => ({ ...f, dir: assetsDir })),
    ];

    const sfxPatterns = {
        objection_defense: [/^objection-phoenix$/, "phoenix - objection", "phoenix-objection"],
        objection_prosecution: [/^objection-edgeworth$/, "edgeworth", "payne - objection"],
        holdit_defense: [/^holdit-phoenix$/],
        holdit_prosecution: [/^holdit-edgeworth$/],
        takethat_defense: [/^takethat-phoenix$/],
        takethat_prosecution: [/^takethat-edgeworth$/],
        objection: [/^objection-generic$/, /^sfx-objection$/, /^objection$/],
        holdit: [/^holdit-phoenix$/, "holdit", "hold_it", "hold-it"],
        takethat: [/^takethat-phoenix$/, "takethat", "take_that", "take-that"],
        deskslam: [/^sfx-deskslam$/, "deskslam", "desk"],
        gavel: [/^sfx-gavel$/, "gavel"],
        shock: [/^sfx-dramapound$/, /^sfx-realization$/, /^sfx-stab$/, "shock", "damage"],
        evidence: [/^sfx-evidenceshoop$/, "evidence", "shoop"],
        guilty: [/^sfx-guilty$/, "guilty"],
        blip_male: [/^sfx-blipmale$/, "blip_male", "blipmale"],
        blip_female: [/^sfx-blipfemale$/, "blip_female", "blipfemale"],
    };
    for (const [key, patterns] of Object.entries(sfxPatterns)) {
        const hit = findFileByPatterns(sfxPool, patterns);
        if (hit) {
            manifest.sounds[key] = toAssetUrl(assetsDir, join(hit.dir, hit.name));
            manifest.count++;
        }
    }

    // 6. Optional Ace Attorney dialogue & nameplate fonts (Igiari + ace-name)
    const fontExts = new Set([".woff2", ".woff", ".ttf", ".otf"]);
    const igiariDir = [join(assetsDir, "textbox", "font", "igiari"), join(assetsDir, "igiari")].find((d) => existsSync(d));
    if (igiariDir) {
        const fonts = listFiles(igiariDir, fontExts);
        const preferred = fonts.find((f) => f.lower === "igiari" && f.ext === ".woff2")
            || fonts.find((f) => f.lower === "igiari" && f.ext === ".woff")
            || fonts.find((f) => f.lower === "igiari" && f.ext === ".ttf")
            || fonts.find((f) => f.ext === ".woff")
            || fonts[0];
        if (preferred) {
            manifest.fontUrl = toAssetUrl(assetsDir, join(igiariDir, preferred.name));
            manifest.count++;
        }
    }
    const nameFontDir = [join(assetsDir, "textbox", "font", "ace-name"), join(assetsDir, "ace-name")].find((d) => existsSync(d));
    if (nameFontDir) {
        const fonts = listFiles(nameFontDir, fontExts);
        const preferred = fonts.find((f) => f.lower.includes("ace-name")) || fonts[0];
        if (preferred) {
            manifest.nameFontUrl = toAssetUrl(assetsDir, join(nameFontDir, preferred.name));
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
