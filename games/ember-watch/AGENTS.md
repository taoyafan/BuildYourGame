# AGENTS.md

「微光守望（Ember Watch）」专属工作约定。通用规范（文档与 TODO、测试与产物验证、本机路径）见根目录 [AGENTS.md](../../AGENTS.md) 与 [hosts/](../../hosts/)。

## 项目概览

3D 风格化 Low-Poly 守营原型（Three.js，依赖 WebGL 2），同一套源码构建小红书小工具、TapTap H5 与微信小游戏三端产物。

- 入口与流程：[src/main.js](src/main.js)、[src/campaign.js](src/campaign.js)、[src/roguelike.js](src/roguelike.js)
- 场景与实体：[src/scene.js](src/scene.js)、[src/battle-landscape.js](src/battle-landscape.js)、[src/wolf.js](src/wolf.js)、[src/spear.js](src/spear.js)、[src/watchers.js](src/watchers.js)、[src/torchbearer.js](src/torchbearer.js)、[src/loot.js](src/loot.js)
- 三端共用 UI：[src/game-ui.js](src/game-ui.js)、[src/canvas-panel.js](src/canvas-panel.js)、[src/canvas-menus.js](src/canvas-menus.js)、[src/item-icons.js](src/item-icons.js)、[src/composite.js](src/composite.js)
- 平台适配：统一入口 [src/platform.js](src/platform.js)（构建时按目标平台替换为 [platforms/xiaohongshu/adapter.js](platforms/xiaohongshu/adapter.js)、[platforms/taptap/adapter.js](platforms/taptap/adapter.js) 或 [platforms/wechat/adapter.js](platforms/wechat/adapter.js)，共享 `src/` 不直接引入平台专属实现）；界面宿主见 [src/web-panels.js](src/web-panels.js)、[src/share-actions.js](src/share-actions.js)。

## 构建与资源

以下命令在仓库根目录执行：

```powershell
npm --prefix games/ember-watch install
npm --prefix games/ember-watch run build:xhs      # 产物：dist/xiaohongshu/pkg
npm --prefix games/ember-watch run build:taptap   # 产物：dist/taptap/pkg
npm --prefix games/ember-watch run build:wechat   # 产物：dist/wechat（正式项目设置 WECHAT_APP_ID）
```

- 物品图集：在 `games/ember-watch/` 目录运行 `node tools/render-items.mjs` 重新生成 [assets/items.png](assets/items.png)，格位顺序与 [src/item-icons.js](src/item-icons.js) 对应；新增物品需同步补绘。
- 本地预览：用静态服务器托管 `games/ember-watch/`（或对应 `dist/*/pkg`）后打开 `index.html`。

## 改动与联调注意点

- **新手节奏红线**：改动新手引导、营地商店、配队或补给入口前，先核对 [引导与解锁节奏.md](docs/引导与解锁节奏.md)，严禁在对应节点前提前露出未解锁概念或入口。
- **共用菜单转换**：配队、补给、榜单等控制器生成隐藏节点，由 [src/canvas-menus.js](src/canvas-menus.js) 转换为 Canvas 界面（微信端用 `linkedom` 承载）。修改菜单结构时同步检查转换与点击逻辑。
- **TapTap 配置**：公开客户端 ID 维护在 [platforms/taptap/config.json](platforms/taptap/config.json)（不存凭据）；字段留空时自动隐藏对应入口，普通浏览器无宿主 `tap` 对象时同样不展示平台入口，须在 TapTap 宿主真机联调。
- **微信导入**：微信开发者工具路径见 [hosts/](../../hosts/) 对应主机文件；更新 `dist/wechat` 后完整重启工具再导入。

## Dev 验收存档

- 每次出 Dev 包都要清理上一轮的旧专项存档，只放当轮待验收或明确要求复验的专项；「白板新号」和「全解锁」始终保留，即使当轮只验一件事。只调整新包的沙盒入口，不动真实玩家存档、旧自测包或正式包。
- 优先用专项预设引到实际操作入口，保留沙盒跳关、结算和退出还原；不提供独立的「界面直达」区。

## 高价值运行烟测

- `npm run smoke:taptap` 构建真正的 Dev H5，再用无头 Chromium 走沙盒沙盘、配队、补给、营地、实际战斗帧、多敌人同屏、结算与二选一，然后回沙盘。拦截网页 JS 异常、游戏吞掉但记录的异常、着色器错误和 Dev「画面遇到异常」。不代替 TapTap 宿主真机或精确玩法断言。
- 按需运行，不加入每次编辑的默认流程。要求 Node 22+ 与 Chrome/Chromium（必要时 `CHROMIUM` 指定路径，隔离容器内可另设 `CHROMIUM_NO_SANDBOX=1`）。用 `node tools/runtime-smoke.mjs --prove-detector` 在已构建 Dev 包上验证捕捉器会拦截真实页面异常；负对照不进游戏。
- 保留标准：能走到玩家真实入口，且覆盖已见过的崩溃类别或关键交互。不要往这里加语法检测、纯函数小例子或像素快照。

## 版本号同步

改动程序代码时，同步递增 [VERSION](VERSION) 与 [package.json](package.json) 中的 `version` 字段（纯文档改动不递增）。
