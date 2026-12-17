# 山门场景美术

- `shanmen-kit.glb` 是游戏实际读取的 Blender 模型，包括玉阶、山门、两种山石和松树。按材质合并，保留可见的翘檐、瓦楞、灯笼、台阶倒角和山岩轮廓。
- `model-kit.py` 是这些模型的可重复生成源。在游戏目录运行：
  ```sh
  blender -b -t 2 --python art/model-kit.py -- art/shanmen-kit.glb
  ```
- `sea-of-clouds.jpg` 是为本作生成的远景画布，1440 × 720；它铺在天际，不负责台阶、山门、悬崖的轮廓或碰撞。飘动的近雾在 3D 场景中分层放置。
- 玉石、木料、青瓦的细纹和表面高光在游戏中生成。包里不带 Blender、渲染器或离线高模，已优化的 GLB 和远景直接打进离线版。项目构建只需要 Node.js；只有重新出模型时才需要 Blender。
