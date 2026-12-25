# 我要飞着下班 · 宣传资料索引

> 图片、录屏与成片 MP4 仅保存在本机 `workspace/`，不提交入 Git；本目录只提交索引与可复现的制作工程源码。

## 品牌与商店素材（小红书）

| 用途 | 平台 | 规格 | 状态 | 本机路径（`SHAYAFANTAO01`） |
| --- | --- | --- | --- | --- |
| 小工具图标 | 小红书 | PNG，`1024×1024`（1:1），`1.40 MiB` | 已送审（`0.2.20`） | `workspace/icon-1024x1024.png` |
| 小工具封面 | 小红书 | PNG，`1020×1360`（3:4），`3.02 MiB` | 已送审（`0.2.20`） | `workspace/cover-1020x1360.png` |

## 宣传视频制作工程

| 方案 | 平台 | 规格 | 制作工程入口 | 本机成片与关键帧 |
| --- | --- | --- | --- | --- |
| 方案 A：老板追窗跳出 + 手足无措擦边 + 连穿金环 + 左侧横风拼命右拉惜败 | 小红书短视频笔记 | `1080×1920` 60fps H.264 High Profile（14Mbps），无音轨（发布时于小红书配 BGM） | [promo-a/render.mjs](./视频/制作工程/promo-a/render.mjs) | `workspace/视频渲染/promo-a/我要飞着下班-方案A-1080p60.mp4`、`workspace/视频渲染/promo-a/key_act1_jump.png` |

### 重新渲染方式

```powershell
cd games/wing-flight
node ./marketing/视频/制作工程/promo-a/render.mjs
```
