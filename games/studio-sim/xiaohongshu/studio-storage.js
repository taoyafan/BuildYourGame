(function () {
  'use strict';

  const indexKey = 'sunlight-studio-slots';
  const migrationKey = 'studio-storage-migrated';
  const saveKey = /^sunlight-studio-(slots|v2|v2-backup|slot-recovery|slot-[1-9][0-9]*)$/;
  const backupKey = /^sunlight-studio-(v2-backup|slot-recovery)$/;
  let warning;

  function showProblem(message, retry) {
    if (warning) warning.remove();
    warning = document.createElement('div');
    warning.setAttribute('role', 'alert');
    warning.style.cssText = 'position:fixed;z-index:9999;left:20px;right:20px;bottom:56px;padding:14px;background:#fffdf7;color:#243c34;border:1px solid #1b6651;border-radius:8px;font:14px sans-serif';
    const text = document.createElement('div');
    text.textContent = message;
    const button = document.createElement('button');
    button.textContent = '重试';
    button.addEventListener('click', () => {
      clearProblem();
      retry();
    });
    warning.appendChild(text);
    warning.appendChild(button);
    document.body.appendChild(warning);
  }

  function clearProblem() {
    if (!warning) return;
    warning.remove();
    warning = null;
  }

  function buildVersion(options) {
    const env = options && options.miniToolEnv;
    const build = env && env.buildVersion;
    if (!/^[1-9][0-9]{6,}$/.test(String(build)) || !Number.isSafeInteger(Number(build))) return null;
    return Math.floor(Number(build) / 1000);
  }

  function encode(key, value) {
    if (backupKey.test(key)) return JSON.stringify(value);
    const data = JSON.parse(value);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid studio save');
    if (key === indexKey ? !Array.isArray(data.slots) || !data.slots.some(id => Number.isInteger(Number(id)) && Number(id) > 0)
      : !Number.isInteger(data.version) || data.version <= 0) throw new Error('Invalid studio save format');
    return value;
  }

  function decode(key, data) {
    if (!data || typeof data !== 'string') throw new Error('Missing studio save');
    if (!backupKey.test(key)) return encode(key, data);
    const raw = JSON.parse(data);
    if (typeof raw !== 'string') throw new Error('Invalid studio backup');
    return raw;
  }

  async function setup() {
    const xhs = window.xhs;
    const sdk = xhs && xhs.miniTool;
    if (!sdk) throw new Error('SDK unavailable');
    let version = buildVersion(xhs.launchOptions);
    if (version === null && typeof sdk.getLaunchOptions === 'function') version = buildVersion(await sdk.getLaunchOptions());
    if (version === null) throw new Error('Client version unavailable');
    if (version < 9460) throw new Error('upgrade');
    if (!['getStorageInfo', 'getStorage', 'setStorage', 'removeStorage'].every(name => typeof sdk[name] === 'function')) throw new Error('Storage unavailable');

    async function call(method, options) {
      const result = await sdk[method](options);
      if (!result || result.errMsg !== method + ':ok') throw new Error(method + ' did not confirm success');
      return result;
    }

    const info = await call('getStorageInfo', {});
    if (!Array.isArray(info.keys)) throw new Error('Storage keys unavailable');
    const values = new Map();
    for (const key of info.keys.filter(key => saveKey.test(key))) {
      const record = await call('getStorage', { key });
      values.set(key, decode(key, record.data));
    }
    if (info.keys.includes(migrationKey)) {
      const marker = await call('getStorage', { key: migrationKey });
      if (marker.data !== 'true') throw new Error('Invalid migration marker');
    } else {
      const legacy = window.localStorage;
      const missing = [];
      for (let i = 0; i < legacy.length; i++) {
        const key = legacy.key(i);
        if (!saveKey.test(key) || values.has(key)) continue;
        const value = legacy.getItem(key);
        if (value !== null) missing.push({ key, value, data: encode(key, value) });
      }
      // Publish the index after the slots it refers to.
      missing.sort((a, b) => Number(a.key === indexKey) - Number(b.key === indexKey));
      for (const { key, value, data } of missing) {
        await call('setStorage', { key, data });
        const readBack = await call('getStorage', { key });
        if (decode(key, readBack.data) !== value) throw new Error('Save migration verification failed');
        values.set(key, value);
      }
      await call('setStorage', { key: migrationKey, data: 'true' });
      const marker = await call('getStorage', { key: migrationKey });
      if (marker.data !== 'true') throw new Error('Migration marker verification failed');
    }

    // Cocos reads synchronously. Native writes are serialized and newer edits to a key stay queued.
    const pending = new Map();
    let flushing = false;
    async function flush() {
      if (flushing || !pending.size) return;
      flushing = true;
      try {
        while (pending.size) {
          const keys = Array.from(pending.keys());
          // A new slot must exist before the index points to it; a deleted slot can go after the index.
          const key = keys.find(name => name !== indexKey && pending.get(name) !== null)
            || (pending.has(indexKey) ? indexKey : keys[0]);
          const data = pending.get(key);
          if (data === null) {
            try {
              await call('removeStorage', { key });
            } catch (error) {
              const current = await call('getStorageInfo', {});
              if (!Array.isArray(current.keys) || current.keys.includes(key)) throw error;
            }
          } else {
            await call('setStorage', { key, data });
          }
          if (pending.get(key) === data) pending.delete(key);
        }
        clearProblem();
      } catch (error) {
        showProblem('有进度尚未保存，请重试后再退出。', flush);
      } finally {
        flushing = false;
      }
    }

    const schedule = () => { Promise.resolve().then(flush); };
    return {
      getItem(key) { return values.has(key) ? values.get(key) : null; },
      setItem(key, value) {
        if (!saveKey.test(key)) throw new Error('Unexpected studio save key');
        const data = encode(key, value);
        if (values.get(key) !== value) {
          values.set(key, value);
          pending.set(key, data);
        }
        schedule();
      },
      removeItem(key) {
        if (!values.delete(key)) return;
        pending.set(key, null);
        schedule();
      }
    };
  }

  window.prepareStudioMinitoolStorage = setup;
  window.showStudioStorageProblem = showProblem;
})();
