# 微光守望 · 开发与验证工具

低频或专项工具的详细用法集中在此文档（及各脚本 `--help`），按需查阅。

| 工具 | 用途 | 入口命令 |
| --- | --- | --- |
| 3D 模型对照与截图台 | 360° 检视全部同伴/影狼/防线模型、切换动作、对照宣传图、一键导出 PNG 到 `workspace/` | `node games/ember-watch/tools/model-preview-server.mjs --help` |
| 数值与蒙特卡洛仿真 | 校验 U 值标尺、主线/挑战难度曲线、双峰单调性与 120 局胜率 | `node games/ember-watch/tools/balance-check.mjs` |
| 物品图集生成 | 重新生成 [assets/items.png](../assets/items.png)（与 [src/item-icons.js](../src/item-icons.js) 格位对应） | `node tools/render-items.mjs`（在 `games/ember-watch/` 执行） |
| 高价值运行烟测 | 无头 Chromium 走 Dev H5 核心路径，拦截运行时异常与着色器错误 | `npm --prefix games/ember-watch run smoke:taptap` |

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

## 高价值运行烟测细则

- 按需运行，不加入每次编辑的默认流程；不代替 TapTap 宿主真机或精确玩法断言。
- 要求 Node 22+ 与 Chrome/Chromium（必要时 `CHROMIUM` 指定路径，隔离容器内可设 `CHROMIUM_NO_SANDBOX=1`）。
- 可用 `node tools/runtime-smoke.mjs --prove-detector` 在已构建 Dev 包上验证异常捕捉器有效。
- 保留标准：走真实玩家入口且覆盖已见过的崩溃类别或关键交互，不添加语法检测、纯函数小例或像素快照。
