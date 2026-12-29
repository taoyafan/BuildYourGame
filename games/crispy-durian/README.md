# 脆皮榴莲

水果摊 3 选 1 挑果（看圆屁股与宽刺、敲壳听声、看价签），按住连续压碎晶莹脆皮，再继续用力捏扁挤爆，噗叽弹出 Q 弹奶油果肉或脑洞彩蛋（猫山王本猫、暴富金砖、迷你套娃、卧底香蕉）。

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
