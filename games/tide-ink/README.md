# 鱼群来信

面向小红书的竖屏鱼群手绘小工具，项目代号 tide-ink。当前为 H5 与小红书预览样片。

在本目录首次运行 `npm ci`，再运行 `npm run build`，用浏览器打开 `dist/index.html`。首次打开可回答新年愿望或点弹窗外关闭。点「写字」选热词可直接成片；文字、图案和照片均支持移动、缩放和临摹。文字和图案可让小鱼自动画，照片可调底图透明度。点「开始」或轻触海面让爱心散开，再落笔画画。点画笔选粗细，点鱼群搭配海景，右上角切换全屏。左侧波纹控制绘画水声，音符控制背景音乐，两者默认开启。

在仓库根目录运行 `python tools/xhs.py tide-ink check` 构建并审计开发包。正式候选包使用 `check --release`（输出至 `dist/release/pkg/`），候选预览使用 `preview --release --icon-file-id <真实图标ID>`。两种模式分开存储，限定权益采用返回自确认。按高消耗配置打包，相册需 `photos` 权限。通用预检流程见[预检工具说明](../../tools/README.md)，容器技术约束见[小红书技术手册](../../platforms/xiaohongshu.md)。

浏览器可下载静态图和带 AAC 音轨的 MP4（两个声音开关都关闭时导出静音视频），小红书评论和发笔记需在客户端验证。视频导出采用独立画布：优先设备编码器 1080×1920@30fps（`mp4-muxer`），兼容模式 `h264-mp4-encoder` 720×1280@24fps + [@mediabunny/aac-encoder](https://www.npmjs.com/package/@mediabunny/aac-encoder/v/1.40.0)（依赖版本见 `package-lock.json`）。

[立项实验卡](docs/experiment.md) · [设计与互动细则](docs/design.md) · [运营复盘](docs/复盘.md) · [宣传资料](marketing/README.md) · [作品待办](TODO.md) · [归档规则](../../workflow/归档与发布.md)
