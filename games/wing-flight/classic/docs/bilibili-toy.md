# B 站 Toy 发布说明（双手版）

B 站 Toy 平台通用规格、CLI 安装与 API 能力边界见[B 站 Toy 手册](../../../../platforms/bilibili-toy.md)。本页仅记录双手版的互动接入、项目标识与构建预览命令。

## 试玩与增长设计

B 站复用飞行高光，观察玩家自发投稿与评论区晒里程，单列视频互动、后续播放、试玩和新增关注，详见[立项实验卡](experiment.md)。

- 首页直接起飞。建议在绑定视频的置顶评论里问「如果你会飞了，还会继续上班吗？」。结算引导玩家点赞、在原生评论区晒里程。
- 教学失败可看示范并免费重练。完成教学的当局免费，接下来有两局正式挑战。第三局开始前检查关注状态，未关注者可在顶部关注 UP 主后点「已关注，继续飞」重新检测。检测不可用时仅放行本局，后续继续检查。
- 教学结束后，每局首次坠机播放本地回放。玩家可分享战绩续飞一次、看战绩或重新挑战。分享优先使用图片，不支持图片时尝试 Toy 链接。接口正常返回即解锁本局续飞，等待新触摸才起飞；明确报错或取消时保留重试入口。
- 普通结算可分享本局战绩，破纪录时还可直接邀请好友打开 Toy。只生成本地回放与战绩图。关注检测、云存档和排行榜需在真实容器内验证。

## 项目标识与构建预览

- **Toy ID**：`70272241648640`
- **发布路径（`slug`）**：`fly-to-work`（单手版使用独立 Toy 项目）

```powershell
cd games/wing-flight
npm run build:classic:bilibili
cd classic
toy update 70272241648640 dist/wing-flight-bilibili.zip --json
```

构建脚本通过 `../shared/tools/build.mjs --edition=classic --platform=bilibili` 将 `../shared/src/platform.js` 替换为 `../shared/platforms/bilibili/adapter.js`，产物为 `dist/bilibili/` 与 `dist/wing-flight-bilibili.zip`。核对预览无误并获得送审确认后，在 `toy update` 后追加 `--yes` 提交审核。
