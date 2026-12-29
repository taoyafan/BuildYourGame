# 鱼群来信

面向小红书的竖屏鱼群手绘小工具，项目代号 tide-ink。当前为 H5 与小红书预览样片。

在本目录首次运行 `npm ci`，再运行 `npm run build`，用浏览器打开 `dist/index.html`。首次打开时可直接回答「你今年去看海了吗？」，也可点弹窗外关闭，关闭按钮在五秒后出现。点「开始」或轻触海面让爱心散开，再落笔画画。点顶部题目或「灵感」临摹，点画笔选粗细，点鱼群搭配海景，点右上角切换全屏创作，点「完成」定稿并看回放。左侧波纹控制绘画水声，音符控制背景音乐，两者默认开启。

在仓库根目录运行 `python tools/xhs.py tide-ink check`，从 `dist/pkg/` 构建并审计跳过关注查询的开发包。正式候选包使用 `check --release`（输出至 `dist/release/pkg/`），送审候选预览使用 `preview --release --icon-file-id <真实图标ID>` 启用关注查询，`check-submit` 会同步检查包内模式及关注接口。使用离屏画布缓存，按高消耗配置打包，预检权限清单为空。通用预检流程见[预检工具说明](../../tools/README.md)，容器技术约束见[小红书技术手册](../../platforms/xiaohongshu.md)。

浏览器可下载静态图和带 AAC 音轨的 MP4（两个声音开关都关闭时导出静音视频），小红书评论和发笔记需在客户端验证。视频导出采用独立画布：优先设备编码器 1080×1920@30fps（`mp4-muxer`），兼容模式 `h264-mp4-encoder` 720×1280@24fps + [@mediabunny/aac-encoder](https://www.npmjs.com/package/@mediabunny/aac-encoder/v/1.40.0)（依赖版本见 `package-lock.json`）。

[立项实验卡](docs/experiment.md) · [设计与互动细则](docs/design.md) · [运营复盘](docs/复盘.md) · [宣传资料](marketing/README.md) · [作品待办](TODO.md) · [归档规则](../../workflow/归档与发布.md)
