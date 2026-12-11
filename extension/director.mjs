// Maps Copilot CLI session events into Ace Attorney courtroom beats.

const MAX_BOX_CHARS = 115;

const OBJECTION_RE = /\b(no|wrong|nope|wait|hold on|actually|error|bug|fail|failed|broken|crash|don't|do not|stop|incorrect|contradiction|lie|objection)\b/i;
const HOLD_IT_RE = /(\?|why|how|what if|are you sure|wait a|explain|clarify|hold it)/i;
const TAKE_THAT_RE = /\b(fixed|solved|found it|here is|here's|proof|evidence|verified|passes|passed|done|implemented|take that|caught)\b/i;
const SHOCK_RE = /\b(exception|fatal|panic|uncaught|failed|cannot|denied|rejected|crash|oops|uh oh)\b/i;

export function cleanTextForCourt(raw) {
    if (!raw || typeof raw !== "string") return "";
    return raw
        .replace(/```(\w*)\n[\s\S]*?```/g, (_, lang) => `[${lang ? lang.toUpperCase() + " " : ""}EXHIBIT]`)
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[*_`#>~]+/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

export function splitIntoBoxes(text, maxChars = MAX_BOX_CHARS) {
    const cleaned = cleanTextForCourt(text);
    if (!cleaned) return [];
    if (cleaned.length <= maxChars) return [cleaned];

    const sentences = cleaned.match(/[^.!?]+[.!?]*\s*/g) || [cleaned];
    const boxes = [];
    let current = "";

    for (const rawSentence of sentences) {
        const sentence = rawSentence.trim();
        if (!sentence) continue;

        if ((current + " " + sentence).trim().length <= maxChars) {
            current = (current + " " + sentence).trim();
        } else {
            if (current) boxes.push(current);
            if (sentence.length <= maxChars) {
                current = sentence;
            } else {
                const words = sentence.split(/\s+/);
                let chunk = "";
                for (const word of words) {
                    if ((chunk + " " + word).trim().length <= maxChars) {
                        chunk = (chunk + " " + word).trim();
                    } else {
                        if (chunk) boxes.push(chunk);
                        chunk = word.slice(0, maxChars);
                    }
                }
                current = chunk;
            }
        }
    }
    if (current) boxes.push(current);

    if (boxes.length > 4) {
        const trimmed = boxes.slice(0, 4);
        trimmed[3] = trimmed[3].replace(/[.!?]*$/, "") + "... (see court record)";
        return trimmed;
    }
    return boxes;
}

function summarizeToolArgs(toolName, args) {
    if (!args || typeof args !== "object") return toolName;
    if (args.path) return `${toolName}: ${String(args.path).split("/").slice(-2).join("/")}`;
    if (args.command) return `${toolName}: ${String(args.command).slice(0, 48)}`;
    if (args.pattern) return `${toolName}: /${String(args.pattern).slice(0, 36)}/`;
    if (args.description) return `${toolName}: ${String(args.description).slice(0, 48)}`;
    if (args.query) return `${toolName}: "${String(args.query).slice(0, 40)}"`;
    return toolName;
}

let beatSeq = 1;
export function makeBeat(fields) {
    return {
        id: `beat-${Date.now()}-${beatSeq++}`,
        timestamp: new Date().toISOString(),
        role: "defense",
        speaker: "Copilot",
        pose: "normal",
        callout: null,
        text: "",
        style: "speech",
        evidence: null,
        sfx: null,
        bgmMood: null,
        shake: false,
        flash: null,
        penaltyDelta: 0,
        ...fields,
    };
}

export function buildEvidenceBeat(items, isFollowUp = false) {
    if (!items || !items.length) return null;
    const uniqueDetails = [];
    const seen = new Set();
    for (const item of items) {
        const key = `${item.toolName}:${item.summary}`;
        if (seen.has(key)) continue;
        seen.add(key);
        uniqueDetails.push(item);
    }
    const count = uniqueDetails.length;
    const first = uniqueDetails[0];
    const preview = uniqueDetails.slice(0, 3).map((i) => i.summary).join(", ");
    const extra = count > 3 ? ` (+${count - 3} more)` : "";
    const detailStr = `${preview}${extra}`;

    const icon = count === 1
        ? first.icon
        : uniqueDetails.some((i) => i.toolName === "edit" || i.toolName === "create")
            ? "📝"
            : uniqueDetails.some((i) => i.toolName === "bash")
                ? "⚡"
                : "📁";

    const title = count === 1 ? first.toolName.toUpperCase() : `${count} EXHIBITS`;
    const text = count === 1
        ? (isFollowUp
            ? `Entering another exhibit into the record: "${first.summary}".`
            : `Your Honor! The defense presents exhibit "${first.summary}" to the court!`)
        : (isFollowUp
            ? `Adding ${count} more exhibits to the record: ${detailStr}.`
            : `Your Honor! The defense submits ${count} exhibits at once: ${detailStr}!`);

    return makeBeat({
        role: "defense",
        speaker: "Copilot",
        kind: "evidence",
        pose: isFollowUp ? "confident" : "pointing",
        callout: isFollowUp ? null : "TAKE_THAT",
        sfx: isFollowUp ? "evidence" : "evidence",
        flash: isFollowUp ? null : "white",
        evidence: {
            title,
            detail: detailStr,
            icon,
        },
        text,
    });
}

export function extractToolEvidence(event) {
    const data = event?.data || {};
    const toolName = data.toolName || "tool";
    if (toolName === "invoke_canvas_action" || toolName === "open_canvas") return null;
    const summary = summarizeToolArgs(toolName, data.arguments);
    const icon = toolName === "bash" ? "⚡" : toolName === "edit" || toolName === "create" ? "📝" : "🔍";
    return { toolName, summary, icon };
}

export function eventToBeats(event, state = {}) {
    const type = event?.type;
    const data = event?.data || {};
    const beats = [];

    switch (type) {
        case "session.start": {
            beats.push(makeBeat({
                role: "judge",
                speaker: "Judge",
                pose: "gavel",
                sfx: "gavel",
                bgmMood: "trial",
                shake: true,
                text: "Court is now in session for this Copilot trial! Is the defense ready?",
            }));
            break;
        }

        case "user.message": {
            const content = data.content || data.prompt || "";
            const boxes = splitIntoBoxes(content);
            if (!boxes.length) break;

            const isObjection = OBJECTION_RE.test(content);
            const isHoldIt = !isObjection && HOLD_IT_RE.test(content);

            boxes.forEach((box, idx) => {
                const first = idx === 0;
                beats.push(makeBeat({
                    role: "prosecution",
                    speaker: state.userName || "Prosecutor (You)",
                    pose: first && isObjection ? "pointing" : first && isHoldIt ? "deskslam" : "confident",
                    callout: first && isObjection ? "OBJECTION" : first && isHoldIt ? "HOLD_IT" : null,
                    sfx: first && isObjection ? "objection" : first && isHoldIt ? "holdit" : first ? "deskslam" : null,
                    bgmMood: first && isObjection ? "pursuit" : null,
                    shake: first && (isObjection || isHoldIt),
                    flash: first && isObjection ? "red" : first && isHoldIt ? "white" : null,
                    text: box,
                }));
            });
            break;
        }

        case "assistant.reasoning": {
            const content = data.content || data.text || "";
            const boxes = splitIntoBoxes(content, 145).slice(0, 2);
            for (const box of boxes) {
                beats.push(makeBeat({
                    role: "defense",
                    speaker: "Copilot",
                    pose: "thinking",
                    style: "thought",
                    text: `(${box})`,
                }));
            }
            break;
        }

        case "assistant.message": {
            const content = data.content || "";
            const boxes = splitIntoBoxes(content);
            if (!boxes.length) break;

            const isTakeThat = TAKE_THAT_RE.test(content);
            const isShock = SHOCK_RE.test(content);

            boxes.forEach((box, idx) => {
                const first = idx === 0;
                beats.push(makeBeat({
                    role: "defense",
                    speaker: "Copilot",
                    pose: first && isShock ? "shocked" : first && isTakeThat ? "pointing" : first ? "deskslam" : "normal",
                    callout: first && isTakeThat ? "TAKE_THAT" : null,
                    sfx: first && isTakeThat ? "takethat" : first && isShock ? "shock" : first ? "deskslam" : null,
                    bgmMood: first && isTakeThat ? "pursuit" : null,
                    shake: first && (isTakeThat || isShock),
                    flash: first && isTakeThat ? "gold" : first && isShock ? "red" : null,
                    text: box,
                }));
            });
            break;
        }

        case "tool.execution_start": {
            const item = extractToolEvidence(event);
            if (!item) break;
            beats.push(buildEvidenceBeat([item], false));
            break;
        }

        case "tool.execution_complete": {
            const success = data.success !== false;
            if (!success) {
                const errMsg = cleanTextForCourt(
                    typeof data.error === "string" ? data.error : data.error?.message || "Tool execution failed!"
                ).slice(0, 130);
                beats.push(makeBeat({
                    role: "prosecution",
                    speaker: state.userName || "Prosecutor (You)",
                    pose: "pointing",
                    callout: "OBJECTION",
                    sfx: "objection",
                    bgmMood: "pursuit",
                    shake: true,
                    flash: "red",
                    penaltyDelta: -1,
                    text: `Foolish defense! That exhibit backfired: ${errMsg || "execution failed!"}`,
                }));
            }
            break;
        }

        case "subagent.started": {
            const name = data.agentDisplayName || data.agentName || "Sub-agent";
            beats.push(makeBeat({
                role: "judge",
                speaker: "Judge",
                pose: "gavel",
                callout: "HOLD_IT",
                sfx: "gavel",
                shake: true,
                text: `The court calls witness "${name}" to the stand! State your findings!`,
            }));
            break;
        }

        case "subagent.completed": {
            const name = data.agentDisplayName || data.agentName || "Witness";
            const summary = splitIntoBoxes(data.result || data.summary || "Testimony delivered to the defense.", 145)[0];
            beats.push(makeBeat({
                role: "witness",
                speaker: name,
                pose: "confident",
                style: "testimony",
                sfx: "evidence",
                text: summary || "I've finished investigating, boss!",
            }));
            break;
        }

        case "subagent.failed": {
            const name = data.agentDisplayName || data.agentName || "Witness";
            beats.push(makeBeat({
                role: "witness",
                speaker: name,
                pose: "shocked",
                callout: "OBJECTION",
                sfx: "shock",
                shake: true,
                flash: "red",
                penaltyDelta: -1,
                text: `Gah!! My testimony fell apart! ${cleanTextForCourt(data.error || "").slice(0, 100)}`,
            }));
            break;
        }

        case "permission.requested": {
            const kind = data.permissionRequest?.kind || "action";
            beats.push(makeBeat({
                role: "judge",
                speaker: "Judge",
                pose: "gavel",
                sfx: "gavel",
                shake: true,
                text: `Order! Order! Does the court grant permission for "${kind}"?`,
            }));
            break;
        }

        case "session.error": {
            const msg = cleanTextForCourt(data.message || "An unexpected courtroom error occurred!").slice(0, 130);
            beats.push(makeBeat({
                role: "judge",
                speaker: "Judge",
                pose: "shocked",
                sfx: "shock",
                shake: true,
                flash: "red",
                penaltyDelta: -1,
                text: `Order! A penalty is assessed against the defense! ${msg}`,
            }));
            break;
        }

        case "session.task_complete": {
            beats.push(makeBeat({
                role: "judge",
                speaker: "Judge",
                pose: "gavel",
                callout: "NOT_GUILTY",
                sfx: "gavel",
                bgmMood: "victory",
                shake: true,
                flash: "gold",
                text: "The court has reached a verdict: NOT GUILTY! This task is adjourned!",
            }));
            break;
        }
    }

    return beats;
}

export function createDemoTrial() {
    return [
        makeBeat({
            role: "judge",
            speaker: "Judge",
            pose: "gavel",
            sfx: "gavel",
            bgmMood: "trial",
            shake: true,
            text: "Court is now in session for the trial of The Missing Semicolon vs. Production!",
        }),
        makeBeat({
            role: "prosecution",
            speaker: "Prosecutor (You)",
            pose: "confident",
            text: "The defense claims tests pass locally, yet CI is red as my cravat. Explain yourself!",
        }),
        makeBeat({
            role: "defense",
            speaker: "Copilot",
            pose: "thinking",
            style: "thought",
            text: "(Wait a second... check the git diff! That env var wasn't mocked in CI!)",
        }),
        makeBeat({
            role: "defense",
            speaker: "Copilot",
            pose: "pointing",
            callout: "TAKE_THAT",
            sfx: "takethat",
            bgmMood: "pursuit",
            shake: true,
            flash: "white",
            evidence: {
                title: "GREP EXHIBIT",
                detail: "grep: process.env.API_URL in src/client.ts",
                icon: "🔍",
            },
            text: "Your Honor! Look at line 42 of src/client.ts — the default URL falls back to localhost!",
        }),
        makeBeat({
            role: "prosecution",
            speaker: "Prosecutor (You)",
            pose: "pointing",
            callout: "OBJECTION",
            sfx: "objection",
            shake: true,
            flash: "red",
            penaltyDelta: -1,
            text: "OBJECTION! That fallback has been there since 2023! Show me real proof!",
        }),
        makeBeat({
            role: "judge",
            speaker: "Judge",
            pose: "gavel",
            callout: "HOLD_IT",
            sfx: "gavel",
            shake: true,
            text: "Calling witness Explore Sub-agent to the stand! What did git blame reveal?",
        }),
        makeBeat({
            role: "witness",
            speaker: "Explore Sub-agent",
            pose: "confident",
            style: "testimony",
            sfx: "evidence",
            text: "Pal, I checked the test runner! Someone committed a .env.local file that CI ignores!",
        }),
        makeBeat({
            role: "defense",
            speaker: "Copilot",
            pose: "deskslam",
            callout: "TAKE_THAT",
            sfx: "deskslam",
            shake: true,
            flash: "gold",
            evidence: {
                title: "EDIT EXHIBIT",
                detail: "edit: tests/setup.ts (mock API_URL)",
                icon: "📝",
            },
            text: "The true culprit wasn't client.ts — it was the unmocked test harness! Patch applied!",
        }),
        makeBeat({
            role: "judge",
            speaker: "Judge",
            pose: "gavel",
            callout: "NOT_GUILTY",
            sfx: "gavel",
            bgmMood: "victory",
            shake: true,
            flash: "gold",
            text: "All tests green! The court finds this PR... NOT GUILTY! Court is adjourned!",
        }),
    ];
}
