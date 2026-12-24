# 微光守望（Ember Watch）

[设计与实验](docs/) · [宣传素材](marketing/README.md) · [归档规则](../../AGENTS.md#游戏目录与素材归档)

3D 风格化 Low-Poly 迎面暗影兽潮 + 按住蓄力抛物线投掷原型（Three.js）。  
实验假设、指标与停止规则见 [experiment.md](docs/experiment.md)。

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

金币用于「补给站 → 操练」逐件培养武器、同伴与防线蓝图；5／10／20 级对应专属强化、机制强化和终阶质变。招募券用于军需与招募。操练在主线和星辉岛都生效。难度、经济与单卡价值可用 [数值体检](tools/balance-check.mjs) 复核。

开发自测包的「DEV」角标直接显示运行中的构建版本，点击角标或「设置 → 开发工具」打开沙盒。沙盒中的预设、演练和切换不改真实存档。

### TapTap H5 功能配置

TapTap 构建读取 [platforms/taptap/config.json](platforms/taptap/config.json)。这里仅填写公开的客户端标识，不存放账户凭据；字段为空时不调用相应平台能力，普通浏览器仍可正常游玩。

TapTap 正式包在本机保存主线进度、成就和营地断点，自动通过 [云存档](platforms/taptap/cloud-save.js) 在后台同步。每台设备轮换两份云记录。启动时优先保护本机未结算的战斗，其余情况按据点、星数、挑战进度、游玩时长和存档时间选择进度。金币和招募券随整份进度读取。断网时使用本机记录，恢复网络后重试上传，下载结果仅在启动时应用。开发包与线上云存档隔离。

- `achievementIds`：将 [游戏内成就 ID](src/achievements.js) 映射到后台配置好的 TapTap **普通成就 ID**。读取旧存档和新解锁时同步，本地保存和提示不依赖平台。
- `leaderboardIds`：按进度、成就数、挑战、时长（秒）、星数填写公开榜的客户端 ID。每项的 `all`、`week`、`month` 分别对应永久、按周重置、按月重置的独立榜单，均使用整数、降序并保留当期最佳。缺少或重复的 ID 不显示；完整配置需要 15 个不同榜单。TapTap 与小红书各用各的数据，共用同一个游戏内界面。启动只向总榜同步本地记录；挑战的周/月榜只使用当次结算成绩。
- `shareTemplateIds`：按场景填已审核通过的 TapTap 模板 ID。`battle` 用于战斗结算（含撤退）；`achievement`、`ranking`、`progress`、`recruit` 分别用于成就、本人精确排名、未取到精确名次时的主线进度、抽出新传说的招募结果。未过审的场景留空，不复用结算模板；动态数据在游戏内海报上，不透传到 TapTap 固定卡片文案。
- `shareRewardTemplateId`：使用获批的独立奖励模板。通关前四处据点后，每天自愿首次成功分享给一次免费十连，与存档现有首次分享额度共用。不因打开原生面板、失败或取消而发奖。只有宿主支持分享结果才显示入口。
- H5 震动、防熄屏和保存海报按宿主能力启用；网页唤醒锁不可用时正常降级。小红书笔记、粉丝礼和带图评论不在 TapTap 展示。

`dist/taptap/pkg` 在普通浏览器打开时没有宿主注入的 `tap`，不会显示 TapTap 分享或排行榜入口。正式配置后用 TapTap 宿主自测。参阅 [H5 接入文档](https://developer.taptap.cn/minigameapidoc/dev/engine/h5-adaptation/)。

## 美术和音乐

模型、特效、图标和宣传图的统一标准见[美术风格](docs/美术风格.md)。

### 商店展示素材

素材怎么做、怎么测、怎么看数据见[宣发运营](docs/宣发运营.md)。[宣传素材索引](marketing/README.md)列出三端图标、封面、截图、成片、制作工程和文案。发布时先按用途核对规格和渠道状态。

### 分享海报

战斗使用[影狼原图](marketing/品牌/宣传原画/影狼.png)，营地、招募和成就使用[拾晶鸦原图](marketing/品牌/宣传原画/拾晶鸦.png)。[assets/share/](assets/share/) 下的两张 900 × 900 JPEG 随三端构建分发，按场景加载。

[共用文案](src/share-content.js)与[海报绘制](src/share-poster.js)将实际结果合成 900 × 1200 图片。TapTap 与小红书各自发送可打开游戏的原生卡片；只有支持相册权限、存储和保存接口的宿主才显示对应的保存动作。

微信由[转发适配器](platforms/wechat/share.js)处理。右上角菜单使用影狼封面，支持的客户端可分享到朋友圈。结算、成就、传说招募结果及设置中的「分享进度」使用共用文案和微信原生 Canvas 生成 750 × 600 好友卡片，图片尚未就绪或导出失败时用包内底图。无需配置后台图片编号。分享完全自愿，补给加赠独立领取。

### 游戏内资源

- 在游戏目录运行 `node tools/render-items.mjs`，从同伴、设施模型与专用道具模型重新绘制透明图集 [assets/items.png](assets/items.png)。格位顺序与 [src/item-icons.js](src/item-icons.js) 对应。三端构建均携带同一张图集。
- [src/score.js](src/score.js) 使用 Web Audio 缓存短音色，按场景实时编排乐句。音效和音乐分别保存开关。

## 操作说明

- **按住鼠标左键 / 触屏全屏任意位置滑动**：拖动瞄准（固定抛物线，不随按住时间飘移），蓄满 1.25 秒激发「微光贯穿矛」
- **松手**：甩出微光标枪
- **快速轻点雪地上的晶石**：甩出拾取钩爪取回晶石（与投矛共用冷却）
- **Space / R**：结算页有“再战一次”时一键重开

## 架构与后续扩展预留

- 战斗分三层，正式游戏、数值体检和自动试玩共用同一份规则，改数值或机制只改这里：
  - [src/battle.js](src/battle.js)：战斗规则的唯一来源，不依赖画面和声音，Node 可直接运行。发生的事通过事件通知外部。[src/camp.js](src/camp.js) 是营地收入、货架、购买与断点规则。
  - [src/battle-view.js](src/battle-view.js)：把战斗事件变成特效、声音和手感，不改变战斗结果。[src/first-person.js](src/first-person.js) 是镜头、手持矛、瞄准光锥，并规定一帧的先后顺序。
  - [src/main.js](src/main.js)：界面、输入、存档、结算与平台接线。
- [src/enemies.js](src/enemies.js)：各类狼的外形。披甲兽、啃障狼、嚎叫狼的体型、配色和特征见 [src/wolf-breeds.js](src/wolf-breeds.js)。
- [src/wolf.js](src/wolf.js)：程序化骨骼蒙皮影狼，普通影狼造型与步态见 [src/shadow-wolf.js](src/shadow-wolf.js)（直冲 / 三段式扑击 / 受击闪白），统一输出 `{ root, attachNode, scaleFactor, update, setFlash, getHitCenters }`。
- [src/scene.js](src/scene.js)：雪夜哨站、灯光、飘雪与站位。各据点景物见 [src/battle-landscape.js](src/battle-landscape.js)，同伴和两侧错层哨台见 [src/watchers.js](src/watchers.js)，火把掷手见 [src/torchbearer.js](src/torchbearer.js)，霜晶猎手见 [src/frost-hunter.js](src/frost-hunter.js)，重弩手、采集员、战鼓手见 [src/arbalester.js](src/arbalester.js)、[src/collector.js](src/collector.js)、[src/drummer.js](src/drummer.js)，拾晶鸦见 [src/raven.js](src/raven.js)。人形同伴共用 [src/night-watch.js](src/night-watch.js) 的身体、布料和动作（含供视频使用的 `cheer()` 欢呼与 `startle()` 受惊）。
- [src/spear.js](src/spear.js)：微光标枪（统一 `+Z` 朝前）、3D 弧形柔光锥（末端落地/被物体截断）、烈焰附魔与飞行拖尾。第一人称的手套与袖口见 [src/spear-grip.js](src/spear-grip.js)。
- [src/roguelike.js](src/roguelike.js)：9 张肉鸽机制卡池（霜晶猎手 / 附魔烈焰门 / 尖刺拒马 / 极速蓄力 / 三连齐射 / 疾风连掷 / 矛袋 / 火把掷手 / 捕兽夹）及对应 3D 可见同伴/防线实体。
- [src/campaign.js](src/campaign.js)：大关「雪原前哨」10 个小关、敌人属性与晶石 / 商店经济参数。
- [src/loot.js](src/loot.js)：雪地晶石与拾取钩爪。
- [src/audio.js](src/audio.js)：纯 Web Audio API 程序化音效，零外部音频文件。
- [platforms/xiaohongshu/bridge.js](platforms/xiaohongshu/bridge.js) & [platforms/xiaohongshu/build.mjs](platforms/xiaohongshu/build.mjs)：小红书小工具容器适配与离线打包脚本。
