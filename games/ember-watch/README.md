# 微光守望（Ember Watch）

3D 风格化 Low-Poly 迎面暗影兽潮 + 按住蓄力抛物线投掷原型（Three.js）。  
实验假设、指标与停止规则见 [experiment.md](experiment.md)。

## 本地运行与打包

```powershell
npm --prefix games/ember-watch install
npm --prefix games/ember-watch run build:xhs
npm --prefix games/ember-watch run build:taptap
npm --prefix games/ember-watch run build:wechat
node --test games/ember-watch/test/canvas-ui.test.mjs
```

用任意静态服务器托管 `games/ember-watch` 目录后访问：
- 可玩 Demo：`index.html`
- 狼模型与风格预览：`preview-wolf.html`

### 三端共用界面

- 小红书和 TapTap H5 分别生成 `dist/xiaohongshu/pkg` 和 `dist/taptap/pkg`。用静态服务器托管对应目录即可本地检查。
- 微信小游戏工程生成在 `dist/wechat`。在微信开发者工具中按小游戏导入该目录。默认用 `touristappid`，需要正式项目时在构建前设置环境变量 `WECHAT_APP_ID`。构建不上传。
- [共用界面](src/game-ui.js)管理 HUD、反馈、面板和安全区。[面板](src/canvas-panel.js)用同一组逻辑坐标绘制并处理输入，[图标](src/item-icons.js)按物品 ID 复用。新增物品时在这里补绘一次即可。
- [网页宿主](src/web-panels.js)使用透明 Canvas 和可访问的按钮文本。[微信宿主](platforms/wechat/runtime.js)提供触摸、存储、窗口及生命周期，通过 [合成器](src/composite.js)把离屏图层绘入同一个 WebGL 画布。Three.js 场景依赖 WebGL 2。
- 配队、补给、榜单等现有控制器仍生成隐藏节点。[菜单转换](src/canvas-menus.js)读取标题、图标和动作，微信构建使用 linkedom 提供这些节点。修改菜单结构时同步检查转换和点击。小红书的分享、榜单、关注奖励仅在对应环境显示。

## 美术和音乐

- 在游戏目录运行 `node tools/render-items.mjs`，从同伴、设施模型与专用道具模型重新绘制透明图集 [assets/items.png](assets/items.png)。格位顺序与 [src/item-icons.js](src/item-icons.js) 对应。三端构建均携带同一张图集。
- [src/score.js](src/score.js) 使用 Web Audio 缓存短音色，按场景实时编排乐句。音效和音乐分别保存开关。

## 操作说明

- **按住鼠标左键 / 触屏全屏任意位置滑动**：拖动瞄准（固定抛物线，不随按住时间飘移），蓄满 1.25 秒激发「微光贯穿矛」
- **松手**：甩出微光标枪
- **快速轻点雪地上的余烬晶石**：甩出拾取钩爪取回晶石（与投矛共用冷却）
- **Space / R**：结算页有“再战一次”时一键重开

## 架构与后续扩展预留

- [src/wolf.js](src/wolf.js)：程序化 9 节骨骼蒙皮暗影影狼（直冲 / 三段式扑击 / 受击闪白），统一输出 `{ root, attachNode, scaleFactor, update, setFlash, getHitCenters }`，后续可无缝替换为外部 `.glb` 模型。
- [src/scene.js](src/scene.js)：雪夜哨站、灯光、飘雪与站位。各据点景物见 [src/battle-landscape.js](src/battle-landscape.js)，同伴和两侧错层哨台见 [src/watchers.js](src/watchers.js)。
- [src/spear.js](src/spear.js)：微光标枪（统一 `+Z` 朝前）、3D 弧形柔光锥（末端落地/被物体截断）、烈焰附魔与飞行拖尾。
- [src/roguelike.js](src/roguelike.js)：9 张肉鸽机制卡池（霜晶猎手 / 附魔烈焰门 / 尖刺拒马 / 极速蓄力 / 三连齐射 / 疾风连掷 / 矛袋 / 火把掷手 / 捕兽夹）及对应 3D 可见同伴/防线实体。
- [src/campaign.js](src/campaign.js)：大关「雪原前哨」10 个小关、敌人属性与余烬 / 商店经济参数。
- [src/loot.js](src/loot.js)：雪地余烬晶石与拾取钩爪。
- [src/audio.js](src/audio.js)：纯 Web Audio API 程序化音效，零外部音频文件。
- [src/xhs-bridge.js](src/xhs-bridge.js) & [platforms/xiaohongshu/build.mjs](platforms/xiaohongshu/build.mjs)：小红书小工具容器适配与离线打包脚本。
