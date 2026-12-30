// 小红书平台发布、评论区互动与状态保存恢复封装
var Publish = (function () {
  var STORAGE_KEY = (IS_RELEASE ? 'crispy-durian:release:' : 'crispy-durian:dev:') + 'snapshot';

  function getMiniTool() {
    return window.xhs && window.xhs.miniTool ? window.xhs.miniTool : null;
  }

  function pickCopy(status) {
    var out = status.outcome;
    return {
      title: '捏开脆皮榴莲，竟然是' + out.title,
      content: '咔嚓咔嚓，捏碎' + status.flavor.name + '，开出了「' + out.title + '」！' +
        out.desc + ' ' + DurianEngine.profit(out) + '！你的榴莲里藏着什么？ #脆皮捏捏 #脆皮榴莲 #开榴莲盲盒 #解压'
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

  async function postVideoNote(engine, video, url) {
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
    const cover = await toTempUrl(engine.exportPosterDataUrl('image/jpeg', 0.92));
    const copy = pickCopy(engine.getStatus());
    const result = await mt.postNote({
      title: copy.title.slice(0, 20),
      content: copy.content,
      pageType: 'video_publish',
      mediaInfo: { video_resources: { video_url: videoPath, cover_url: cover } }
    });
    if (result && result.errMsg && !/:ok$/.test(result.errMsg)) throw result;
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
    postImageNote: postImageNote,
    postComment: postComment
  };
})();
