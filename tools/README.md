# 小红书预检工具

在仓库根目录运行 `python tools/xhs.py <project> <command>`。脚本自动扫描 `games/**/xhs.config.json` 发现项目，无需改动顶层脚本。需要 Python 3.10+、Node、目标项目构建依赖与本机小红书技能（自动查找 `~/.copilot/skills` 或 `~/.workbuddy/skills`，也可用 `XHS_SKILLS` 指定）。

## 通用命令

- `python tools/xhs.py <project> check [--release]`：按项目 `xhs.config.json` 构建、写入 `mini_tool.json`、审计离线 ZIP，并**强制比对代码中实际调用的敏感 API 与 `xhs.config.json` 声明权限是否全等**（不符直接阻断）。
- `python tools/xhs.py <project> preview [--release] [--icon-file-id <图标ID>]`：通过官方 CLI 上传开发包或送审候选包并生成预览码。回执与包副本按[归档与发布](../workflow/归档与发布.md)留存。
- `python tools/xhs.py <project> make-submit <preview.json> --cover-file-id <封面ID> --out <submit.json>`：强制读取项目 `xhs.config.json`、`VERSION` 与预览回执自动生成 `submit.json`，避免手工漏填权限或版本号。
- `python tools/xhs.py <project> check-submit <submit.json> <preview.json>`：重建 release 包，比对权限、包摘要、名称、版本及图标，校验通过后再用官方 CLI 提交审核。

## 项目接入协议（`xhs.config.json`）

新立项的纯 H5 小红书小工具在各自作品根目录放置 `xhs.config.json`，声明 `appName`、`slogan`、`categories`、`highConsumption`、`authorizations`、`advancedAbilities` 及 `dev`/`release` 构建配置即可自动接入。静态规则覆盖常见 SDK 调用，新增平台能力时同步补充正则并复核双端真机表现。容器技术约束见[小红书技术手册](../platforms/xiaohongshu.md)。
