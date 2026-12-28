# 小红书小工具技术与避坑手册

本手册记录小红书小工具容器的通用技术约束、移动端适配与排查方法。上传、预览、送审与发版流程使用已安装的 `minitool-zip-builder` 和 `redapp-cli` skill，离线预检使用[小红书预检工具](../tools/README.md)。

## 容器安全策略（CSP）与打包白名单

- **禁止内联脚本与行内事件**：容器 CSP 不含 `unsafe-inline`。`index.html` 中不得保留内联 `<script>` 或 `oncontextmenu="..."` 等行内事件，需抽为外链 `.js` 并使用 `addEventListener`。
- **禁止动态代码执行**：容器禁止 `eval` 与 `new Function(...)`。引擎或第三方库若在启动或运行期调用 `Function(...)`，需在构建后静态化替换，否则真机抛 `EvalError` 白屏。
- **文件后缀白名单**：部分二进制或音频后缀（如 `.wav`、`.bin`）不在平台允许的静态文件白名单内，打包审核会拒包；音频优先使用允许的格式（如 `.mp3`）或 Web Audio 合成，引擎二进制资产需按白名单处理。
- **不要用宽松 CSP 做本地验收**：带 `unsafe-inline` 的本地服务器会放行内联脚本导致“本地正常、真机黑屏”，本地需用严格 CSP 验证。

## 原生外壳避让与安全区

- 容器在画布顶部浮一层**原生导航外壳**（左返回、右分享两个圆形按钮），不在 DOM 内且无法通过接口隐藏。在 390px 宽度设计空间下约覆盖 `y: 28～82`。
- 布局需同时避让系统状态栏（`env(safe-area-inset-top)`）和原生导航外壳（预留约 52px 顶部空间），底部避让手势条（`env(safe-area-inset-bottom)`），同时保持背景渐变延伸到底边，避免手势区上方出现割裂横线。

## 移动端 H5 / WebView 防长按选区

所有触屏、长按、拖拽类 H5 小工具（小红书、微信、TapTap 移动端 WebView 均适用），首版必须同时做好三层防护，避免 iOS 长按弹出文字选区、放大镜或拷贝菜单：

1. **CSS**：全局添加 `-webkit-touch-callout: none; -webkit-user-select: none; user-select: none;`，触控区域内的装饰文字设 `pointer-events: none`（仅对真实 `<input>` / `<textarea>` 放行 `user-select: text`）。
2. **全局事件**：在 `document` 上拦截非输入控件的 `selectstart`、`contextmenu`、`gesturestart` 并调用 `preventDefault()`。
3. **核心触控热区**：额外监听 `touchstart` 与 `touchmove`（`{ passive: false }`），并在游玩态调用 `preventDefault()`，不要只依赖 `pointerdown`。

## 互动接口与状态恢复

- **评论跳转（`interactionOpenApi`）**：会切换至公开评论区。局内跳转前通过 `miniToolSnapshotInfo` 与容器存储 / `localStorage` 保存当前进度，并在界面说明返回路径，真机验证返回后原位恢复。
- **发布笔记（`postNote`）**：发送图文或视频前先让用户查看真实成品，允许编辑标题与正文；图片可结合 `writeTempFile` 转临时文件。需在真机确认实际支持的媒体格式与挂载同款入口。
- **保存相册（`saveImageToPhotosAlbum`）**：云端安全扫描（`JS-MEDIA-001`）要求相册写入调用必须直接写在 `onclick` / `tap` 等明确用户手势回调的词法作用域内，不可抽到独立辅助函数或高阶包装函数中，否则会被拦截拒包。送审含相册保存能力的小工具时需勾选 `photos` 授权。
- **容器存档**：需要小红书客户端 9.46.0 及以上；迁移本地存档时逐项读回校验并保留浏览器原有存档。
- **排行榜与权限**：需要小红书客户端 9.51 及以上，送审与上传时在 `advancedAbilities` 和 `authorizations` 中配置 `apiCloudStore`（对应排行榜及用户头像昵称授权）。

## 视频与静态成品导出参考

需要导出高清竖屏视频和静态成品的小工具，建议采用独立离屏画布，分离画面、操作控件与导出层：

- **视频编码**：优先使用设备硬件编码器（WebCodecs）输出 1080×1920、30fps 视频，由 `mp4-muxer` 封装；兼容模式回退到 `h264-mp4-encoder` 输出 720×1280、24fps 视频。
- **音频编码**：优先使用设备原生编码能力；兼容模式可使用内置 FFmpeg AAC WebAssembly 的编码模块（如 `@mediabunny/aac-encoder`），在两个声音开关都关闭时导出静音视频。
- **导出交互**：按帧展示进度，支持取消与失败恢复；封面使用完整成品图。

## 常见真机排查顺序

1. **先排 CSP**：用严格 CSP 本地静态服务复现，确认无内联脚本与 `EvalError`。
2. **隔离容器能力**：无法区分是包体问题还是容器问题时，先发极简静态自检页，在真机屏幕打印外置脚本、`eval`/`new Function`、WebGL、`fetch`/`arrayBuffer` 等能力结果。
3. **排查黑屏**：在开发包挂载全局错误覆盖层（`window.onerror` + `unhandledrejection` + `console.error` 输出到 DOM），WebGL 场景可用 `gl.readPixels` 采样判断是未绘制还是未上屏。
4. **已知无害噪音**：
   - 未送审前调用 `status --app-id` 返回“小工具不存在”属正常现象，不代表预览失败。
   - 预览环境偶尔出现 `mini-app-simulator: blocked` 的 rejection，来自容器自身，无害。
