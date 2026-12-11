// Original retro pixel-art SVG sprites for the 4 courtroom archetypes.
// Used whenever no custom local sprite pack is present in assets/.

function mouthSvg(talking, shocked, x = 80, y = 84) {
    if (shocked) {
        return `<ellipse cx="${x}" cy="${y + 2}" rx="8" ry="10" fill="#5c1212" stroke="#1a1a1a" stroke-width="2"/>
                <rect x="${x - 5}" y="${y - 6}" width="10" height="3" fill="#fff"/>`;
    }
    if (talking) {
        return `<rect x="${x - 7}" y="${y - 2}" width="14" height="8" rx="3" fill="#6b1d1d" stroke="#1a1a1a" stroke-width="2"/>
                <rect x="${x - 5}" y="${y - 1}" width="10" height="2" fill="#fff"/>`;
    }
    return `<path d="M ${x - 7} ${y} Q ${x} ${y + 4} ${x + 7} ${y}" fill="none" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`;
}

function sweatDrops(x = 104, y = 52) {
    return `<path d="M ${x} ${y} Q ${x + 5} ${y + 8} ${x} ${y + 13} Q ${x - 5} ${y + 8} ${x} ${y} Z" fill="#7dd3fc" stroke="#0284c7" stroke-width="1.5"/>
            <path d="M ${x + 10} ${y + 10} Q ${x + 14} ${y + 16} ${x + 10} ${y + 20} Q ${x + 6} ${y + 16} ${x + 10} ${y + 10} Z" fill="#7dd3fc" stroke="#0284c7" stroke-width="1.5"/>`;
}

export function renderBuiltInSprite(role, pose = "normal", talking = false) {
    const shocked = pose === "shocked";
    const pointing = pose === "pointing";
    const deskslam = pose === "deskslam";
    const thinking = pose === "thinking";
    const gavel = pose === "gavel";

    if (role === "defense") {
        // Defense Attorney (Copilot): Spiky dark hair, royal blue suit, red tie, gold attorney badge
        return `<svg viewBox="0 0 180 180" width="220" height="220" xmlns="http://www.w3.org/2000/svg">
            <!-- Shoulders & Blue Suit -->
            <path d="M 32 180 L 42 114 Q 88 102 136 114 L 148 180 Z" fill="#1d4ed8" stroke="#0f172a" stroke-width="3"/>
            <!-- White shirt & red tie -->
            <polygon points="75,110 105,110 90,152" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
            <polygon points="86,114 94,114 96,154 90,162 84,154" fill="#dc2626" stroke="#0f172a" stroke-width="2"/>
            <!-- Gold Attorney Badge -->
            <circle cx="62" cy="136" r="5" fill="#fbbf24" stroke="#78350f" stroke-width="1.5"/>
            <!-- Neck -->
            <rect x="81" y="94" width="18" height="20" fill="#f5c6a5" stroke="#0f172a" stroke-width="2"/>
            <!-- Head -->
            <ellipse cx="90" cy="70" rx="28" ry="30" fill="#f8d2b4" stroke="#0f172a" stroke-width="3"/>
            <!-- Spiky Defense Hair -->
            <path d="M 60 66 L 42 52 L 62 48 L 46 32 L 72 38 L 68 18 L 92 34 L 112 20 L 110 40 L 128 38 L 118 56 Q 116 44 90 42 Q 66 44 60 66 Z" fill="#111827" stroke="#030712" stroke-width="2.5" stroke-linejoin="round"/>
            <!-- Eyebrows -->
            ${shocked
                ? `<path d="M 70 55 L 83 60 M 97 60 L 110 55" stroke="#111827" stroke-width="3" stroke-linecap="round"/>`
                : `<path d="M 70 59 L 85 62 M 95 62 L 110 59" stroke="#111827" stroke-width="3.5" stroke-linecap="round"/>`}
            <!-- Eyes -->
            <ellipse cx="78" cy="68" rx="4.5" ry="${shocked ? 6 : 4}" fill="#fff" stroke="#111827" stroke-width="2"/>
            <circle cx="${thinking ? 76 : 79}" cy="68" r="2.2" fill="#111827"/>
            <ellipse cx="102" cy="68" rx="4.5" ry="${shocked ? 6 : 4}" fill="#fff" stroke="#111827" stroke-width="2"/>
            <circle cx="${thinking ? 100 : 103}" cy="68" r="2.2" fill="#111827"/>
            <!-- Mouth -->
            ${mouthSvg(talking, shocked, 90, 84)}
            ${shocked ? sweatDrops(120, 52) : ""}
            <!-- Pose Arm -->
            ${pointing ? `
                <path d="M 122 132 L 166 116 L 168 126 L 126 146 Z" fill="#1d4ed8" stroke="#0f172a" stroke-width="2.5"/>
                <rect x="160" y="113" width="16" height="8" rx="3" fill="#f8d2b4" stroke="#0f172a" stroke-width="2"/>
            ` : ""}
            ${deskslam ? `
                <ellipse cx="52" cy="172" rx="14" ry="8" fill="#f8d2b4" stroke="#0f172a" stroke-width="2.5"/>
                <ellipse cx="128" cy="172" rx="14" ry="8" fill="#f8d2b4" stroke="#0f172a" stroke-width="2.5"/>
            ` : ""}
            ${thinking ? `
                <circle cx="116" cy="94" r="7" fill="#f8d2b4" stroke="#0f172a" stroke-width="2"/>
            ` : ""}
        </svg>`;
    }

    if (role === "prosecution") {
        // Prosecutor (User): Silver-grey parted hair, burgundy coat, ruffled white cravat
        return `<svg viewBox="0 0 180 180" width="220" height="220" xmlns="http://www.w3.org/2000/svg">
            <!-- Burgundy Suit -->
            <path d="M 32 180 L 42 114 Q 90 100 138 114 L 148 180 Z" fill="#881337" stroke="#0f172a" stroke-width="3"/>
            <!-- Ruffled White Cravat -->
            <path d="M 76 112 L 104 112 L 108 136 L 98 134 L 102 152 L 90 158 L 78 152 L 82 134 L 72 136 Z" fill="#f8fafc" stroke="#334155" stroke-width="2"/>
            <!-- Neck -->
            <rect x="81" y="94" width="18" height="20" fill="#f5c6a5" stroke="#0f172a" stroke-width="2"/>
            <!-- Head -->
            <ellipse cx="90" cy="70" rx="27" ry="30" fill="#f8d2b4" stroke="#0f172a" stroke-width="3"/>
            <!-- Silver-grey parted prosecutor hair -->
            <path d="M 58 70 Q 56 32 90 30 Q 124 32 122 70 Q 112 46 92 48 Q 74 46 58 70 Z" fill="#94a3b8" stroke="#1e293b" stroke-width="2.5"/>
            <path d="M 90 32 L 84 52 M 90 32 L 98 50" stroke="#475569" stroke-width="2"/>
            <!-- Sharp Eyebrows -->
            <path d="M 68 58 L 84 63 M 96 63 L 112 58" stroke="#334155" stroke-width="3" stroke-linecap="round"/>
            <!-- Eyes -->
            <ellipse cx="78" cy="68" rx="4.5" ry="3.5" fill="#fff" stroke="#0f172a" stroke-width="2"/>
            <circle cx="77" cy="68" r="2" fill="#0f172a"/>
            <ellipse cx="102" cy="68" rx="4.5" ry="3.5" fill="#fff" stroke="#0f172a" stroke-width="2"/>
            <circle cx="101" cy="68" r="2" fill="#0f172a"/>
            <!-- Mouth -->
            ${mouthSvg(talking, shocked, 90, 84)}
            ${shocked ? sweatDrops(54, 52) : ""}
            <!-- Pointing left (towards Defense) -->
            ${pointing ? `
                <path d="M 58 132 L 16 116 L 14 126 L 54 146 Z" fill="#881337" stroke="#0f172a" stroke-width="2.5"/>
                <rect x="4" y="113" width="16" height="8" rx="3" fill="#f8d2b4" stroke="#0f172a" stroke-width="2"/>
            ` : ""}
            ${deskslam ? `
                <ellipse cx="52" cy="172" rx="14" ry="8" fill="#f8d2b4" stroke="#0f172a" stroke-width="2.5"/>
            ` : ""}
        </svg>`;
    }

    if (role === "judge") {
        // Judge: Black robe, glorious white beard, bald crown, wooden gavel
        return `<svg viewBox="0 0 180 180" width="220" height="220" xmlns="http://www.w3.org/2000/svg">
            <!-- Black Robe -->
            <path d="M 24 180 L 38 112 Q 90 100 142 112 L 156 180 Z" fill="#1e293b" stroke="#020617" stroke-width="3"/>
            <polygon points="78,112 102,112 90,140" fill="#f8fafc"/>
            <!-- Head -->
            <ellipse cx="90" cy="64" rx="28" ry="29" fill="#f5c6a5" stroke="#0f172a" stroke-width="3"/>
            <!-- Side white hair tufts -->
            <ellipse cx="62" cy="64" rx="6" ry="10" fill="#e2e8f0" stroke="#475569" stroke-width="2"/>
            <ellipse cx="118" cy="64" rx="6" ry="10" fill="#e2e8f0" stroke="#475569" stroke-width="2"/>
            <!-- Thick White Eyebrows -->
            <path d="M 68 54 L 84 56 M 96 56 L 112 54" stroke="#f8fafc" stroke-width="5" stroke-linecap="round"/>
            <!-- Eyes -->
            <circle cx="77" cy="63" r="3" fill="#0f172a"/>
            <circle cx="103" cy="63" r="3" fill="#0f172a"/>
            <!-- Glorious White Beard -->
            <path d="M 62 74 Q 62 114 90 120 Q 118 114 118 74 Q 104 82 90 80 Q 76 82 62 74 Z" fill="#f1f5f9" stroke="#475569" stroke-width="2.5"/>
            <!-- Mouth inside beard -->
            ${mouthSvg(talking, shocked, 90, 86)}
            <!-- Wooden Gavel -->
            <g transform="${gavel ? "translate(132,126) rotate(-25)" : "translate(136,144) rotate(10)"}">
                <rect x="-4" y="0" width="8" height="32" rx="2" fill="#92400e" stroke="#451a03" stroke-width="2"/>
                <rect x="-16" y="-10" width="32" height="14" rx="3" fill="#b45309" stroke="#451a03" stroke-width="2"/>
            </g>
        </svg>`;
    }

    // Witness (Sub-agent): Detective trench coat, visor/badge, enthusiastic expression
    return `<svg viewBox="0 0 180 180" width="220" height="220" xmlns="http://www.w3.org/2000/svg">
        <!-- Green Trench Coat -->
        <path d="M 32 180 L 42 114 Q 90 102 138 114 L 148 180 Z" fill="#15803d" stroke="#052e16" stroke-width="3"/>
        <polygon points="74,112 106,112 90,148" fill="#fef3c7" stroke="#0f172a" stroke-width="2"/>
        <rect x="86" y="114" width="8" height="30" fill="#0f172a"/>
        <!-- Neck & Head -->
        <rect x="81" y="94" width="18" height="20" fill="#f5c6a5" stroke="#0f172a" stroke-width="2"/>
        <ellipse cx="90" cy="70" rx="27" ry="29" fill="#f8d2b4" stroke="#0f172a" stroke-width="3"/>
        <!-- Messy Hair + Detective Cap -->
        <path d="M 60 62 Q 62 34 90 34 Q 118 34 120 62 Z" fill="#451a03" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="64" y="42" width="52" height="10" rx="3" fill="#047857" stroke="#052e16" stroke-width="2"/>
        <!-- Band-aid on cheek -->
        <rect x="102" y="75" width="12" height="5" rx="1" fill="#fde68a" stroke="#b45309" stroke-width="1"/>
        <!-- Eyes -->
        <circle cx="78" cy="67" r="3.5" fill="#0f172a"/>
        <circle cx="102" cy="67" r="3.5" fill="#0f172a"/>
        <!-- Mouth -->
        ${mouthSvg(talking, shocked, 90, 84)}
        ${shocked ? sweatDrops(118, 52) : ""}
    </svg>`;
}
