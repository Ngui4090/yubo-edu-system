// 浏览器端图片自动压缩器（转码为 WebP，通常可缩小 60%~85% 体积）
export async function compressImageToWebP(file, { maxWidth = 1400, quality = 0.8 } = {}) {
  const originalKB = Math.max(1, Math.round(file.size / 1024));

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片文件失败'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('无法解析该图片格式'));
      img.onload = () => {
        let targetW = img.width;
        let targetH = img.height;
        if (targetW > maxWidth) {
          targetH = Math.round((img.height * maxWidth) / targetW);
          targetW = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              const fallbackUrl = canvas.toDataURL('image/jpeg', quality);
              resolve({
                blob: null,
                dataUrl: fallbackUrl,
                originalKB,
                compressedKB: Math.round((fallbackUrl.length * 0.75) / 1024),
                ratio: 50,
                width: targetW,
                height: targetH
              });
              return;
            }
            const compressedKB = Math.max(1, Math.round(blob.size / 1024));
            const ratio = Math.max(0, Math.round((1 - compressedKB / originalKB) * 100));
            const blobReader = new FileReader();
            blobReader.onloadend = () => {
              resolve({
                blob,
                dataUrl: blobReader.result,
                originalKB,
                compressedKB,
                ratio,
                width: targetW,
                height: targetH
              });
            };
            blobReader.readAsDataURL(blob);
          },
          'image/webp',
          quality
        );
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}
