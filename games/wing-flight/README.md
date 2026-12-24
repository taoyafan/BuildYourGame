# 假如你有一个翅膀（wing-flight）

面向小红书离线 H5 小工具的 3D 反差职场物理飞行小游戏。

玩家用左右两根手指分别上下拖动屏幕下方的圆形控制钮，以 1:1 绝对位置实时操控丑萌打工小人背上的一对超大白翅膀：慢抬快压起飞加速、双翅张平滑翔、左右不对称滚转拐弯，从写字楼窗口一跃而出，穿梭高楼峡谷与横风，连续钻过金色加速环冲向「下班自由！」终点。

## 文档与规范

- [实验计划](./docs/experiment.md)
- [待办清单](./TODO.md)
- [小红书超短局心理与设计参考](../../workflow/xiaohongshu-game-design.md)

## 本地构建

```powershell
cd games/wing-flight
npm install
npm run build
```

构建产物位于 `dist/`：
- `dist/pkg/`：小工具静态包目录（可用于 `redapp dev --dir "./dist/pkg" --agent` 本地模拟器调试）
- `dist/wing-flight-xhs.zip`：待上传小红书创服平台的离线 ZIP 包
- `dist/wing-flight-preview.html`：单文件 H5 预览页（浏览器快速体验用，不能替代真机验收）
