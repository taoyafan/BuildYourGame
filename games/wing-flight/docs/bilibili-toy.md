# B站 Toy 平台发布说明

## 试玩和增长

B 站和小红书的首要目标都是增加关注。B 站用绑定视频和动态吸引玩家，跟踪点赞、分享、评论、后续播放和试玩人数。按相同周期比较新增关注总量，结合每万次播放带来的关注评估效率，详见[两端增长目标](./experiment.md)。

- 首页直接起飞。建议在绑定视频的置顶评论里问「如果你会飞了，还会继续上班吗？」。结算引导玩家点赞、在原生评论区晒里程。
- 教学失败可看示范并免费重练。完成教学的当局免费，接下来有两局正式挑战。第三局开始前检查关注状态，未关注者可在顶部关注 UP 主后点「已关注，继续飞」重新检测。检测不可用时仅放行本局，后续继续检查。
- 教学结束后，每局首次坠机播放本地回放。玩家可分享战绩续飞一次、看战绩或重新挑战。分享优先使用图片，不支持图片时尝试 Toy 链接。接口正常返回即解锁本局续飞，等待新触摸才起飞。接口明确报错或取消时保留重试入口。分享面板调起不证明好友已收到。
- 普通结算可分享本局战绩，破纪录时还可直接邀请好友打开 Toy。只生成本地回放与战绩图。关注检测、云存档和排行榜需要在真实容器内验证。

## 平台规格

- Toy 是 B站站内托管的网页互动内容，发布后地址为 `https://www.bilibili.com/toy/<slug>/index.html`。
- ZIP 根目录必须包含 `index.html`；总包上限 50MB，入口 `index.html` 解压后 ≤1MB。
- 页面运行在 `/toy/<slug>/` 子路径下，所有资源使用相对路径；禁止站外跳转、iframe 外链、第三方登录和 UGC。
- 分类选 `GAME` 后未成年人自动无法游玩；可见性支持「所有人可见 / 链接访问 / 密码访问」并可互转，公开发布会自动发一条公开动态并收录 Toy 广场。
- `slug` 发布后不可修改；能力权限（排行榜、云存档、关注检测等）在发布平台头像 →【创作者设置】申请，每个工作日 14 点集中处理。

## 本机 CLI

安装（PowerShell）：

```powershell
irm https://boss.hdslb.com/toy-cli/toy/install.ps1 | iex
```

安装路径见 `hosts/YAFAN.md`。登录与状态：

```powershell
toy login
toy whoami --json
```

`toy login` 走服务端 OAuth，需在 10 分钟内打开输出的授权地址并点「同意授权」。

## 构建与预览

```powershell
cd games/wing-flight
npm run build:bilibili
```

- 构建脚本通过 `tools/build.mjs --platform=bilibili` 把 `src/platform.js` 替换为 `platforms/bilibili/adapter.js`。
- 产物为 `dist/bilibili/`（静态目录）与 `dist/wing-flight-bilibili.zip`（仅 `index.html`、`ui.css`、`app.js`），`index.html` 注入官方 `toy-sdk.js`。
- 生成预览链接（不带 `--yes`，只产出 `preview_url`，不提交审核）：

```powershell
toy create dist/wing-flight-bilibili.zip --title "我要飞着下班" --slug "fly-to-work" --category GAME --visibility link-only --json
```

预览链接需在已登录 B站的浏览器或 App 打开；未登录会看到登录提示页。确认无误后同参数加 `--yes` 提交审核，审核通常 10 分钟内完成。后续更新用 `toy mylist --json` 查 id 再执行 `toy update <id> <path> --json`（先预览，确认后加 `--yes`）。

绑定视频与查看数据：

```powershell
toy video bind --bvid BV... --json
toy stats <id> --json
```

## 平台能力边界

| 能力 | 接口 / 形态 |
| --- | --- |
| 云存档 | `getCloudStorage` / `setCloudStorage`，key 仅允许字母、数字、下划线、短横线，适配层把 `.` 映射成 `_` |
| 排行榜 | `submitScore` / `getRankList` / `getMyRank`，最多 5 个榜；`getMyRank` 需按 `ranked` 规整 |
| 关注检测 | `getAuthorRelation()` 的 `data.isFollowing`；无一键拉起关注的 API，只能引导玩家点击容器顶栏快捷关注入口 |
| 分享 | `share({ path })` 分享 Toy 链接、`sharePicture({ base64Data })` 分享图片、`saveImageToAlbum` 存相册、`getQrCode` 生成二维码 |
| 用户与作者资料 | `getUserProfile`（首次需用户确认弹窗）、`getAuthorProfile`、`getAuthorVideos` |
| 三连查询 | `getVideoUserActions` 只读查询作者对视频的 `liked / coinCount / favorited` |
| 容器状态 | `getContainerState` / `onContainerChange` / `setContainerMode`，安全区由 `safeArea` 提供 |

平台限制：

- 不支持在 Toy 内生成视频或发动态/笔记，也不支持预填、直达评论区；页面下方由容器提供原生点赞、评论、收藏互动条。
- 官方 FAQ 三、17 不推荐在主线链路强制关注；关注引导放在复活、强化或奖励环节，并保留无需交互即可见的内容。
