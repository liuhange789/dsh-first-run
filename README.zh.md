# 首日通关（First Run）— 从装好到跑出第一个结果，10 分钟

装好 DSH 的第一个小时最难，却最少人写：文档写給插件作者，说明书写给已经会的人。首日通关把这一小时拆成六步，可以按顺序做、中断后接着做、每一步都有证据：运行时、profile、模型、工作区、一个真正会写文件的示例，最后是六个值得先装的插件。

## 安装

```bash
dsh plugin --profile web add @liuhange/dsh-first-run
```

装好之后直接用一句话问，或者敲斜杠命令：

- `/onboard`  查看状态、跑单步或重置
- 或者直接说需求，让模型调用工具

## 它给你什么

- 六步流程，状态落盘，卡住一步不会让前五步白做。
- `onboard_demo` 会真的在你的工作区写一个文件再读回来：第一次亲眼看到 agent 动了你的磁盘。
- 解锁清单版本钉死，只收通过安装冒烟测试的插件。
- 还没配 API key 也能用：示例和检查都不需要模型。

## 模型可调用的工具

| 工具 | 作用 | 风险 |
| --- | --- | --- |
| `onboard_status` | 六步进度与下一步动作 | R0 read-only |
| `onboard_check` | 运行单项检查（运行时/profile/模型/工作区）并给出证据 | R0 read-only |
| `onboard_demo` | 在工作区写一个小文件并读回 | R1 local write |
| `onboard_unlock` | 六个值得先装的插件，版本钉死 | R1 local write |

## 你可以敲的命令

| 命令 | 作用 |
| --- | --- |
| `/onboard` | 查看状态、跑单步或重置 |

## 实际输出长这样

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

## 兼容性

- `dsh` >= 0.2.2-rc.5 < 0.3.0，实测版本 0.2.2-rc.5；Node >= 20。
- 以 DSH bundle 形式发布（`dsh.bundle.patch` + `cordis.patch.yml`），`--dump-config` 里能看到 `# == @liuhange/dsh-first-run` 这一层。
- MIT。不要账号、不发遥测、没有后端、也不要求自己的 API key：用 DSH 已配好的模型。

## 安全与数据

读环境变量与 DSH 配置。只写自己的状态文件和你要求的示例文件。除可选的 npm 可达性探测外不联网，该项可跳过。

## 限制

它只检查模型是否已配置，不验证 key 是否有效——那要等你第一次真实调用。示例文件是刻意做小的：它是写权限的证明，不是一个任务。

---

[English README](./README.md) · 其他插件：[dsh-doctor](../dsh-doctor) 等本套十件
