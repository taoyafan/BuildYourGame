// 小红书平台发布、评论区互动与状态保存恢复封装
var Publish = (function () {
  var STORAGE_KEY = (IS_RELEASE ? 'crispy-durian:release:' : 'crispy-durian:dev:') + 'snapshot';

  function getMiniTool() {
    return window.xhs && window.xhs.miniTool ? window.xhs.miniTool : null;
  }

  function pickCopy(status) {
    var fl = status.flavor ? status.flavor.name : '焦糖脆皮';
    var out = status.outcome;
    if (out.tier === 'egg') {
      return {
        title: '救命！从脆皮榴莲里捏出了' + out.title,
        content: '在摊位上挑了一颗 ¥' + out.price + ' 的' + fl + '榴莲，按住把脆皮捏碎后用力一挤，居然噗叽挤出了「' + out.title + '」（估价 ' + out.valueText + '）！点左下角也能自己挑一颗敲声开捏，看看你能挤出什么离谱东西。#脆皮榴莲 #开榴莲盲盒 #解压小工具 #脑洞'
      };
    }
    if (out.tier === 'revenge') {
      return {
        title: '花 ¥' + out.price + ' 挑的脆皮榴莲，挤出个' + out.title,
        content: '前面按住压碎' + fl + '的时候咔嚓声有多解压，用力一挤看到「' + out.title + '」（估价 ' + out.valueText + '）的那一秒就有多沉默。今天的水果摊慈善家我先认了，点左下角也能来测测你的挑榴莲眼光。#脆皮榴莲 #报仇榴莲 #开榴莲盲盒 #搞笑日常'
      };
    }
    return {
      title: '凭敲声挑的脆皮榴莲，一捏挤出' + out.title,
      content: '在摊位上专挑圆屁股咚咚响的那颗，实付 ¥' + out.price + '，按住压碎整层' + fl + '再一挤，噗叽弹出' + out.pods + '房饱满果肉（估价 ' + out.valueText + '，' + out.verdict + '）！戳一下果肉还会 DuangDuang 晃，点左下角也能亲手挑一颗试试。#脆皮榴莲 #报恩榴莲 #解压 #开榴莲'
    };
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
          mediaInfo: { image_resources: [{ url: url }] }
        });
      })
      .catch(function (err) {
        var msg = (err && (err.errMsg || err.message)) || '';
        notify(/cancel|取消/i.test(msg) ? '已取消发布，当前成品已保留' : '未能打开发布页，请稍后重试');
      });
  }

  function postComment(engine, text, withImage, notify) {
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
        return mt.interactionOpenApi({ payload: payload, saveToAlbum: false });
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
    postImageNote: postImageNote,
    postComment: postComment
  };
})();
