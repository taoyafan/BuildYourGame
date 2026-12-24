# 微光守望 · 开发与验证工具

低频或专项工具的详细用法集中在此文档（及各脚本 `--help`），按需查阅。

| 工具 | 用途 | 入口命令 |
| --- | --- | --- |
| 3D 模型对照与截图台 | 360° 检视全部同伴/影狼/防线模型、切换动作、对照宣传图、一键导出 PNG 到 `workspace/` | `node games/ember-watch/tools/model-preview-server.mjs --help` |
| 数值体检 | 用真实战斗核心自动对局，输出主线与挑战通关率、每夜掉心、营地账目、单卡与进阶价值 | `node games/ember-watch/tools/balance-check.mjs [main] [challenge] [cards] [curve] [--runs 24]` |
| 自动试玩 | 随机搭配打完主线与挑战，检查报错、卡关、坏数值和营地断点读写 | `node games/ember-watch/tools/playtest.mjs [--runs 120]` |
| 物品图集生成 | 重新生成 [assets/items.png](../assets/items.png)（与 [src/item-icons.js](../src/item-icons.js) 格位对应） | `node tools/render-items.mjs`（在 `games/ember-watch/` 执行） |
| 高价值运行烟测 | 无头 Chromium 走 Dev H5 核心路径，拦截运行时异常与着色器错误，并核对火把命中、扑中扣心、末击特写和跳夜收晶 | `npm --prefix games/ember-watch run smoke:taptap` |

## 3D 模型预览与 AI 截图接口

启动本地预览服务（自带 `POST /api/save-shot` 落盘到 `games/ember-watch/workspace/`）：

```powershell
node games/ember-watch/tools/model-preview-server.mjs --port 18766
```

- 浏览器访问：`http://127.0.0.1:18766/tools/model-preview.html`
- **URL 参数**：`?model=<id>&pose=idle|run|attack|pounce|howl|cheer|startle|break&angle=front|back|side|top&yaw=<rad>&pitch=<rad>&dist=<m>&spin=0|1&ref=0|1&clean=1`
- **页面 JS API（`window.__MODEL_PREVIEW__`）**：
  - `help()` / `listModels()`：查询完整参数与模型 ID 列表
  - `select(id)` / `setPose(pose)` / `setAngle(angle)` / `setCamera({yaw, pitch, dist, targetY, spin})`
  - `captureDataUrl()`：同步渲染一帧并返回 PNG DataURL
  - `await saveShot(filename?)`：将当前 3D 画布直接保存至 `games/ember-watch/workspace/<filename>.png`

## 数值体检与自动试玩

- 两者都由 [autoplay.js](autoplay.js) 里的程序玩家操作，规则来自 [src/battle.js](../src/battle.js) 与 [src/camp.js](../src/camp.js)。改数值后不需要改工具。
- 体检全套约 2 分钟，只看一块时带上名称。同一随机种子的结果可重复。
- 程序玩家分挂机、新手、普通、熟练四档，参数未经真人数据校准，只用来比较改动前后和方案之间的差异。
- 自动试玩发现问题时会打印该局设定，可直接复现。

## 高价值运行烟测细则

- 遍历 Dev 面板当前的全部预设，两个会重载页面的读档预设除外。脚本通过开发包提供的 `window.__emberDev` 读取真实战斗状态。
- 按需运行，不加入每次编辑的默认流程；不代替 TapTap 宿主真机或精确玩法断言。
- 要求 Node 22+ 与 Chrome/Chromium（必要时 `CHROMIUM` 指定路径，隔离容器内可设 `CHROMIUM_NO_SANDBOX=1`）。
- 可用 `node tools/runtime-smoke.mjs --prove-detector` 在已构建 Dev 包上验证异常捕捉器有效。
- 保留标准：走真实玩家入口且覆盖已见过的崩溃类别或关键交互，不添加语法检测、纯函数小例或像素快照。
