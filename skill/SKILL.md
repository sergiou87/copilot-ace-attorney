---
name: ace-attorney
description: Open the real-time Ace Attorney courtroom trial visualizer canvas for the current Copilot conversation. Supports optional arguments like `demo`, `objection <text>`, `verdict guilty|not_guilty`, or `reset`.
---

# Ace Attorney Courtroom

Opens the `ace-attorney` custom canvas extension so the current Copilot session plays out in real time as a Phoenix Wright: Ace Attorney courtroom trial.

## Instructions

1. Immediately open (or focus) the courtroom canvas:
   ```json
   open_canvas({ "canvasId": "ace-attorney", "instanceId": "courtroom-1" })
   ```
2. If the user supplied arguments after `/ace-attorney`, invoke the matching canvas action on `instanceId: "courtroom-1"`:
   - `demo` → `invoke_canvas_action({ instanceId: "courtroom-1", actionName: "play_demo", input: {} })`
   - `objection <text>` / `holdit <text>` / `takethat <text>` → `invoke_canvas_action({ instanceId: "courtroom-1", actionName: "objection", input: { callout: "OBJECTION" | "HOLD_IT" | "TAKE_THAT", text: "<text>" } })`
   - `verdict guilty` / `verdict not_guilty` → `invoke_canvas_action({ instanceId: "courtroom-1", actionName: "verdict", input: { verdict: "GUILTY" | "NOT_GUILTY" } })`
   - `reset` → `invoke_canvas_action({ instanceId: "courtroom-1", actionName: "reset", input: {} })`
3. Reply briefly confirming the courtroom is open (and remind the user to click once inside the canvas if audio hasn't been unlocked yet).
