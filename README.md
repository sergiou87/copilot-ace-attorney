# Copilot Ace Attorney Courtroom Canvas

A custom GitHub Copilot canvas extension that turns your live Copilot agent conversation into a real-time Ace Attorney courtroom trial.

## Demos

### Live Copilot session

https://github.com/user-attachments/assets/d2dbb247-4e7c-474b-9aaf-4e3fc249b919

### Built-in Demo button

https://github.com/user-attachments/assets/558e3fe5-bc83-4d6e-ad8a-4610b7501066

## Cast

| Courtroom Role | Who Plays It | Triggers |
|---|---|---|
| **Defense Attorney** | Copilot (Main Agent) | `assistant.message`, `assistant.reasoning` (blue inner monologue), `tool.execution_start` (**TAKE THAT!** + Evidence Card) |
| **Prosecutor** | You (User) | `user.message` (pushback/questions trigger **OBJECTION!** / **HOLD IT!**), failed tool calls |
| **Judge** | Runtime / Court | `session.start`, `permission.requested` (gavel), `session.error` (penalty), `session.task_complete` (**NOT GUILTY!**) |
| **Witness Stand** | Sub-agents | `subagent.started`, `subagent.completed` (green testimony), `subagent.failed` |

Click **Swap** in the toolbar to flip User and Copilot sides anytime.

## Install / Update

```bash
./scripts/install.sh
```

Copies `extension/` to `~/.copilot/extensions/ace-attorney/`. Then reload extensions in Copilot (`extensions_reload`) and ask Copilot to open the **Ace Attorney Courtroom** canvas.

## Custom Local Asset Pack (Optional)

This repository does **not** bundle any copyrighted game sprites, music, or sound effects. Out of the box, it renders original retro pixel-art SVG sprites and synthesizes GBA-style text blips, SFX, and chiptune BGM via Web Audio.

If you have your own local sprites, backgrounds, music, or SFX (for example, from an `objection_engine` asset folder), drop them into:

```text
~/.copilot/extensions/ace-attorney/assets/
```

(or set `COPILOT_ACE_ATTORNEY_ASSETS=/path/to/your/assets`). Supported layout:

```text
assets/
  characters/        # or character/ (also matches phoenix, edgeworth, judge, gumshoe)
    defense/         # normal.gif, talking.gif, pointing.gif, deskslam.gif, shocked.gif, thinking.gif
    prosecution/     # normal.gif, talking.gif, pointing.gif, confident.gif, deskslam.gif
    judge/           # normal.gif, gavel.gif, shocked.gif
    witness/         # normal.gif, confident.gif, shocked.gif
  backgrounds/       # defense.png, prosecution.png, judge.png, witness.png
  music/             # trial.mp3, pursuit.mp3, victory.mp3
  sounds/            # objection.mp3, holdit.mp3, takethat.mp3, deskslam.mp3, gavel.mp3, shock.mp3, evidence.mp3
```

Click **Retro Pack → Rescan Folder** in the canvas header to hot-reload assets without restarting.
