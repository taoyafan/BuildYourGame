# 微光守望（Ember Watch）

3D 风格化 Low-Poly 迎面暗影兽潮 + 按住蓄力抛物线投掷原型（Three.js）。  
实验假设、指标与停止规则见 [experiment.md](experiment.md)。

## 本地运行与打包

```powershell
npm --prefix games/ember-watch install
npm --prefix games/ember-watch run build:xhs
npm --prefix games/ember-watch run build:taptap
npm --prefix games/ember-watch run build:wechat
```

用任意静态服务器托管 `games/ember-watch` 目录后访问：
- 可玩 Demo：`index.html`
- 狼模型与风格预览：`preview-wolf.html`

### 三端共用界面

- 小红书和 TapTap H5 分别生成 `dist/xiaohongshu/pkg` 和 `dist/taptap/pkg`。用静态服务器托管对应目录即可本地检查。
- 微信小游戏工程生成在 `dist/wechat`。在微信开发者工具中按小游戏导入该目录。默认用 `touristappid`，需要正式项目时在构建前设置环境变量 `WECHAT_APP_ID`。构建不上传。
- [共用界面](src/game-ui.js)管理 HUD、反馈、面板和安全区。[面板](src/canvas-panel.js)用同一组逻辑坐标绘制并处理输入，[图标](src/item-icons.js)按物品 ID 复用。新增物品时在这里补绘一次即可。
- [网页宿主](src/web-panels.js)使用透明 Canvas 和可访问的按钮文本。[微信宿主](platforms/wechat/runtime.js)提供触摸、存储、窗口及生命周期，通过 [合成器](src/composite.js)把离屏图层绘入同一个 WebGL 画布。Three.js 场景依赖 WebGL 2。
- 配队、补给、榜单等现有控制器仍生成隐藏节点。[菜单转换](src/canvas-menus.js)读取标题、图标和动作，微信构建使用 linkedom 提供这些节点。修改菜单结构时同步检查转换和点击。
- [共用分享入口](src/share-actions.js)按战绩、成就、榜单、进度、招募结果生成内容，由平台适配器提供可执行的动作；没有对应动作就不显示。小红书沿用原渠道和发笔记福利；TapTap 共用游戏内结果海报，并使用 TapTap 原生卡片和独立分享奖励。

### 阵容构筑与数值体检

在配队页轻点「图解」可查看单位的两条进阶与适用联动。营地顶部显示下一夜特殊狼群和数量，点问号看威胁说明。货架支持锁货、按权重刷新和进阶二选一；已买生效的联动可点开看。结算展示战报、实际伤害构成和两种奖励。前四据点先教投矛与配队，基础教学后的据点重玩可使用完整营地系统。

金币用于「补给站 → 操练」逐件培养武器、同伴与防线蓝图；5／10／20 级对应专属强化、机制强化和终阶质变。招募券用于军需与招募。操练在主线和星辉岛都生效。数值近似与营地预算可用 [专项体检](tools/balance-check.mjs) 复核。

开发自测包的「DEV」角标直接显示运行中的构建版本，点击角标或「设置 → 开发工具」打开沙盒。沙盒中的预设、演练和切换不改真实存档。

### TapTap H5 功能配置

TapTap 构建读取 [platforms/taptap/config.json](platforms/taptap/config.json)。这里仅填写公开的客户端标识，不存放账户凭据；字段为空时不调用相应平台能力，普通浏览器仍可正常游玩。

- `achievementIds`：将 [游戏内成就 ID](src/achievements.js) 映射到后台配置好的 TapTap **普通成就 ID**。读取旧存档和新解锁时同步，本地保存和提示不依赖平台。
- `leaderboardIds`：按进度、成就数、挑战、时长（秒）、星数填写公开榜的客户端 ID。每项的 `all`、`week`、`month` 分别对应永久、按周重置、按月重置的独立榜单，均使用整数、降序并保留当期最佳。缺少或重复的 ID 不显示；完整配置需要 15 个不同榜单。TapTap 与小红书各用各的数据，共用同一个游戏内界面。启动只向总榜同步本地记录；挑战的周/月榜只使用当次结算成绩。
- `shareTemplateIds`：按场景填已审核通过的 TapTap 模板 ID。`battle` 用于战斗结算（含撤退）；`achievement`、`ranking`、`progress`、`recruit` 分别用于成就、本人精确排名、未取到精确名次时的主线进度、抽出新传说的招募结果。未过审的场景留空，不复用结算模板；动态数据在游戏内海报上，不透传到 TapTap 固定卡片文案。
- `shareRewardTemplateId`：使用获批的独立奖励模板。通关前四处据点后，每天自愿首次成功分享给一次免费十连，与存档现有首次分享额度共用。不因打开原生面板、失败或取消而发奖。只有宿主支持分享结果才显示入口。
- H5 震动、防熄屏和保存海报按宿主能力启用；网页唤醒锁不可用时正常降级。小红书笔记、粉丝礼和带图评论不在 TapTap 展示。

`dist/taptap/pkg` 在普通浏览器打开时没有宿主注入的 `tap`，不会显示 TapTap 分享或排行榜入口。正式配置后用 TapTap 宿主自测。参阅 [H5 接入文档](https://developer.taptap.cn/minigameapidoc/dev/engine/h5-adaptation/)。

## 美术和音乐

### 商店展示素材

商店素材按游戏版本保存在 [store/](store/)，供 TapTap 和小红书复用。素材独立于运行时资源，不随游戏包分发。

| 展示位置 | 文件 | 像素尺寸 |
| --- | --- | --- |
| TapTap、小红书共用图标 | [icon.png](store/0.6.3/icon.png) | 1254 × 1254 |
| TapTap 横版宣传图（一矛化三） | [taptap-banner.jpg](store/0.8.81/taptap-banner.jpg) | 1920 × 1080 |
| TapTap 方版宣传图（竖屏实机视频封面） | [taptap-square.jpg](store/0.8.81/taptap-square.jpg) | 1440 × 1440 |
| 微信小游戏通用封面（无文字、无蒙版，JPG 不超过 80 KB） | [wechat-cover.jpg](store/0.8.81/wechat-cover.jpg) | 650 × 250 |
| 小红书竖版封面 | [xhs-cover.png](store/0.6.3/xhs-cover.png) | 1086 × 1448 |
| TapTap 竖屏截图 | [screenshots/](store/0.6.3/screenshots/) | 840 × 1800 |

图标和宣传图由 AI 根据本作的影狼、烽火台与极光雪原创作。改版时优先参考[横版原图](store/0.8.81/originals/banner.png)与[方版原图](store/0.8.81/originals/square.png)。两种比例都用三支标枪和双塔同伴表现玩法，图内只放游戏名。图标和小红书封面本身就是原图。

截图取自 0.6.3 游戏渲染画面，按文件名前缀依次展示狼王、沙盘、北岸桥头堡、配队、蓄力瞄准和营地。界面或玩法变化后请从新版游戏重新取景，按版本另存并更新本表。上传回执、二维码和临时素材留在仓库外或已忽略的 `dist/` 中。

### 分享海报

战斗使用[影狼原图](store/0.6.3/originals/square.png)，营地、招募和成就使用[拾晶鸦原图](store/0.6.4/originals/camp.png)。[assets/share/](assets/share/) 下的两张 900 × 900 JPEG 随小红书和 TapTap H5 构建分发，打开分享面板时按场景加载。

[共用文案](src/share-content.js)与[海报绘制](src/share-poster.js)将实际结果合成 900 × 1200 图片。TapTap 与小红书各自发送可打开游戏的原生卡片；只有支持相册权限、存储和保存接口的宿主才显示对应的保存动作。

### 游戏内资源

- 在游戏目录运行 `node tools/render-items.mjs`，从同伴、设施模型与专用道具模型重新绘制透明图集 [assets/items.png](assets/items.png)。格位顺序与 [src/item-icons.js](src/item-icons.js) 对应。三端构建均携带同一张图集。
- [src/score.js](src/score.js) 使用 Web Audio 缓存短音色，按场景实时编排乐句。音效和音乐分别保存开关。

## 操作说明

- **按住鼠标左键 / 触屏全屏任意位置滑动**：拖动瞄准（固定抛物线，不随按住时间飘移），蓄满 1.25 秒激发「微光贯穿矛」
- **松手**：甩出微光标枪
- **快速轻点雪地上的晶石**：甩出拾取钩爪取回晶石（与投矛共用冷却）
- **Space / R**：结算页有“再战一次”时一键重开

## 架构与后续扩展预留

- [src/wolf.js](src/wolf.js)：程序化 9 节骨骼蒙皮暗影影狼（直冲 / 三段式扑击 / 受击闪白），统一输出 `{ root, attachNode, scaleFactor, update, setFlash, getHitCenters }`，后续可无缝替换为外部 `.glb` 模型。
- [src/scene.js](src/scene.js)：雪夜哨站、灯光、飘雪与站位。各据点景物见 [src/battle-landscape.js](src/battle-landscape.js)，同伴和两侧错层哨台见 [src/watchers.js](src/watchers.js)。
- [src/spear.js](src/spear.js)：微光标枪（统一 `+Z` 朝前）、3D 弧形柔光锥（末端落地/被物体截断）、烈焰附魔与飞行拖尾。
- [src/roguelike.js](src/roguelike.js)：9 张肉鸽机制卡池（霜晶猎手 / 附魔烈焰门 / 尖刺拒马 / 极速蓄力 / 三连齐射 / 疾风连掷 / 矛袋 / 火把掷手 / 捕兽夹）及对应 3D 可见同伴/防线实体。
- [src/campaign.js](src/campaign.js)：大关「雪原前哨」10 个小关、敌人属性与晶石 / 商店经济参数。
- [src/loot.js](src/loot.js)：雪地晶石与拾取钩爪。
- [src/audio.js](src/audio.js)：纯 Web Audio API 程序化音效，零外部音频文件。
- [src/xhs-bridge.js](src/xhs-bridge.js) & [platforms/xiaohongshu/build.mjs](platforms/xiaohongshu/build.mjs)：小红书小工具容器适配与离线打包脚本。
