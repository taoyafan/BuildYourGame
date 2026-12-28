# 小红书预检工具

在仓库根目录运行 `python tools/xhs.py <project> <command>`。需要 Python 3.10+、Node、目标项目构建依赖和本机小红书技能（默认在用户目录的 `.workbuddy/skills`，可通过 `XHS_SKILLS` 指定）。已接入项目列表及详细参数可通过 `python tools/xhs.py --help` 查看。

## 通用命令

- `python tools/xhs.py <project> check [--release]`：本地构建并审计离线 ZIP，核对权限清单与包体规范，结果输出在项目的 `workspace/xhs/`。
- `python tools/xhs.py <project> preview [--release] [--icon-file-id <图标ID>]`：通过官方 CLI 上传开发包或送审候选包并生成预览码。回执和包副本保存在本机记录目录，按[归档与发布](../workflow/归档与发布.md)归档；已有回执先核对，避免重复上传。
- `python tools/xhs.py <project> check-submit <submit.json> <preview.json>`：重建 release 包，比对权限、包摘要、名称、版本及图标，校验通过后仍使用官方 CLI 提交审核。

## 接入与边界

- 新立项的纯 H5 小红书小工具优先在 `tools/xhs.py` 注册项目配置与权限预期，复用统一预检流程；项目专属构建差异（如 `--release` 模式行为）写在各自作品的 `README.md` 中。
- 静态识别规则覆盖常见 SDK 调用，不能识别全部动态调用。新增 SDK、引擎或高消耗渲染能力时复核代码、平台配置与预期权限清单。
- 预检不能替代平台模拟器和 Android/iOS 双端真机验收。容器通用技术约束见[小红书技术手册](../platforms/xiaohongshu.md)。
