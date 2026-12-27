# 鱼群来信

面向小红书的竖屏鱼群手绘小工具，项目代号 tide-ink。当前为 H5 与小红书预览样片。

在本目录首次运行 `npm ci`，再运行 `npm run build`，用浏览器打开 `dist/index.html`。首次打开时可直接回答「你今年去看海了吗？」，也可点弹窗外开始画，关闭按钮在五秒后出现。点顶部题目或「灵感」可以临摹，停笔后轻触唤回工具，点「完成」定稿并看回放。左侧波纹控制绘画水声，音符控制背景音乐，两者默认开启。

在仓库根目录运行 `python tools/xhs.py tide-ink check`，从 `dist/pkg/` 构建并审计跳过关注查询的开发包。正式候选包使用 `check --release`，输出至 `dist/release/pkg/`，按[预检工具说明](../../tools/README.md)单独扫码验收。使用离屏画布缓存，按高消耗配置打包，申请相册权限。浏览器可下载静态图和无声 MP4，小红书评论、发笔记和相册写入需在客户端验证。

[立项与验收](docs/experiment.md) · [宣传资料](marketing/README.md) · [作品待办](TODO.md)
