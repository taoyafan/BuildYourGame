# 微光守望（Ember Watch）

3D 风格化 Low-Poly 迎面暗影兽潮 + 按住蓄力抛物线投掷原型（Three.js）。  
实验假设、指标与停止规则见 [experiment.md](experiment.md)。

## 本地运行与打包

```powershell
npm --prefix games/ember-watch install
npm --prefix games/ember-watch run build:xhs
```

用任意静态服务器托管 `games/ember-watch` 目录后访问：
- 可玩 Demo：`index.html`
- 狼模型与风格预览：`preview-wolf.html`

## 操作说明

- **按住鼠标左键 / 触屏全屏任意位置滑动**：拖动瞄准（固定抛物线，不随按住时间飘移），蓄满 1.25 秒激发「微光贯穿矛」
- **松手**：甩出微光标枪
- **快速轻点雪地上的余烬晶石**：甩出拾取钩爪取回晶石（与投矛共用冷却）
- **Space / R**：结算界面一键重开

## 架构与后续扩展预留

- [src/wolf.js](src/wolf.js)：程序化 9 节骨骼蒙皮暗影影狼（直冲 / 三段式扑击 / 受击闪白），统一输出 `{ root, attachNode, scaleFactor, update, setFlash, getHitCenters }`，后续可无缝替换为外部 `.glb` 模型。
- [src/scene.js](src/scene.js)：雪原松林 2.2m 微高台哨站，已导出 `OUTPOST_SLOTS.allies`（同伴站位）与 `OUTPOST_SLOTS.defenses`（塔防防线位）。
- [src/spear.js](src/spear.js)：微光标枪（统一 `+Z` 朝前）、3D 弧形柔光锥（末端落地/被物体截断）、烈焰附魔与飞行拖尾。
- [src/roguelike.js](src/roguelike.js)：9 张肉鸽机制卡池（霜晶猎手 / 附魔烈焰门 / 尖刺拒马 / 极速蓄力 / 三连齐射 / 疾风连掷 / 矛袋 / 火把掷手 / 捕兽夹）及对应 3D 可见同伴/防线实体。
- [src/campaign.js](src/campaign.js)：大关「雪原前哨」10 个小关、敌人属性与余烬 / 商店经济参数。
- [src/loot.js](src/loot.js)：雪地余烬晶石与拾取钩爪。
- [src/audio.js](src/audio.js)：纯 Web Audio API 程序化音效，零外部音频文件。
- [src/xhs-bridge.js](src/xhs-bridge.js) & [platforms/xiaohongshu/build.mjs](platforms/xiaohongshu/build.mjs)：小红书小工具容器适配与离线打包脚本，后续微信小游戏、TapTap 分别在 `platforms/<渠道>/` 扩展。
