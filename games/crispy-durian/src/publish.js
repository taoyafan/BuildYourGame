// 小红书平台发布、评论区互动与状态保存恢复封装
var Publish = (function () {
  var STORAGE_KEY = (IS_RELEASE ? 'crispy-durian:release:' : 'crispy-durian:dev:') + 'snapshot';

  function getMiniTool() {
    return window.xhs && window.xhs.miniTool ? window.xhs.miniTool : null;
  }

  function pickCopy(status) {
    var fl = status.flavor ? status.flavor.name : '焦糖脆皮';
    var out = status.outcome;
    var goodPool = [
      {
        title: '敲碎一层' + fl + '，竟然开出' + out.title,
        content: '本来只想敲敲脆皮听个咔嚓声解压，结果顺着中缝一掰开，直接掉出' + out.pods + '房沉甸甸的奶油果肉，出肉率高达 ' + out.yieldPct + '%。外壳敲碎的那几下真的太上头了，点左下角也能自己挑口味敲一颗，看看你今天是报恩还是报仇。#脆皮榴莲 #开榴莲盲盒 #解压小工具 #报恩榴莲'
      },
      {
        title: '今天的' + fl + '榴莲，居然是来报恩的',
        content: '一层一层把晶莹的' + fl + '捏碎掉在碟子上，掰开瞬间居然是' + out.title + '（出肉率 ' + out.yieldPct + '%），这手气自己都看愣了。把今天份的好运留在图里，点下方入口也可以亲手敲一颗试试手气。#脆皮榴莲 #解压 #开榴莲 #今日好运'
      }
    ];
    var badPool = [
      {
        title: '辛辛苦苦敲完脆皮，掰开是个' + out.title,
        content: '前面敲' + fl + '的时候有多解压，掰开看到出肉率 ' + out.yieldPct + '% 的那一秒就有多沉默。外壳有多脆，内心就有多空，今天的报仇榴莲我先替大家认了。不信邪的可以点左下角自己敲一颗，评论区比比谁更惨。#脆皮榴莲 #报仇榴莲 #开榴莲盲盒 #搞笑日常'
      },
      {
        title: '谁懂啊，敲完' + fl + '居然开了个大冤种',
        content: '听着咔嚓咔嚓的脆皮声满怀期待掰开，结果迎面撞上' + out.title + '。虽然是报仇榴莲，但捏碎脆壳的过程莫名很上头。点左下角就能自己选口味开一颗，希望你们开出五房大肉。#脆皮榴莲 #开榴莲 #解压 #大冤种'
      }
    ];
    var pool = out.tier === 'revenge' ? badPool : goodPool;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function saveSnapshot(snapshot) {
    var raw = JSON.stringify(snapshot);
    try {
      window.localStorage.setItem(STORAGE_KEY, raw);
    } catch (e) {}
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
        .catch(function () {
          return readLocalSnapshot();
        });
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
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
    var mt = getMiniTool();
    if (mt && typeof mt.removeStorage === 'function') {
      Promise.resolve(mt.removeStorage({ key: STORAGE_KEY })).catch(function () {});
    }
  }

  function toTempUrl(dataUrl) {
    var mt = getMiniTool();
    if (!mt || typeof mt.writeTempFile !== 'function') {
      return Promise.resolve(dataUrl);
    }
    return Promise.resolve(mt.writeTempFile({ data: dataUrl }))
      .then(function (res) {
        return (res && res.filePath) ? res.filePath : dataUrl;
      })
      .catch(function () {
        return dataUrl;
      });
  }

  function triggerBrowserDownload(dataUrl, filename) {
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function postImageNote(engine, notify) {
    var status = engine.getStatus();
    var dataUrl = engine.exportPosterDataUrl('image/jpeg', 0.92);
    var copy = pickCopy(status);
    var mt = getMiniTool();
    if (!mt || typeof mt.postNote !== 'function') {
      triggerBrowserDownload(dataUrl, '脆皮榴莲-' + status.outcome.serial + '.jpg');
      notify('已在浏览器下载成品图（小红书内将直达发笔记页）');
      return Promise.resolve();
    }
    return saveSnapshot(engine.getSnapshot())
      .then(function () { return toTempUrl(dataUrl); })
      .then(function (url) {
        return mt.postNote({
          title: copy.title.slice(0, 20),
          content: copy.content,
          pageType: 'photo_publish',
          mediaInfo: {
            image_resources: [{ url: url }]
          }
        });
      })
      .catch(function (err) {
        var msg = (err && (err.errMsg || err.message)) || '';
        notify(/cancel|取消/i.test(msg) ? '已取消发布，当前榴莲已保留' : '未能打开发布页，请稍后重试');
      });
  }

  function postComment(engine, text, withImage, notify) {
    var mt = getMiniTool();
    if (!mt || typeof mt.interactionOpenApi !== 'function') {
      if (withImage) {
        var url = engine.exportPosterDataUrl('image/jpeg', 0.92);
        triggerBrowserDownload(url, '脆皮榴莲评论晒图.jpg');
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
        if (imgUrl) {
          payload.media_bean = [{ media_type: 'image', cover_image_url: imgUrl }];
        }
        return mt.interactionOpenApi({ payload: payload, saveToAlbum: false });
      })
      .catch(function (err) {
        var msg = (err && (err.errMsg || err.message)) || '';
        notify(/cancel|取消/i.test(msg) ? '已取消评论，当前榴莲已保留' : '未能打开评论区，请升级小红书后重试');
      });
  }

  return {
    getMiniTool: getMiniTool,
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot,
    clearSnapshot: clearSnapshot,
    toTempUrl: toTempUrl,
    triggerBrowserDownload: triggerBrowserDownload,
    postImageNote: postImageNote,
    postComment: postComment
  };
})();
