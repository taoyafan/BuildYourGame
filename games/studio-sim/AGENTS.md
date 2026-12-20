# AGENTS.md

「造游工坊」专属工作约定与 Cocos 踩坑记录。通用规范（文档与 TODO、测试与产物验证、本机路径）见根目录 [AGENTS.md](../../AGENTS.md) 与 [hosts/](../../hosts/)。

## 项目概览

「造游工坊」——持续经营类工作室模拟游戏。唯一的正式版本是 [creator/](creator/README.md) 下的 **Cocos Creator 3.8.8** 手机竖屏工程，同一套逻辑分别构建 H5、微信小游戏、抖音小游戏、TapTap 小游戏；小红书小工具由 H5 产物二次适配，见 [xiaohongshu/README.md](xiaohongshu/README.md)。

- 经营规则：[creator/assets/scripts/core/Studio.ts](creator/assets/scripts/core/Studio.ts)（不依赖引擎，可在 Node 中模拟）
- 内容数据：[creator/assets/scripts/core/Content.ts](creator/assets/scripts/core/Content.ts)
- 界面：[creator/assets/scripts/StudioApp.ts](creator/assets/scripts/StudioApp.ts)（原生节点 + 场景绘制）
- 平台差异：[creator/assets/scripts/Platform.ts](creator/assets/scripts/Platform.ts)（微信 `wx` / 抖音 `tt` / H5 的存储、安全区、胶囊，以及排行榜、分享、成就三项平台服务；小红书实现见 `Xiaohongshu.ts`）

设计与玩法只在 [游戏设计.md](docs/游戏设计.md) 维护；参数与公式只在代码里维护。

## 工程配置与构建

下文相对路径与命令均以 `games/studio-sim/` 为工作目录。本机 Cocos Creator 与微信开发者工具路径见 [hosts/](../../hosts/) 下对应 `$env:COMPUTERNAME` 的说明文件。

| 项 | 值 |
| --- | --- |
| 微信 AppID | `wx6ec12949d6ad0ad8` |
| H5 构建输出 | `creator/build/web-mobile` |
| 微信构建输出 | `creator/build/wechatgame` |

所有平台产物均在 `creator/build/`。只维护 Creator 工程，不另建独立 HTML / DOM 预览版；浏览器试玩使用 Creator 构建的 H5，小游戏平台适配仍须独立验收。

### 关键：先清掉 `ELECTRON_RUN_AS_NODE`

在 DSH 等 Electron 宿主环境里，子进程会被注入 `ELECTRON_RUN_AS_NODE=1`。Cocos Creator 本身是 Electron 程序，被注入后会退化成纯 Node 解释器，表现为：

```
CocosCreator.exe: bad option: --project
```

退出码 9，编辑器起不来，构建直接失败。**这是宿主环境变量污染，不是用户系统设置**（用户级/系统级均为空，普通终端不受影响）。

**所有 Creator 命令前必须先清除并显式设置 `COCOS_CREATOR`：**

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$env:COCOS_CREATOR = '<见 hosts/<COMPUTERNAME>.md 中的 Cocos Creator 3.8.8 路径>'
```

换机器或安装位置变化时，先确认可执行文件存在且版本为 3.8.8，再设置上述变量。

### 构建命令

```powershell
npm --prefix creator ci                    # 首次，安装 @resvg/resvg-js
npm --prefix creator run prepare:assets    # 生成图标与音效
npm --prefix creator run build:web         # H5
npm --prefix creator run build:wechat      # 微信小游戏
npm --prefix creator run build:douyin      # 抖音小游戏
npm --prefix creator run build:tap         # TapTap 小游戏
```

- 退出码 **36 表示成功**（`tools/build.cjs` 已按此判定），不是 0。
- 首次构建约 100 秒（要编译引擎），之后约 20–30 秒。
- 构建日志：`creator/temp/build-<platform>.log`。
- 无界面构建**不需要**登录 Cocos Dashboard：带 `--project` + `--build` 会直接走 `Editor.Startup.build()`。启动时打印的 `Load profile failed: local://editor/packages.json` 是无害噪音。

### 预览与产物核对

```powershell
# H5：必须走 HTTP，不能双击 HTML
npx --yes http-server@14.1.1 creator/build/web-mobile -a 127.0.0.1 -p 8802 -c-1

# 微信：导入开发者工具（cli.bat 路径见 hosts/<COMPUTERNAME>.md）
& '<cli.bat 路径>' open --project (Resolve-Path 'creator/build/wechatgame').Path
```

产物核对示例（通用验证规则见根目录 [AGENTS.md](../../AGENTS.md)）：

```powershell
$p = 'creator/build/wechatgame/assets/main/index.js'
"产物时间: " + (Get-Item $p).LastWriteTime   # 必须晚于源码修改时间
$c = [System.Text.Encoding]::UTF8.GetString([System.IO.File]::ReadAllBytes($p))
$c.Contains('预期的新字符串')                  # True 才算真的生效
```

微信开发者工具若打印 `app.json 中未定义自定义编译中指定的启动页面` 红字，说明残留了畸形编译条件（`project.config.json` 里的 `currentL` 字段），删掉该字段或重新构建产物即可，**不影响运行**。

## 微信平台适配要点

- 顶部要避让微信胶囊（`getMenuButtonBoundingClientRect`）与状态栏。
- `Platform.insets()` 是**全局**安全区，被菜单、输入框、教程高亮等多处共用，改它会波及所有界面。
- 需要只调整主界面时，**新增独立方法**（如 `Platform.header()`）而不要改造 `insets()`。
- 主界面顶栏与胶囊同处一行：标题在左、操作按钮在右，按钮组以胶囊左边缘为基准整体左移。
- 底部避让 home 指示条。

## 界面约定

- 按钮：菜单内可点按钮一律深绿，不可用为灰色；切换控件用深绿表示选中、浅色表示未选。
- 推荐：用「推荐」标签表示，不用按钮颜色暗示；并列选项默认不推荐。
- 图标：并列的一组按钮要么都带图标要么都不带，当前一律带图标。
- 教程：操作步骤高亮可点的目标，讲解步骤只能点「知道了」关闭。
- 主界面工作室场景固定画框，不按机型变形：前三档 350×190（出图 1050×570），后三档 350×240（前台 1050×330，员工区 1050×390），任何机型都不压缩，短屏改为纵向滚动；新增内容需在短屏下核对滚动后的首屏。

### 界面文字

新增或修改任何文字前，按顺序问：

1. 删掉后玩家会做错决定或卡住吗？不会就删。
2. 是此刻选择所需的信息吗？是就常驻，且能用数字、图形、图标、颜色表达的不写句子。
3. 不是必要的信息，或不是每次都要看（原因、算法、条件、例外）吗？加问号按钮（圆形「?」图标）：点击后弹出悬浮框显示文字，点任意处关闭。整页的说明用 `help` 块，问号出现在标题栏右侧；某个小节的说明写在 `section.help`，问号在小节标题右侧；按钮的说明写在按钮 `help`，问号在按钮旁。不在页面里展开，也不常驻。
4. 只需知道一次吗？放首次说明（教程 ack）。

数值：说明文字（含「?」悬浮框）不写具体数值（概率、倍率、天数、公式参数），用「越…越…」「明显」这类定性说法；只有专门给玩家的引导和暗示可以写数字。现金、工资、进度等状态与结果数据照常显示。

预算：每页常驻说明（`text` / `note` / `card` 正文）不超过 2 条、各一行；卡片副标题一行，标题已自明就留空；主界面常驻文字只有数字、图形和一行下一步。

坏文字的五种形态：复述按钮标题或相邻数字；同页或与教程重复；替玩家下结论；常驻公式；玩家能从数字或颜色直接看出。新增常驻句子须同时删一条旧的，或改放点开层。

检查：改完后用临时脚本加载 `core/Content.ts`，对每个菜单路由统计常驻说明条数与字数（`help` 不计），超预算的页先精简再加内容；脚本用完删除。

## 验证约定（Cocos 专属）

通用测试与产物验证规则见根目录 [AGENTS.md](../../AGENTS.md)，本工程补充：

- **⛔ 禁止运行 TypeScript 类型检查**（`tsc --noEmit`、Creator 自带 `tsc.js` 等一律不用）：耗时长且被引擎自带 `cc.d.ts` 的无关报错淹没。语法与编译问题只通过**构建**暴露（`npm --prefix creator run build:web`，退出码 36 = 成功）；逻辑用临时 Node 脚本加载 `core/Studio.ts` 跑断言，用完删除。
- 重点确认：输入与键盘、菜单滚动、胶囊与手势区、后台暂停、存档恢复。
- 无头浏览器截图在 Cocos WebGL 场景下会得到黑图，不可用于视觉验证。

## 提交约定

通用版本号与自动提交规则见根目录 [AGENTS.md](../../AGENTS.md)，本游戏补充：

- 版本号除 `games/studio-sim/VERSION` 外，还要同步 [creator/assets/scripts/core/Studio.ts](creator/assets/scripts/core/Studio.ts) 中的 `VERSION` 常量，确保运行预览、构建产物与源码版本一致。
- 实现「待实现」前，若 TODO 有新增条目，先单独提交 TODO（保留待实现的提交记录），再实现并删除已完成条目。

## 其他注意事项

- `creator/settings/v2/packages/information.json`：Creator 首次以工程模式启动时，会把 `customSplash` / `removeSplash` 的 `enable` 改为 `true` 并写入会话 `sid`。这是编辑器行为，**不是代码改动**。还原一次后，后续构建通常不再变；若反复被改，可考虑 `git update-index --skip-worktree`。
- `engine.json` 常因换行符（LF/CRLF）显示为已修改，但内容可能逐字节相同，用 `git diff` 确认后再决定是否处理。

