export function buildSharePoster({ snapshotDataUrl, stepIndex, realmName, missKind, perfects }) {
  return new Promise((resolve) => {
    const W = 720, H = 1280;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const drawOverlay = () => {
      // Top and bottom subtle ink vignette for crisp typography
      const topGrad = ctx.createLinearGradient(0, 0, 0, 320);
      topGrad.addColorStop(0, 'rgba(18, 42, 38, 0.78)');
      topGrad.addColorStop(1, 'rgba(18, 42, 38, 0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, W, 320);

      const botGrad = ctx.createLinearGradient(0, H - 460, 0, H);
      botGrad.addColorStop(0, 'rgba(16, 34, 30, 0)');
      botGrad.addColorStop(0.55, 'rgba(16, 34, 30, 0.72)');
      botGrad.addColorStop(1, 'rgba(12, 26, 23, 0.92)');
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, H - 460, W, 460);

      // Vermilion seal top-left
      ctx.fillStyle = '#872e25';
      ctx.fillRect(48, 56, 56, 56);
      ctx.strokeStyle = 'rgba(255, 222, 177, 0.72)';
      ctx.lineWidth = 2;
      ctx.strokeRect(52, 60, 48, 48);
      ctx.fillStyle = '#fff1d6';
      ctx.font = 'bold 30px "Noto Serif CJK SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('雲', 76, 86);

      // Game title
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff4dd';
      ctx.font = 'bold 34px "Noto Serif CJK SC", "Songti SC", serif';
      ctx.fillText('踏云天梯', 120, 76);
      ctx.fillStyle = 'rgba(245, 209, 154, 0.88)';
      ctx.font = '18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(realmName, 120, 108);

      // Bottom achievement card text
      ctx.fillStyle = '#f5d19a';
      ctx.font = '600 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('登 天 纪 录', 52, H - 290);

      ctx.fillStyle = '#fff5df';
      ctx.font = 'bold 84px "Noto Serif CJK SC", "Songti SC", serif';
      ctx.fillText('第 ' + stepIndex + ' 阶', 48, H - 208);

      const line = missKind === 'long'
        ? '步子迈太大，直接劈叉坠入云海'
        : missKind === 'short'
          ? '差半寸踏上玉阶，云间一跤'
          : '踏云而上，云海尽头见赤霞';
      ctx.fillStyle = 'rgba(255, 244, 221, 0.92)';
      ctx.font = '26px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(line, 52, H - 122);

      ctx.fillStyle = 'rgba(245, 209, 154, 0.78)';
      ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('踏云步 ' + perfects + ' 次 · 来挑战你能爬到第几阶', 52, H - 72);

      try {
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      } catch {
        resolve(snapshotDataUrl || '');
      }
    };

    if (!snapshotDataUrl) {
      ctx.fillStyle = '#203d3a';
      ctx.fillRect(0, 0, W, H);
      drawOverlay();
      return;
    }

    const img = new Image();
    img.onload = () => {
      // Cover-crop 3D capture into 720x1280
      const scale = Math.max(W / img.width, H / img.height);
      const sw = img.width * scale;
      const sh = img.height * scale;
      ctx.drawImage(img, (W - sw) * 0.5, (H - sh) * 0.5, sw, sh);
      drawOverlay();
    };
    img.onerror = () => {
      ctx.fillStyle = '#203d3a';
      ctx.fillRect(0, 0, W, H);
      drawOverlay();
    };
    img.src = snapshotDataUrl;
  });
}
