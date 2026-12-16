# First Run — from install to your first real result, in ten minutes

The first hour with DSH is the hardest one, and nobody documents it: the docs speak to plugin authors, the manuals speak to people who already know the vocabulary. First Run turns that hour into six steps you can run in order, resume later, and check off with evidence — runtime, profile, provider, workspace, a demo that actually writes a file, then six plugins worth installing first.

## Install

```bash
dsh plugin --profile web add @liuhange/dsh-first-run
```

Then just ask in plain language, or run the slash command:

- `/onboard`  status, a single step, or reset
- or ask in words and let the model pick the tool

## What it gives you

- Six steps with state on disk, so a blocked step does not cost you the previous five.
- `onboard_demo` writes a real file into your workspace and reads it back: the first time you see the agent touch your disk.
- The unlock list is version-pinned and limited to plugins that pass the install smoke test.
- Works before you configure any API key: the demo and the checks need none.

## Tools the model can call

| Tool | What it does | Risk |
| --- | --- | --- |
| `onboard_status` | where you are in the six steps and what to do next | R0 read-only |
| `onboard_check` | run one check (runtime, profile, provider, workspace) with evidence | R0 read-only |
| `onboard_demo` | write one small file into the workspace and read it back | R1 local write |
| `onboard_unlock` | the six first plugins, version-pinned | R1 local write |

## Commands you can type

| Command | What it does |
| --- | --- |
| `/onboard` | status, a single step, or reset |

## What you actually see

```text
First run ············ 0/6 · profile web

[ ] runtime    Node and dsh are new enough
[ ] profile    A profile exists to install plugins into
[ ] provider   A model provider is configured
[ ] workspace  The workspace accepts a write
[ ] demo       One safe demo actually writes a file
[ ] unlock     Six first plugins unlocked

Next: onboard_check({ step: "runtime" }) — or run /onboard <step>.
```

## Compatibility

- `dsh` >= 0.2.2-rc.5 < 0.3.0, tested on 0.2.2-rc.5. Node >= 20.
- Ships as a DSH bundle (`dsh.bundle.patch` + `cordis.patch.yml`), so `--dump-config` shows a `# == @liuhange/dsh-first-run` layer.
- MIT. No account, no telemetry, no backend, and no API key of its own: it uses the model DSH already has.

## Safety and data

Reads your environment and DSH config. Writes only its own state file and the demo file you asked for. No network except the optional npm reachability check, which you can skip.

## Limits

It checks that a provider is configured, not that your key is valid — validity is proven by your first model call. The demo file is deliberately trivial; it is proof of write access, not a task.

---

[中文说明](./README.zh.md)
