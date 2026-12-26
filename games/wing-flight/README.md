# 飞着下班系列

| 版本 | 玩法 | 构建目录 | 资料 |
| --- | --- | --- | --- |
| [classic · 我要飞着下班](classic/README.md) | 双指各控一翼，黄昏写字楼 | `classic/dist/` | [宣传资料](classic/marketing/README.md) · [待验收](classic/TODO.md) |
| [lite · 老板，我先飞了（单手版）](lite/README.md) | 单指拖动，晴空金翼 | `lite/dist/` | [宣传资料](lite/marketing/README.md) · [待验收](lite/TODO.md) |

两版共用 [系列运营目标](docs/experiment.md)、[正式赛道与飞行引擎](shared/src/flight-engine.js)、[滚转与侧滑物理](shared/src/banking.js)、模型、场景渲染、音频播放、战绩回放和平台接口。每版的 `game.json` 指定名称、存档前缀、投票标识和免费局数。`VERSION` 决定包内版本号。玩法、主题与操作分别从各版 `src/main.js` 进入。

## 构建

在 `games/wing-flight` 运行 `npm ci` 安装一次依赖。选择单个目标构建，或运行 `npm run build:all` 构建两版全部六个目标。

| 目标 | 双手版 | 单手版 |
| --- | --- | --- |
| 小红书 | `npm run build:classic:xhs` | `npm run build:lite:xhs` |
| B 站 Toy | `npm run build:classic:bilibili` | `npm run build:lite:bilibili` |
| Web | `npm run build:classic:web` | `npm run build:lite:web` |

`npm run build`、`npm run build:bilibili` 和 `npm run build:web` 默认构建双手版。每个目标输出静态目录、ZIP 和单文件预览页。浏览器本地试玩请选择文件名以 `-web-preview.html` 结尾的文件。平台互动以真机结果为准。

[构建脚本](shared/tools/build.mjs) 将各版首页、样式和程序与共享模板、对应的平台适配器组合。两版独立预览、送审和归档。平台项目与排行榜需要按版本分别配置。小红书两版送审时均需在 `advancedAbilities` 和 `authorizations` 中包含 `apiCloudStore`，分别对应排行榜和用户头像昵称权限。
