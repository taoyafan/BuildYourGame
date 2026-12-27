# 互动内容实验流程

方向和投入见[工作室战略](strategy.md)。以积累粉丝为核心目标，重视关注率，通过官方笔记互动和用户创作传播扩大触达。

## 从选题到复盘

1. **选题**。从 [Dot 日报](../research/README.md)和粉丝提议选出可验证的创意。能在本轮直接验证就进入项目，其他候选放[工作室待办](../TODO.md)。
2. **立项**。每款作品立项时在 `games/<id>/` 创建 `TODO.md`，从作品 README 链接，按需使用「待讨论」「待实现」「待验收」。在 `docs/experiment.md` 写目标用户、一个主假设、时间预算、最小体验、两种玩家成品、分发方式、可观察的反馈和停止条件。设计官方演示时同步设计玩家发帖场景。
3. **出样**。陌生人无需教程就能做出第一件作品。按[成片准则](ugc.md)真机检查用户实际能分享的画面。记录版本、复现步骤、包体、构建命令与可测指标。轻挑战另见[短局参考](xiaohongshu-game-design.md)。
4. **分发**。按[宣发运营](宣发运营.md)制作一条小红书主笔记。B 站 Toy 只在低成本复用时测试，数据单列。各版投放资料归项目 `marketing/README.md`。
5. **复盘**。Dot 按[作品复盘工作流](复盘.md)将结论写入对应版本的 `docs/复盘.md`。

## 小红书交互与制作

- 立项时可从[互动设计参考 · 鱼群来信](互动设计参考.md)选用开场评论、创作反馈、成品分享和再次创作时的关注引导。末尾有可复制到立项说明的简表。
- 按作品需要选取创作完成、意外翻车或突破纪录的瞬间。发笔记（`postNote`）前让用户查看成品与编辑文案，确认实际支持的媒体格式和同款入口。评论、关注和分享错开，用户自主选择。
- 发评论（`interactionOpenApi`）会切至评论区。局内跳转前通过 `miniToolSnapshotInfo` 和本地存储保存进度，说明返回路径，真机验证原位恢复。关注采用自愿提示。
- 题材适合时优先程序化 3D。以离线包体、移动端性能和成片观感决定复杂度。分离画面、操作控件和导出层，便于输出干净画面。

## 移动端 H5 / WebView

- **禁止 iOS 长按选区与放大镜**：所有触屏/长按/拖拽类 H5 游戏（小红书、微信、TapTap 移动端 WebView 均适用），首版必须同时做好三层防护，避免 iOS 长按弹出文字选区、放大镜或拷贝菜单：
  1. CSS 全局添加 `-webkit-touch-callout: none; -webkit-user-select: none; user-select: none;`，触控区域内的装饰文字设 `pointer-events: none`（仅对真实 `<input>` / `<textarea>` 放行 `user-select: text`）。
  2. `document` 全局拦截非输入控件的 `selectstart`、`contextmenu`、`gesturestart` 并调用 `preventDefault()`。
  3. 游戏核心触控热区额外监听 `touchstart` 与 `touchmove`（`{ passive: false }`）并在游玩态调用 `preventDefault()`，不要只依赖 `pointerdown`。
