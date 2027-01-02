// 小红书平台发布、评论区互动与状态保存恢复封装
var Publish = (function () {
  var STORAGE_KEY = (IS_RELEASE ? 'crispy-durian:release:' : 'crispy-durian:dev:') + 'snapshot';

  function getMiniTool() {
    return window.xhs && window.xhs.miniTool ? window.xhs.miniTool : null;
  }

  var lastPick = {};

  function pickOne(key, list) {
    var index = Math.floor(Math.random() * list.length);
    if (list.length > 1 && index === lastPick[key]) index = (index + 1) % list.length;
    lastPick[key] = index;
    return list[index];
  }

  function fillCopy(template, out, flavorName) {
    var values = {
      title: out.title,
      flavor: flavorName || '',
      cost: out.cost || 0,
      profit: DurianEngine.profit(out)
    };
    var fill = function (text) {
      return text.replace(/\{(title|flavor|cost|profit)\}/g, function (_, name) { return values[name]; });
    };
    return { title: fill(template.title), content: fill(template.content) };
  }

  var noteCopyPools = {
    egg: [
      { title: '榴莲里开出了{title}？', content: '本来只想安安静静捏颗{flavor}，结果壳一挤开蹦出来个「{title}」。这盲盒的隐藏款路子是真的野，你们开出过离谱的东西吗？ #脆皮榴莲 #脆皮捏捏 #开榴莲盲盒' },
      { title: '不对劲，这颗榴莲有卧底', content: '捏壳捏得正起劲，挤开一看里面躺着的居然是「{title}」。榴莲里藏东西这招是谁想出来的，离谱归离谱，还挺想知道还能藏什么。 #脆皮榴莲 #开榴莲盲盒 #解压' },
      { title: '开出的这不是榴莲吧', content: '{flavor}捏碎以后挤出来一个「{title}」，愣了两秒才反应过来是特殊彩蛋。拍下来留个纪念，今天的运气多少有点偏门。 #脆皮捏捏 #脆皮榴莲 #解压日常' },
      { title: '这彩蛋藏得够深的', content: '在榴莲里捏出「{title}」是什么体验？大概就是盯着屏幕看了好几秒，怀疑自己眼花了。脆壳加盲盒的组合，总能整出点新花样。 #脆皮榴莲 #脆皮捏捏 #盲盒' }
    ],
    empty: [
      { title: '开出一颗纯纯的空壳', content: '费了半天劲捏碎{flavor}，里面连一房果肉都没给我留，风一吹啥也没剩下。这哪是报恩榴莲，这是来给我上课的。 #脆皮榴莲 #开榴莲盲盒 #翻车现场' },
      { title: '谁懂啊，壳里连榴莲味都没有', content: '满怀期待捏碎这颗{flavor}，结果开出来空空如也。虽然没肉，但这酥脆的手感是真的解压，下一颗非得把面子挣回来不可。 #脆皮捏捏 #脆皮榴莲 #解压' },
      { title: '榴莲盲盒翻车实录', content: '记录一颗完美的空壳：脆皮捏着嘎嘣响，挤到最后才发现是在给空气开盲盒。晒出来给大家提个醒，遇到这种壳赶紧跑。 #脆皮榴莲 #开榴莲盲盒 #翻车' }
    ],
    lose: [
      { title: '这波开榴莲，亏麻了', content: '捏壳的时候有多爽，揭晓的时候就有多心疼。{profit}，{flavor}再香也安慰不了我，有没有比我更惨的。 #脆皮榴莲 #开榴莲盲盒 #翻车' },
      { title: '报恩没轮到，轮到报仇了', content: '挑的时候觉得这颗稳了，挤开才开出「{title}」，算下来{profit}。认栽认栽，发出来给这颗榴莲留个翻车纪念。 #脆皮捏捏 #脆皮榴莲 #开榴莲盲盒' },
      { title: '开榴莲盲盒，又交学费了', content: '外壳是漂亮的{flavor}，里面却不太争气，{profit}。不过捏碎脆壳那几下手感是真不错，捏完气也消了一半。 #脆皮榴莲 #解压 #开榴莲' },
      { title: '「{title}」，这合理吗', content: '本来指望它帮我回本，结果只开出了「{title}」，{profit}。今晚的榴莲自由又远了一步，你们平时都在哪个摊位买？ #脆皮捏捏 #脆皮榴莲 #开榴莲盲盒' },
      { title: '小赌一颗榴莲，结果…', content: '花 {cost} 币买的一颗{flavor}，开完一算{profit}。脆壳捏起来很治愈，算完账更清醒了。 #脆皮榴莲 #开榴莲盲盒 #解压日常' }
    ],
    win: [
      { title: '这颗榴莲也太给面子了', content: '捏碎{flavor}以后越挤越惊喜，直接开出「{title}」，{profit}！果然挑对壳子很重要，今晚必须加鸡腿。 #脆皮榴莲 #开榴莲盲盒 #报恩榴莲' },
      { title: '开出了「{title}」！', content: '本来没抱太大希望，随手挑的一颗{flavor}居然这么懂事。开出来「{title}」，{profit}，这波属于是稳稳报恩了。 #脆皮捏捏 #脆皮榴莲 #报恩榴莲' },
      { title: '脆壳底下全是惊喜', content: '这层{flavor}捏起来嘎嘣脆，捏开里面更是肥嘟嘟的肉。{title}到手，{profit}，看着这一盘心情都好了。 #脆皮榴莲 #开榴莲盲盒 #治愈系' },
      { title: '今天也是开榴莲赢家', content: '刚挤开{flavor}就看到成色不对——是好到离谱的那种！「{title}」估值直接拉满，{profit}，把这份快乐分享给你们。 #脆皮榴莲 #报恩榴莲 #解压' }
    ],
    normal: [
      { title: '捏碎这层糖壳太解压了', content: '今天的快乐是这颗{flavor}给的。听着脆壳一点点裂开的声音特别解压，最后开出了「{title}」，{profit}。 #脆皮捏捏 #脆皮榴莲 #解压' },
      { title: '沉浸式开一颗脆皮榴莲', content: '不吵不闹，专心捏壳挤榴莲。{flavor}裂开的纹路特别好看，里面装的是{title}，算下来{profit}。你们觉得值不值？ #脆皮榴莲 #沉浸式解压 #开榴莲盲盒' },
      { title: '又来开脆皮榴莲盲盒了', content: '每天一颗脆皮榴莲，今天是{flavor}口味。捏开开出「{title}」，{profit}。不算暴富但也很满足，明天继续。 #脆皮捏捏 #脆皮榴莲 #开榴莲' },
      { title: '「{title}」长这样', content: '给你们看看刚捏开的「{title}」！外面裹的是{flavor}，捏碎挤开一气呵成，最后{profit}。手感党表示捏壳比吃肉还上头。 #脆皮榴莲 #脆皮捏捏 #解压' },
      { title: '这颗榴莲捏着有点上头', content: '本来只想捏一颗试试手感，结果盯着{flavor}裂开的纹路看入迷了。揭晓是{title}，{profit}，下次想挑战更贵的摊位。 #脆皮榴莲 #开榴莲盲盒 #解压' }
    ]
  };

  var shareCommentPools = {
    egg: [
      '好家伙，我榴莲里开出来个「{title}」，这彩蛋藏得够深',
      '别人开果肉我开盲中盲，居然捏出了「{title}」',
      '谁能想到一颗榴莲里能藏个「{title}」，给我看愣了',
      '今天手气有点偏门，开出了特殊款「{title}」',
      '这局不谈别的，开出「{title}」就已经够稀奇了'
    ],
    empty: [
      '开出个纯纯的空壳，连一房肉都没给我留',
      '壳捏着是真脆，挤开发现是在给空气开盲盒',
      '这颗空壳我给拍下来了，一房肉都没有也是种本事',
      '空壳打卡：榴莲肉没见到，糖壳碎了一手',
      '捏开一看连一房果肉都没有，这壳是来整活的吧'
    ],
    lose: [
      '翻车了，开出「{title}」，这波亏得有点狠',
      '这壳捏着挺脆，开出来就有点扎心了',
      '又是给水果摊交学费的一天，认栽认栽',
      '本来指望回本，结果开出「{title}」，亏麻了',
      '这颗榴莲是来报仇的吧，捏壳有多爽开壳就有多痛'
    ],
    win: [
      '报恩榴莲终于轮到我了！开出「{title}」',
      '这房肉开得我嘴角压不住了，今晚可以加鸡腿',
      '随手挑的一颗开出「{title}」，今晚手气在线',
      '壳一挤开就知道稳了，「{title}」到手',
      '今天挑果的眼光有点毒，这盘看着就舒服'
    ],
    normal: [
      '开出「{title}」，中规中矩的一局',
      '捏壳很爽，开出来是「{title}」，过程比结果上头',
      '这局开出「{title}」，脆壳手感是真的解压',
      '今日份榴莲盲盒打卡：「{title}」',
      '又捏碎一颗{flavor}，里面是{title}'
    ]
  };

  var fixedCommentPools = {
    social: [
      '开出过独苗的集合，壳子老大肉就一小口是什么体验',
      '五房满仓到底是什么手感？只开出过四房的先来蹲个答案',
      '捏碎冰糖脆壳那一下的声音真的好听，戴耳机玩更上头',
      '你们一般挑贵的摊位买还是去水果摊捡漏？哪个更容易出报恩榴莲',
      '开出卧底香蕉那一下我愣了半天，这榴莲居然还能有彩蛋',
      '极光夜市的极光双层脆是连碎两次吗？光看图就好想试',
      '有没有人和我一样，捏完舍不得马上揭晓，先戳半天果肉再开',
      '草莓冰糖脆的颜值真的高，粉粉的外壳捏裂了更好看',
      '最怕捏开一颗空壳，评论区有没有开到过空壳的来报个到',
      '看大家开五房看馋了，今晚也要去摊子上蹲一颗报恩榴莲'
    ],
    berry: [
      '碎钻蓝莓釉这个紫色太好看了，光下面还会闪，想马上捏一颗试试',
      '碎钻蓝莓釉这名字配这颜色就很有画面感，希望能快点捏上一颗',
      '本来只是去图鉴看一眼新糖衣，结果被这个蓝紫渐变美到了',
      '蓝莓脆壳配黄澄澄的榴莲肉，颜色反差看着好有食欲',
      '给图鉴里的碎钻蓝莓釉看心动了，已经想象它裂开的声音了',
      '紫色控狂喜，这层的闪粉质感调得挺细，转个角度看光泽都不一样',
      '新的蓝莓糖衣什么时候能安排上？这蓝紫配色看着就舒服',
      '紫色控真的顶不住碎钻蓝莓釉，光看预览就觉得很解压',
      '喜欢这个蓝莓糖衣的颜色，冷冷的蓝紫色，配奶黄果肉特别出片',
      '冷调蓝紫配奶黄果肉一定特别出片，想蹲一颗试试手气'
    ],
    scan: [
      '拿了手电筒先照一圈再下单，总算不用闭着眼睛盲买了',
      '照果这个玩法有点意思，放大镜滑过去的时候还会盯着纹路看半天',
      '以前买榴莲全靠蒙，现在先拿鉴宝手电筒照一照，感觉专业多了',
      '手电筒的光扫过果壳的时候还挺有氛围感，像真的在夜市挑榴莲',
      '照了半天终于挑到一颗看着顺眼的，希望这回能开出五房',
      '本来不信照一照能看出啥，结果用上放大镜以后还真有点门道',
      '买前先用小手电探探虚实，翻车翻怕了，该做的功课得做',
      '滑着放大镜看果壳这点挺解压的，慢慢找线索不着急下单',
      '今天也是靠手电筒挑果的一天，眼神不好就靠工具补',
      '用鉴宝手电筒扫了一圈货架，专挑看着有货的那颗下手'
    ]
  };

  function outcomeGroup(out) {
    if (out.egg) return 'egg';
    if (!out.pods) return 'empty';
    if (out.cost > 0 && out.value < out.cost) return 'lose';
    if (out.cost > 0 ? out.value >= out.cost * 1.5 : out.pods >= 4 || out.top >= 2) return 'win';
    return 'normal';
  }

  function pickCopy(status) {
    const out=status.outcome;
    if(out.exclusive)return {
      title:'小榴莲里藏着'+out.title+'！',
      content:(out.firstCharm?'第一次捏开小榴莲，就遇到了':'抽中概率只有'+out.chance+'%，居然遇到了')+out.title+'！你们开到哪款了？ #脆皮捏捏 #榴莲盲盒'
    };
    var group = outcomeGroup(status.outcome);
    var pool = noteCopyPools[group] || noteCopyPools.normal;
    return fillCopy(pickOne('note-' + group, pool), status.outcome, status.flavor.name);
  }

  function pickComment(type, engine, willDouble) {
    var out = engine.outcome;
    if (type === 'double') {
      var key = outcomeGroup(out);
      if (key !== 'egg' && key !== 'empty') {
        var value = (willDouble ? out.value * 2 : out.value) || 0;
        var cost = out.cost || 0;
        if (cost > 0 && value < cost) key = 'lose';
        else if (cost > 0 ? value >= cost * 1.5 : out.pods >= 4 || out.top >= 2) key = 'win';
        else key = 'normal';
      }
      var pool = shareCommentPools[key] || shareCommentPools.normal;
      return fillCopy({ title: '', content: pickOne('share-' + key, pool) }, out, engine.flavor.name).content;
    }
    var fixed = fixedCommentPools[type];
    return fixed ? pickOne('comment-' + type, fixed) : '';
  }

  function saveSnapshot(snapshot) {
    var raw = JSON.stringify(snapshot);
    try { window.localStorage.setItem(STORAGE_KEY, raw); } catch (e) {}
    var mt = getMiniTool();
    if (mt && typeof mt.setStorage === 'function') {
      return Promise.resolve(mt.setStorage({ key: STORAGE_KEY, data: raw })).catch(function () {});
    }
    return Promise.resolve();
  }

  function loadSnapshot() {
    var mt = getMiniTool();
    if (mt && typeof mt.getStorage === 'function') {
      return Promise.resolve(mt.getStorage({ key: STORAGE_KEY }))
        .then(function (res) {
          if (res && res.data) return JSON.parse(res.data);
          return readLocalSnapshot();
        })
        .catch(function () { return readLocalSnapshot(); });
    }
    return Promise.resolve(readLocalSnapshot());
  }

  function readLocalSnapshot() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function clearSnapshot() {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    var mt = getMiniTool();
    if (mt && typeof mt.removeStorage === 'function') {
      Promise.resolve(mt.removeStorage({ key: STORAGE_KEY })).catch(function () {});
    }
  }

  function toTempUrl(dataUrl) {
    var mt = getMiniTool();
    if (!mt || typeof mt.writeTempFile !== 'function') return Promise.resolve(dataUrl);
    return Promise.resolve(mt.writeTempFile({ data: dataUrl }))
      .then(function (res) { return (res && res.filePath) ? res.filePath : dataUrl; })
      .catch(function () { return dataUrl; });
  }

  function triggerBrowserDownload(dataUrl, filename) {
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function postVideoNote(engine, video, url, onOpen) {
    const mt = getMiniTool();
    if (!mt) {
      triggerBrowserDownload(url, '脆皮榴莲-' + engine.outcome.serial + '.mp4');
      return;
    }
    if (typeof mt.postNote !== 'function') throw Error('请升级小红书后重试');
    await saveSnapshot(engine.getSnapshot());
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(video);
    });
    const videoPath = await toTempUrl(data);
    const cover=await toTempUrl(DurianVideo.cover(engine));
    const copy = pickCopy(engine.getStatus());
    onOpen?.();
    const result = await mt.postNote({
      title: copy.title.slice(0, 20),
      content: copy.content,
      pageType: 'video_publish',
      mediaInfo: { video_resources: { video_url: videoPath, cover_url: cover } }
    });
    if (result && result.errMsg && !/:ok$/.test(result.errMsg)) throw result;
  }

  function postComment(engine, text, withImage, notify, onOpen) {
    var mt = getMiniTool();
    if (!mt || typeof mt.interactionOpenApi !== 'function') {
      if (withImage) {
        triggerBrowserDownload(engine.exportPosterDataUrl('image/jpeg', 0.92), '脆皮榴莲评论晒图.jpg');
      }
      notify(text ? '浏览器预览 · 评论草稿：' + text : '请在小红书内晒到评论区');
      return Promise.resolve();
    }
    return saveSnapshot(engine.getSnapshot())
      .then(function () {
        if (!withImage) return null;
        return toTempUrl(engine.exportPosterDataUrl('image/jpeg', 0.92));
      })
      .then(function (imgUrl) {
        var payload = {
          action: 'post_comment',
          miniToolSnapshotInfo: JSON.stringify({ key: STORAGE_KEY })
        };
        if (text) payload.content = text;
        if (imgUrl) payload.media_bean = [{ media_type: 'image', cover_image_url: imgUrl }];
        if(onOpen)onOpen();
        return mt.interactionOpenApi({ payload: payload, saveToAlbum: false }).then(res =>
          !(res && (res.success === false || /cancel|fail|取消/i.test(res.errMsg || res.status || ''))));
      })
      .catch(function (err) {
        var msg = (err && (err.errMsg || err.message)) || '';
        notify(/cancel|取消/i.test(msg) ? '已取消评论，当前成品已保留' : '未能打开评论区，请升级小红书后重试');
      });
  }

  return {
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot,
    clearSnapshot: clearSnapshot,
    toTempUrl: toTempUrl,
    triggerBrowserDownload: triggerBrowserDownload,
    postVideoNote: postVideoNote,
    postComment: postComment,
    pickComment: pickComment,
    pickCopy: pickCopy
  };
})();
