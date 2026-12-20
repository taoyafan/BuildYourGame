# 小红书小工具

把 Cocos 的 web-mobile 产物适配成小红书小工具并发上去。**游戏源码不动，只改构建产物。**

## 目录

```
xiaohongshu/
  build_minitool.py   一键构建（web-mobile -> 适配 -> 审计 -> zip）
  patch-csp.py        引擎动态代码静态化（升级 Cocos 后要重新核对）
  studio-storage.js  小红书容器存档适配
  serve-csp.js        本地复刻容器 CSP 的验证服务器
  build/              产物（git 忽略）
    minitool/         适配后的目录，可审计
    minitool.zip      上传用的包
```

[共用图标](../marketing/品牌/游戏图标/icon.jpg)为 512 × 512，[送审封面](../marketing/图片/小红书/cover-v2.png)为 3:4 竖版。见[宣传素材索引](../marketing/README.md)。

## 一条命令

```bash
npm --prefix creator run build:web
python xiaohongshu/build_minitool.py
```

产物：`xiaohongshu/build/minitool.zip`，正常是 118 个文件、0.86 MiB 左右，末尾输出 `PASS: N file(s)`。

## 要改什么（6 项，缺一不可）

| # | 位置 | 改法 | 不改会怎样 |
|---|---|---|---|
| 1 | `index.html` 内联 `<script>` | 抽出成外链 `boot.js` | **真机黑屏**。容器 CSP 不含 `unsafe-inline`，`System.import` 整段不执行 |
| 2 | `index.html` 行内事件 `oncontextmenu="..."` | 改 `addEventListener` | 同上，事件和整段脚本一起被拦 |
| 3 | `cocos-js/cc.js` 的 `$P` | `Function(...)` 换成静态闭包 | 模块加载即抛 `EvalError`，白屏 |
| 4 | `cocos-js/cc.js` 的 CCClass 默认值初始化器 | 同上 | 节点销毁重建时报错 |
| 5 | `src/polyfills.bundle.js` 两处 | `Function("return this")()` 换成 `globalThis` | 启动阶段抛错 |
| 6 | 顶部 52px | 画布整体下推（见下节） | 容器返回/分享钮压住标题、加速、叉叉 |

另有一项不是改代码，是绕白名单：**`.wav` / `.bin` 不在平台允许的后缀里**，全部改名成 `.png` 并同步引用，否则审核拒包。代价是音效不响（引擎按图片解码，报 `Error 4930`），游戏可玩。

## 顶部让位（重要）

容器会在画布上方浮一层**原生**导航外壳（左返回、右分享两个圆钮，直径约 54），它不在 DOM 里、也没有接口隐藏。实测它覆盖 y 28～82（390 宽设计空间），正好压住主页标题行和加速按钮，以及各页右上角的关闭叉叉。

处理方式是**把整块画布下推 52px**（外壳 44 + 间距 8），游戏内部布局一行不动：

- `chrome-inset.js`：把 `window.innerHeight` 改小 52（引擎按它算画布尺寸）
- `style.css`：`body { box-sizing: border-box; padding-top: 52px; background: #f3f6f2 }`（`#f3f6f2` 是 canvas 清屏色，留白看起来是同一块背景）

效果：画布从 52 铺到屏幕底，底部导航仍贴底；游戏自己的安全区（`env(safe-area-inset-top)`，真机约 38）叠加后内容从 y≈90 开始，正好落在圆钮下方。

**禁止改 Cocos 源码**。所有适配只在 `xiaohongshu/build/minitool/` 这份复制出来的 H5 里做，`creator/assets/scripts/` 保持原样。

## 容器存档

游戏启动前读取小红书容器 Storage，再迁移该设备上缺少容器副本的游戏存档。容器副本优先，迁移逐项读回校验，并保留浏览器中已有的存档。读写出现问题时可以在小工具内重试。容器 Storage 需要小红书客户端 9.46.0 或以上。

## 上传与送审配置

上传、预览二维码、送审与发版流程直接使用已安装的 `minitool-zip-builder` 与 `redapp-cli` skill，本文仅记录本游戏专属字段：

- `version`：直接沿用 `games/studio-sim/VERSION`（三段数字、无前导零、无 `beta` 后缀，`build_minitool.py` 结尾会校验并打印）。
- `appName`：`造游工坊`；`slogan`：`开一家游戏工作室`；`categories`：`["casual_game"]`。
- 图标：`games/studio-sim/marketing/品牌/游戏图标/icon.jpg`（1:1）；封面：`marketing/图片/小红书/cover-v2.png`（3:4 竖版）。
- 授权：含排行榜的版本在创服勾选「用户头像和昵称」，CLI `authorizations` 填 `["apiCloudStore"]`。
- Cocos 升级提示：`patch-csp.py` 按 `cc.js` 具体文本打补丁，仅升级 Cocos 版本时需重新定位 3 处 `Function()`（匹配失败会直接报错 `pattern not found`，不会静默产出坏包）。

## 玩家排行榜

「公司 → 排行榜」提供总资金、创业天数、成就数和单作最大盈利四个榜位（容器榜号 1、3、4、5；2 号榜停用），每个榜位分周榜、月榜、总榜，默认显示周榜。每月结算、本局结束和切后台时自动提交更高成绩。提交期间产生的新成绩会接着提交，失败的成绩在下次触发时重试。游戏侧计算成绩，小红书适配层（`Xiaohongshu.ts`）调用容器的 `window.xhs.miniTool`。入口要求小红书客户端 9.51 或更新版本，榜单读写需要排行榜授权。

真机预览要检查入口、四个榜位与三个周期、本人排名、提交反馈以及未开启权限时的界面。

## 分享

发售页「分享成绩」和重大时刻横幅上的「分享」用容器的 `postNote` 打开发布页，带入标题、正文和一张 3:4 的分享图（`ShareCard.ts` 用 2D canvas 画，有 `writeTempFile` 时先转成临时文件）。要求客户端 9.43 或更新，不需要额外授权。真机预览要点一次分享，确认发布页带入了图片和文字。

## 排查顺序（踩过的坑）

1. **不要在本地用宽松 CSP 验证**。带 `script-src 'self' 'unsafe-inline'` 的模拟器会放行内联脚本，本地一切正常、真机黑屏。用 `node xiaohongshu/serve-csp.js build/minitool 8811 strict`。
2. 分不清是包的问题还是容器的问题时，先发一个纯静态自检页，把真机能力打在屏幕上测：外置脚本、`eval`、`new Function`、WebGL、fetch/XHR/arrayBuffer、动态插 script。
3. 仍黑屏就发一个带错误覆盖层的包：`window.onerror` + `unhandledrejection` + `console.error` 全打到 DOM 上，再用 `gl.readPixels` 采样 5 个点判断“是真没画出来还是画了没显示”。本地校准过：正常画面返回 `亮5/5`。
4. `status --app-id` 在未送审前返回“小工具不存在”是正常的，不代表预览失败。
5. `mini-app-simulator: blocked` 的 rejection 来自容器自身，预览环境常见，无害。

## 待办

- [ ] 音效恢复：白名单无音频后缀，需换加载通路（如把音频塞进 json/base64 用 WebAudio 播），工作量不小
- [ ] 送审发布
