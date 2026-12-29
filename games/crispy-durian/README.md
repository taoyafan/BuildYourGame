# 脆皮榴莲

把焦糖、草莓、抹茶、黑巧等晶莹脆皮裹在榴莲外层，亲手点按敲裂、按住捏碎脆壳，再沿中缝掰开揭晓今天的「报恩榴莲」还是「报仇榴莲」。

## 文档与待办

- [立项实验卡](docs/experiment.md)
- [待办](TODO.md)
- [宣传素材](marketing/README.md)

## 本地构建与预检

在仓库根目录执行：

```powershell
node games/crispy-durian/build.mjs dev
python tools/xhs.py crispy-durian check
python tools/xhs.py crispy-durian check --release
```

本地快速体验可打开 `games/crispy-durian/dist/index.html`（仅用于交互自查，最终以小红书平台模拟器与双端真机扫码为准）。
