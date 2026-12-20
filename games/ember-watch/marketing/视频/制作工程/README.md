# 宣传片制作

守夜45 和星火需先从素材机取得片尾图片，放在游戏目录的 `marketing/历史素材/雪原横幅/taptap-banner.jpg`。该图片仅随本机素材保留。

在 Windows 上安装游戏的 npm 依赖、Python、Playwright 及其 Chromium、Pillow、NumPy、SciPy，编码时将 FFmpeg 加入 PATH。脚本基于当前游戏模型重新渲染，不能保证与已发成片逐帧一致。成片和录屏需要单独备份。

| 工程 | 用途 | 入口 |
| --- | --- | --- |
| [守夜45](守夜45/) | 45 秒横版 | `python render.py` 生成预览，`python render.py final` 生成分段，`python render.py final --external` 生成站外片尾 |
| [星火](星火/) | 20 秒横版 | `python render.py` 生成预览，`python render.py final` 输出序列帧 |
| [ten-lights](ten-lights/) | 一线微光竖版 | `python render.py` 看预览，`python render.py final` 生成序列帧，`python music.py` 配乐，`python edit.py` 合成 |

在对应工程目录运行。输出均在游戏目录的 `workspace/视频渲染/<工程>/`。横版用 `python score.py` 生成音轨。守夜45 生成分段时同步复制拼接清单，在输出目录用 FFmpeg 的 concat 输入读取 `montage.txt` 或 `montage-external.txt`，配合 `soundtrack.wav` 导出候选。确认时长、音画同步、画质与片尾后再选入 `marketing/视频/正式成片/`。
