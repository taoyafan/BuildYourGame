# 鱼群来信

面向小红书的竖屏鱼群手绘小工具，项目代号 tide-ink。当前为 H5 与小红书预览样片。

在本目录运行 `node build.mjs`，用浏览器打开 `dist/index.html`。首屏展示鱼群爱心，直接落笔即可开始自己的作品。换色保留笔迹，点预览隐藏控件，停笔欣赏时也会自动隐藏，轻触返回。左侧波纹控制绘画水声，音符控制背景音乐。

小红书预览构建使用 `node build.mjs` 输出的 `index.html`、含音频的外置 `ocean.js` 与 `reef.png`。按安装的打包技能审计并补齐清单。鱼群使用离屏画布缓存，不调用排行榜或其他需申请权限的接口。

[立项与验收](docs/experiment.md) · [宣传资料](marketing/README.md) · [作品待办](TODO.md)
