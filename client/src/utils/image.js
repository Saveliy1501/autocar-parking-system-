// Приведение изображения к JPEG: Intertraff принимает на /UploadJpeg только JPEG,
// поэтому PNG (демо-снимки), WEBP и BMP перерисовываем через canvas.
export function toJpeg(file, quality = 0.92) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (!blob) return reject(new Error('Не удалось подготовить изображение'));
          const name = `${(file.name || 'image').replace(/\.[^.]+$/, '')}.jpg`;
          resolve(new File([blob], name, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось прочитать изображение'));
    };
    img.src = url;
  });
}
