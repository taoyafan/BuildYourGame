# 小红书预检工具

在仓库根目录运行。项目可选 `tide-ink`、`wing-flight/classic`、`wing-flight/lite`。需要 Python 3.10+、Node、项目构建依赖和本机技能。技能目录默认在用户目录的 `.workbuddy/skills`，可通过 `XHS_SKILLS` 指定。

- `python tools/xhs.py tide-ink check` 仅本地构建，审计 ZIP 并核对权限，结果在项目的 `workspace/xhs/`。
- `python tools/xhs.py tide-ink preview` 通过官方 CLI 上传开发包并生成预览码。《鱼群来信》默认测试包跳过关注查询，送审候选预览用 `preview --release --icon-file-id <真实图标ID>`，启用关注查询。其他项目保持各自的游戏逻辑。回执和包副本在输出的本机记录目录，按工作室规则归档。已有回执先核对，避免重复上传。
- `python tools/xhs.py wing-flight/classic check-submit submit.json preview.json` 始终重建 release 包，比对权限、包摘要、名称、版本及图标。《鱼群来信》同时检查包内模式及关注接口，测试包不能通过这一步。传入实际文件路径。确认同一包扫码通过、账号与目标一致且获得送审授权后，送审仍用官方 CLI。

识别规则覆盖已接入项目的已知调用，不能识别全部动态调用。新增 SDK、引擎或能力时复核代码、平台配置和高消耗标记，更新项目预期和规则。当前三个版本均标记高消耗。预检不能替代平台模拟器和双端真机验收。
