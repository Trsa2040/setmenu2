export interface ImageProcessOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  aspectRatio?: number;
}

/**
 * Compress, optionally centre-crop, and convert an image to WebP using the
 * browser Canvas API. Returns a new File ready for upload.
 *
 * Defaults: maxWidth/maxHeight 1200 px, quality 0.82, no crop.
 */
export function processImageForUpload(
  file: File,
  options: ImageProcessOptions = {}
): Promise<File> {
  const { maxWidth = 1200, maxHeight = 1200, quality = 0.82, aspectRatio } = options;

  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let srcX = 0;
      let srcY = 0;
      let srcW = img.naturalWidth;
      let srcH = img.naturalHeight;

      if (aspectRatio) {
        const currentRatio = srcW / srcH;
        if (currentRatio > aspectRatio) {
          srcW = Math.round(srcH * aspectRatio);
          srcX = Math.round((img.naturalWidth - srcW) / 2);
        } else if (currentRatio < aspectRatio) {
          srcH = Math.round(srcW / aspectRatio);
          srcY = Math.round((img.naturalHeight - srcH) / 2);
        }
      }

      const scale = Math.min(1, maxWidth / srcW, maxHeight / srcH);
      const destW = Math.max(1, Math.round(srcW * scale));
      const destH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = destW;
      canvas.height = destH;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas context not available"));
        return;
      }

      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, destW, destH);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Canvas toBlob failed"));
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, "");
          resolve(new File([blob], `${baseName}.webp`, { type: "image/webp" }));
        },
        "image/webp",
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Failed to load image"));
    };

    img.src = objectUrl;
  });
}
