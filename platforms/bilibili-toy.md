# B 站 Toy 平台技术与发布手册

本手册记录 B 站 Toy 平台的通用规格、本机 CLI 命令与 API 能力边界。具体作品的 Toy ID、发布路径（`slug`）和玩法接入在各自游戏目录维护。

## 平台规格

- Toy 是 B 站站内托管的网页互动内容，发布后地址为 `https://www.bilibili.com/toy/<slug>/index.html`。
- ZIP 根目录必须包含 `index.html`；总包上限 50MB，入口 `index.html` 解压后不超过 1MB。
- 页面运行在 `/toy/<slug>/` 子路径下，所有资源使用相对路径；禁止站外跳转、iframe 外链、第三方登录和 UGC。
- 分类选 `GAME` 后未成年人自动无法游玩；可见性支持「所有人可见 / 链接访问 / 密码访问」并可互转，公开发布会自动发一条公开动态并收录 Toy 广场。
- `slug` 发布后不可修改；能力权限（排行榜、云存档、关注检测等）在发布平台头像 →【创作者设置】申请，每个工作日 14 点集中处理。

## 本机 CLI

安装（PowerShell）：

```powershell
irm https://boss.hdslb.com/toy-cli/toy/install.ps1 | iex
```

本机安装路径见 [hosts/](../hosts/) 对应主机说明。常用命令：

```powershell
toy login                                    # 服务端 OAuth，10 分钟内打开授权页同意
toy whoami --json                            # 核对当前账号
toy mylist --json                            # 查看名下 Toy 列表与 ID
toy update <id> <zip路径> --json              # 仅生成 preview_url，不提交审核
toy update <id> <zip路径> --yes --json        # 确认无误后提交审核
toy video bind --bvid BV... --json           # 绑定视频
toy stats <id> --json                        # 查看数据
```

生成预览链接后，在已登录 B 站的浏览器或 App 中验证预览；获得送审确认后再加 `--yes` 提交审核。

## 平台能力边界

构建产物中的 `index.html` 需注入官方 `toy-sdk.js`。平台提供的主要接口如下：

| 能力 | 接口 / 形态 |
| --- | --- |
| 云存档 | `getCloudStorage` / `setCloudStorage`，key 仅允许字母、数字、下划线、短横线（适配层需将 `.` 映射为 `_`） |
| 排行榜 | `submitScore` / `getRankList` / `getMyRank`，最多 5 个榜；`getMyRank` 需按 `ranked` 规整 |
| 关注检测 | `getAuthorRelation()` 的 `data.isFollowing`；无一键拉起关注的 API，需引导玩家点击容器顶栏快捷关注入口 |
| 分享 | `share({ path })` 分享 Toy 链接、`sharePicture({ base64Data })` 分享图片、`saveImageToAlbum` 存相册、`getQrCode` 生成二维码 |
| 用户与作者资料 | `getUserProfile`（首次需用户确认弹窗）、`getAuthorProfile`、`getAuthorVideos` |
| 三连查询 | `getVideoUserActions` 只读查询用户对视频的 `liked / coinCount / favorited` |
| 容器状态 | `getContainerState` / `onContainerChange` / `setContainerMode`，安全区由 `safeArea` 提供 |

## 平台限制

- 不支持在 Toy 内生成视频或发动态/笔记，也不支持预填或直达评论区；页面下方由容器提供原生点赞、评论、收藏互动条。
- 官方 FAQ 三、17 不推荐在主线链路强制关注；关注引导应放在复活、强化或奖励环节，并保留无需交互即可见的内容。
- 分享面板调起并返回正常只表示接口调用完成，不能证明好友已实际收到。
