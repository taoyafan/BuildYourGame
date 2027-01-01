# 我要飞着下班 · 双手版

[小红书运营复盘](docs/复盘.md)

小红书开发预览包可免关注连续挑战，按正常顺序解锁关卡。送审候选包启用关注核验。

面向小红书小工具和 B 站 Toy 的 3D 职场物理飞行小游戏。按[系列运营目标](../docs/experiment.md)验证玩家高光传播、宣传互动和账号增长。

六点下班，高马尾女主角展开樱花羽翼飞出写字楼。双指一起下扇爬升，抬回再扇，停止拍翅自然缓降，左右手高度差控制转向。第一关「逃离公司」穿过五环，第二关「奔向大海」穿过八环，第三关「自由飞行」在夜间城市与海湾之间无尽飞行，按无尽距离排名。

从首页进入第一关时从办公室出窗，重试或进入其他关卡直接起飞。十字路口可以横向调整位置，路线继续向前。街角、广场和空中连廊由程序搭建，场景与碰撞共享街区布局。

## 文档与规范

- [立项实验卡](./docs/experiment.md)
- [设计与互动细则](./docs/design.md)
- [B 站 Toy 互动设计与构建](./docs/bilibili-toy.md)
- [待办清单](./TODO.md)
- [宣传资料](./marketing/README.md)
- [小红书超短局心理与设计参考](../../../workflow/短局设计参考.md)

## 游戏配乐

《六点起飞》游戏循环版为 Sound 原创器乐，120 BPM，48 秒。运行音轨为 [assets/audio/flight.mp3](./assets/audio/flight.mp3)，构建时内嵌到小工具脚本与单文件预览。声音由 [共享音频模块](../shared/src/audio.js) 控制。游戏版母带与试听文件在 `YAFAN` 的 `art/audio/本机/`，宣传视频的配乐单独收录在[宣传资料](./marketing/README.md)。

## 本地构建

```powershell
cd games/wing-flight
npm install
npm run build:classic:xhs
npm run build:classic:bilibili
```

构建产物在 `classic/dist/` 下。以下路径从双手版目录算起。
- `dist/bilibili/` 和 `dist/wing-flight-bilibili.zip` 用于 B 站 Toy 预览。
- `dist/pkg/`：小工具静态包目录（可用于 `redapp dev --dir "./dist/pkg" --agent` 本地模拟器调试）
- `dist/wing-flight-xhs.zip`：待上传小红书创服平台的离线 ZIP 包
- `dist/wing-flight-preview.html`：单文件 H5 预览页（浏览器快速体验用，不能替代真机验收）
