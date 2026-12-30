# 脆皮捏捏开榴莲

按住盘中的脆皮榴莲，糖衣从落点出现细纹、脆裂，碎片随手指陷进奶黄软芯。每次挤压弹出一房，松手再捏，揭晓果肉或隐藏彩蛋。揭晓自动入账，按款式和品质点亮图鉴。可以戳动果肉、发布竖屏视频笔记、晒图或在采购地图选择摊位、挑选下一颗。

[画面与交互](docs/design.md) · [素材与生成提示词](docs/art.md)

## 文档与待办

- [立项实验卡](docs/experiment.md)
- [产品手感目标](docs/feel.md)
- [画面与交互设计](docs/design.md)
- [游戏内素材](docs/art.md)
- [待办](TODO.md)
- [宣传素材](marketing/README.md)

## 本地构建与预检

在仓库根目录执行：

```powershell
npm ci --prefix games/crispy-durian
node games/crispy-durian/build.mjs dev
python tools/xhs.py crispy-durian check
python tools/xhs.py crispy-durian check --release
```

本地快速体验可打开 `games/crispy-durian/dist/index.html`（仅用于交互自查，最终以小红书平台模拟器与双端真机扫码为准）。
