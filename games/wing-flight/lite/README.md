# 一指飞下班 · 单手版

从写字楼跳窗，单指在任意位置按下起飞。上拖拍翅爬升，下拖俯冲加速，按住保持高度，松手缓降。

左右与双手版共用[滚转和侧滑物理](../shared/src/banking.js)。按下处是横向中位，向右拖会抬左翼、压右翼。越过中位死区后，压翼幅度随横拖距离线性增加，指示点到达横条边缘时压翼幅度达到上限，继续横拖也不会加大。手指停在右侧时，角色倾斜到上限后保持该角度转弯，回到中位或松手仍有惯性。提前滑到中位左侧抵消右倾，快摆平时再回中。向左转时方向相反。

两版使用[同一套正式赛道和飞行引擎](../shared/src/flight-engine.js)。同一种子下环的位置、大小、间距和侧风一致。穿环触发前向加速。持续压翼不会侧翻，漏环、触地或撞楼会结束飞行。续飞会在最近的环前水平悬停，等下一次按下。

起飞前显示「↕ 升降」和「↔ 左右倾斜」，触摸后直接进入正式挑战。小红书使用开场投票和视频笔记续飞，B 站直接起飞、分享战绩续飞。免费挑战用完后检测关注。两端各自需要独立的平台项目和排行榜。

- [构建入口](../README.md) · [实验目标](docs/experiment.md) · [验收](TODO.md) · [宣传资料](marketing/README.md)
- 从系列目录运行 `npm run build:lite:web`，打开 `lite/dist/wing-flight-lite-web-preview.html`。
- 小红书包为 `dist/wing-flight-lite-xhs.zip`，B 站包为 `dist/wing-flight-lite-bilibili.zip`，路径从本版目录算起。
- 小红书排查权限提示时，在系列目录运行 `npm run build:lite:xhs -- --local-rank`，使用 `lite/dist/wing-flight-lite-local-xhs.zip`。该包仅展示个人成绩，正式包保留平台榜单。
- 原创器乐《晴空下班》由 Sound 生成，32 秒循环。运行音轨为 [flight.mp3](assets/audio/flight.mp3)，本机原录和循环母带位于 YAFAN 的 `lite/art/audio/本机/`。
