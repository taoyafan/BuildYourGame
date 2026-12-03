/**
 * 小红书小工具容器适配桥接（普通浏览器中自动静默跳过）
 */
function getMiniTool() {
  return (window.xhs && window.xhs.miniTool) || null;
}

function isVisibleRect(rect) {
  return !!(rect && rect.width > 0 && rect.height > 0);
}

/**
 * 读取窗口与胶囊避让信息，写入 CSS 变量 --content-top
 */
export async function applySafeAreaLayout() {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.getWindowInfo !== 'function') return;
  try {
    const info = await miniTool.getWindowInfo();
    const safeTop = (info && info.safeArea && info.safeArea.top) || 0;
    const menuButtons = (info && info.menuButtons) || {};
    const capsule = menuButtons.capsule;
    const rects = isVisibleRect(capsule)
      ? [capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisibleRect);
    const contentTop = rects.reduce((top, rect) => Math.max(top, rect.bottom), safeTop);
    if (contentTop > 0) {
      document.documentElement.style.setProperty('--content-top', `${Math.ceil(contentTop + 8)}px`);
    }
  } catch (err) {
    // 忽略旧端或非容器报错
  }
}

/**
 * 游戏局内防熄屏（客户端 9.55+ 支持，失败静默忽略）
 */
export async function setKeepScreenOn(enabled) {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.setKeepScreenOn !== 'function') return;
  try {
    await miniTool.setKeepScreenOn({ keepScreenOn: Boolean(enabled) });
  } catch (err) {
    // 忽略不支持或失败
  }
}

/**
 * 触感短振反馈（客户端 9.50+ 支持）
 * @param {'light' | 'medium' | 'heavy'} type
 */
export function triggerHaptic(type = 'light') {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.vibrateShort !== 'function') return;
  try {
    const res = miniTool.vibrateShort({ type });
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch (err) {
    // 忽略无马达或旧客户端异常
  }
}
