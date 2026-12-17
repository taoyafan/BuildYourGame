# 五重天的美术资源

- `shanmen-kit.glb`：由 `model-kit.py` 程序生成的真实玉阶、瓦檐山门、山石和松树。按材质合并并减面，保持平滑法线和可见边缘。
- `wanderer.glb`：由 `wanderer.py` 生成的骨骼旅人，衣服与肢体共享骨骼权重。运行时按脚的目标解出腿部姿势；飘带放在随胸部转动的独立挂点上。
- `sea-of-clouds.jpg` 和 `dawn-clouds.jpg`：专门为本作生成的远景，不替代可碰撞的地面与石阶。蓄力/落脚与各重天的实时渲染不读取概念图。
- 方向稿单独交付：凡间起登、青岚穿云、赤霞云海、逐云旅人。它们用于定构图、轮廓和色调，不能当作运行截图。

在项目目录重出模型：

```sh
blender -b -t 2 --python art/model-kit.py -- art/shanmen-kit.glb
blender -b -t 2 --python art/wanderer.py -- art/wanderer.glb
```

地面与玉石的照片式材质分别是 `cliff-albedo.jpg` 和 `jade-albedo.jpg`；它们只影响表面，阶梯轮廓、青石广场和草木的位置仍由模型决定。

普通构建只用 Node.js，无需在用户设备安装 Blender。
