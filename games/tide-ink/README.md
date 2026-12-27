# 鱼群来信

面向小红书的竖屏鱼群手绘小工具，项目代号 tide-ink。当前为 H5 与小红书预览样片。

在本目录首次运行 `npm ci`，再运行 `npm run build`，用浏览器打开 `dist/index.html`。首次打开时可直接回答「你今年去看海了吗？」，也可点弹窗外关闭，关闭按钮在五秒后出现。点「开始」或轻触海面让爱心散开，再落笔画画。点顶部题目或「灵感」临摹，点画笔选粗细，点鱼群搭配海景，点右上角切换全屏创作，点「完成」定稿并看回放。左侧波纹控制绘画水声，音符控制背景音乐，两者默认开启。

在仓库根目录运行 `python tools/xhs.py tide-ink check`，从 `dist/pkg/` 构建并审计跳过关注查询的开发包。正式候选包使用 `check --release`，输出至 `dist/release/pkg/`，按[预检工具说明](../../tools/README.md)单独扫码验收。使用离屏画布缓存，按高消耗配置打包，预检权限清单为空。浏览器可下载静态图和带 AAC 音轨的 MP4，两个声音开关都关闭时导出静音视频，小红书评论和发笔记需在客户端验证。

视频和静态成品使用独立画布。优先用设备编码器输出 1080×1920、30 帧视频，由 mp4-muxer 封装。兼容模式用 h264-mp4-encoder 输出 720×1280、24 帧视频。音频编码优先使用设备能力，兼容模式通过 [@mediabunny/aac-encoder](https://www.npmjs.com/package/@mediabunny/aac-encoder/v/1.40.0) 内置的 FFmpeg AAC WebAssembly 模块编码音频，构建时无损压缩。依赖版本见 package-lock.json，编码器构建参数和源码入口见依赖包 README 及 src/bridge.c。

[立项与验收](docs/experiment.md) · [宣传资料](marketing/README.md) · [作品待办](TODO.md)
