# 脆皮榴莲 · 游戏内素材

榴莲本体与糖衣由 [body.js](../src/body.js) 实时渲染。以下平面素材由内置 imagegen 生成，转为 WebP 后随工程构建；果体图集用于果梗、空壳、果肉与兼容画面。果体与彩蛋使用透明四格图集，按左上、右上、左下、右下排列。以下为生成提示词。

## [果体、果壳与果肉](../src/art/fruit.webp)

Square transparent PNG production sprite sheet for a luxurious juicy mobile ASMR dessert game. EXACTLY four independent isolated 3D renders arranged on an invisible strict square 2x2 grid. Each object centered inside its own quadrant with 6 percent transparent padding on every side, same visual size. No frames, no labels, no floor, no shadows on ground, no text or props. Ultra polished playful premium 3D food art, bright studio softbox from upper left, delicious subsurface scattering, saturated rich colors. TOP LEFT: a single plump round whole durian standing up, short curved brown stem and two fresh little green leaves, covered in about 65 chunky distinct pyramidal durian spikes, entirely enrobed in a thick shiny transparent amber golden orange hard candy shell like tanghulu with brilliant white specular highlights on every spike, tiny air bubbles and thick glossy refractions over green rind. This is a magical jewel of a durian. TOP RIGHT: IDENTICAL same size same pose same stem with green leaves same silhouette same spikes round whole durian without the glaze, fresh chartreuse lime green with olive green spike shadows. BOTTOM LEFT: an empty opened half of that durian, deep oval green spiky shell with broad creamy white fluffy pith interior empty facing directly towards camera like an empty bowl, viewed from above, no flesh. BOTTOM RIGHT: one big appetizing golden yellow durian flesh pod, curved like a fat crescent kidney dumpling, slightly wrinkly velvety soft pillowy custard texture and soft buttery glossy highlights, no husk. Fill all four cells equally, clear space around cutouts.

## [彩蛋](../src/art/surprises.webp)

Square transparent PNG sprite sheet of exactly FOUR adorable independent 3D toy collectibles for a durian dessert mobile game. Strict 2 by 2 grid with invisible square cells, each separate object centered inside its own quadrant with 8% transparent padding. Bright top-left studio highlights, luxurious juicy tactile 3D render like squishy soft collectible designer toys, cheerful warm tropical palette, dimensional polished materials. TOP LEFT: a single very cute short chubby cream kitten seated wearing a lime-green spiky durian hood with tiny stem and leaf, happy blushing face, tiny paws, huge glossy chocolate eyes. TOP RIGHT: single shiny gold ingot shaped like a chunky rectangular rounded gold bar with a cute embossed star and sparkly metallic gold highlights. BOTTOM LEFT: a tiny round whole spiky chartreuse durian with cute little smiling kawaii face, short brown stem and green leaf. BOTTOM RIGHT: an adorable curved ripe yellow banana, half peeled, with a mischievous little smile and pink cheeks. Each toy should take up most of its own cell and be COMPLETELY visible. No extra decorations, no ground shadows, no labels, no text, no borders, no background, no cast shadows or floating elements.

## [餐桌背景](../src/art/table.webp)

Tall portrait 9:16 background art ONLY for premium playful tropical dessert game. A sunny breezy pastel poolside fruit shop, soft 3D diorama still life, dreamy bokeh and dappled light, lush bright fresh mint turquoise sky grading into pale luminous vanilla near the horizon. A few softly defocused glossy tropical green palm fronds entering from far top left and top right corners only, tiny sunlit bokeh highlights. At 54 percent down from the top of the image a horizontal edge of a picnic tabletop covered with a pale buttery yellow and cream gingham fabric, broad subtle check pattern receding in perspective, fabric covers entire lower half until bottom. ONE completely EMPTY beautiful low glossy ivory ceramic round dessert platter centered horizontally with center at 64 percent height from the top of image, seen in perspective as a wide flat ellipse 88 percent of canvas width, 15 percent of canvas height, delicate teal painted double thin stripe around its raised rim. Subtle grounding shadow on cloth. Delicate leaf shadows fall across corners of table. This will be the background behind an enormous fruit added later in code so the middle must be open negative space. Luxurious stylized CGI, soft global illumination, sun from upper left. Very minimal uncluttered, luminous fresh high key. NO FOOD, NO FRUIT, nothing on plate. NO UI, no text, no borders, no people, no utensils, no other objects.

## 采购地图与回放

- `markets.webp` 为生成的六宫格热带采购场景插画，按行排列。极光夜市使用街头摊位的夜景配色。
- `press.webp` 为生成的写实右手透明素材。食指按压点锚定在指腹，双指挤压采用左右手分别跟随。
- `medals.webp` 为生成的透明奖章图集，包含成就徽章、奖杯和图鉴入口插画。

## 视频笔记封面

视频编码时从本局回放取清晰帧。普通果优先双指入画、糖衣局部碎开的时刻，传说与隐藏款优先对应果肉或彩蛋揭晓前的夹挤画面。封面按 3:4 放大果身，在指尖之间或按压处叠加暖金色透光、光束与星屑，再绘制手指。标题放在中央正方形内，回放和视频正文保持原画面。评论沿用结算海报。

两套礼包糖衣使用果壳材质的独立颜色和闪光参数。夜市隐藏物品使用系统彩色表情字形。果肉从奶黄、青绿、淡紫到玫瑰粉，品质框为灰、绿、蓝、金。

## 软芯压实音效

[软芯采样](../src/art/knead.mulaw) 采用 Valerie-Vivegnis 的 [Bouncing putty](https://freesound.org/people/Valerie-Vivegnis/sounds/759538/) 和 Radio-Brain 的 [Squishing Sound](https://freesound.org/people/Radio-Brain/sounds/403915/)（均为 CC0）。分别取自胶泥和披萨面团的揉捏实录，经过滤波、瞬态切片、淡入淡出与对数压缩，供实时捏压和视频音轨共用。
