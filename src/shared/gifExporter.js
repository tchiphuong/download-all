/**
 * Chuyển đổi ảnh động (WebP/PNG) hoặc video ngắn (MP4) sang file GIF chuẩn (GIF89a)
 * bằng ImageDecoder / Canvas kết hợp thư viện gifenc.
 */
import { GIFEncoder, applyPalette, quantize } from 'gifenc';

const MAX_GIF_WIDTH = 420;
const MAX_VIDEO_SECONDS = 8;
const VIDEO_FPS = 10;

function fitDimensions(width, height, maxWidth = MAX_GIF_WIDTH) {
  if (!width || !height) return { width: 320, height: 320 };
  if (width <= maxWidth) return { width, height };
  const ratio = maxWidth / width;
  return {
    width: Math.round(width * ratio),
    height: Math.round(height * ratio),
  };
}

/**
 * Chuyển đổi ảnh (animated WebP / PNG / GIF) sang GIF Blob bằng ImageDecoder.
 * @param {Blob} blob
 * @returns {Promise<Blob>}
 */
async function imageBlobToGif(blob) {
  if (blob.type === 'image/gif') {
    return blob;
  }

  if (typeof window === 'undefined' || !('ImageDecoder' in window)) {
    throw new Error('Trình duyệt không hỗ trợ ImageDecoder để xuất GIF.');
  }

  const buffer = await blob.arrayBuffer();
  const decoder = new ImageDecoder({ data: buffer, type: blob.type || 'image/webp' });
  await decoder.tracks.ready;
  // Đợi giải mã xong toàn bộ metadata để lấy đủ số frame của animated WebP
  await decoder.completed;

  const track = decoder.tracks.selectedTrack;
  const frameCount = Math.min(track?.frameCount || 1, 240);

  const first = await decoder.decode({ frameIndex: 0 });
  const { width, height } = fitDimensions(
    first.image.displayWidth || first.image.codedWidth,
    first.image.displayHeight || first.image.codedHeight,
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const gif = GIFEncoder();

  for (let i = 0; i < frameCount; i += 1) {
    const decoded = i === 0 ? first : await decoder.decode({ frameIndex: i });
    const frame = decoded.image;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(frame, 0, 0, width, height);

    const { data } = ctx.getImageData(0, 0, width, height);
    const palette = quantize(data, 256, { format: 'rgba4444' });
    const index = applyPalette(data, palette, 'rgba4444');
    const delayMs = frame.duration ? Math.max(20, Math.round(frame.duration / 1000)) : 80;

    gif.writeFrame(index, width, height, {
      palette,
      delay: delayMs,
      repeat: i === 0 ? 0 : undefined,
      transparent: true,
      dispose: 2,
    });

    frame.close();
  }

  decoder.close();
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

/**
 * Lấy mẫu khung hình từ video ngắn (tối đa 8 giây, 10 FPS) để xuất thành GIF.
 * @param {Blob} blob
 * @returns {Promise<Blob>}
 */
async function videoBlobToGif(blob) {
  const objectUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error('Không thể đọc dữ liệu video để xuất GIF.'));
    });

    const duration = Math.min(video.duration || 3, MAX_VIDEO_SECONDS);
    const { width, height } = fitDimensions(video.videoWidth, video.videoHeight, 360);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const gif = GIFEncoder();
    const step = 1 / VIDEO_FPS;
    const delayMs = Math.round(1000 / VIDEO_FPS);

    let frameIndex = 0;
    for (let t = 0; t < duration; t += step) {
      video.currentTime = t;
      await new Promise((resolve) => {
        video.onseeked = resolve;
      });
      ctx.drawImage(video, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const palette = quantize(data, 256);
      const index = applyPalette(data, palette);
      gif.writeFrame(index, width, height, {
        palette,
        delay: delayMs,
        repeat: frameIndex === 0 ? 0 : undefined,
      });
      frameIndex += 1;
    }

    gif.finish();
    return new Blob([gif.bytes()], { type: 'image/gif' });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Tải URL media và chuyển đổi sang Blob GIF chuẩn.
 * @param {string} url
 * @param {'image'|'video'} [hintType]
 * @returns {Promise<Blob>}
 */
export async function convertMediaToGifBlob(url, hintType = 'image') {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Không thể tải dữ liệu nguồn (${response.status}).`);
  }
  const blob = await response.blob();

  if (blob.type === 'image/gif') {
    return blob;
  }
  if (blob.type.startsWith('video/') || (hintType === 'video' && !blob.type.startsWith('image/'))) {
    return videoBlobToGif(blob);
  }
  return imageBlobToGif(blob);
}

/**
 * Kiểm tra MIME thực tế của URL ảnh: nếu server trả về image/webp thì chuyển sang GIF Blob.
 * Trả về null nếu không phải WebP.
 * @param {string} url
 * @returns {Promise<Blob|null>}
 */
export async function convertIfWebpUrl(url) {
  const response = await fetch(url);
  if (!response.ok) return null;
  const blob = await response.blob();
  if (blob.type !== 'image/webp') return null;
  return imageBlobToGif(blob);
}

/**
 * Tải ảnh gốc và chuyển đổi sang Blob WebP (nếu đã là WebP thì giữ nguyên).
 * @param {string} url
 * @returns {Promise<Blob>}
 */
export async function convertImageToWebpBlob(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Không thể tải dữ liệu nguồn (${response.status}).`);
  }
  const blob = await response.blob();
  if (blob.type === 'image/webp') {
    return blob;
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = objectUrl;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('Không thể đọc ảnh để chuyển sang WebP.'));
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (out) => (out ? resolve(out) : reject(new Error('Không thể nén ảnh sang WebP.'))),
        'image/webp',
        0.92,
      );
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
