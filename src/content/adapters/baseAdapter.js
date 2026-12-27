/**
 * Bộ khung dùng chung cho các Adapter mạng xã hội.
 */
import { isDownloadableUrl } from '../../shared/mediaUtils.js';

/**
 * Chọn URL có độ phân giải lớn nhất từ thuộc tính srcset.
 * @param {string} srcset
 * @returns {string}
 */
export function pickLargestFromSrcset(srcset) {
  if (!srcset || typeof srcset !== 'string') return '';
  let bestUrl = '';
  let bestWidth = -1;

  for (const part of srcset.split(',')) {
    const tokens = part.trim().split(/\s+/);
    const url = tokens[0];
    if (!isDownloadableUrl(url)) continue;
    const widthToken = tokens[1] || '';
    const width = parseInt(widthToken.replace(/[^\d]/g, ''), 10) || 0;
    if (width >= bestWidth) {
      bestWidth = width;
      bestUrl = url;
    }
  }
  return bestUrl;
}

/**
 * Kiểm tra phần tử có nằm trong thanh điều hướng, header hoặc avatar tròn hay không.
 * @param {HTMLElement} el
 * @returns {boolean}
 */
function isUiChromeOrAvatar(el) {
  if (el.closest('nav, header, [role="navigation"], [role="banner"], [role="complementary"]')) {
    return true;
  }

  const alt = (el.getAttribute('alt') || '').toLowerCase();
  if (alt.includes('avatar') || alt.includes('profile picture') || alt.includes('ảnh đại diện')) {
    return true;
  }

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return true;
  }

  // Loại bỏ avatar bo tròn 50%
  if (style.borderRadius === '50%' || style.borderRadius === '9999px') {
    return true;
  }

  return false;
}

/**
 * Kiểm tra phần tử img có phải ảnh nội dung thật (tránh icon, avatar, thumbnail nhỏ).
 * @param {HTMLImageElement} img
 * @returns {boolean}
 */
export function isMeaningfulImage(img) {
  if (!img) return false;
  const rect = img.getBoundingClientRect();
  const maxDim = Math.max(rect.width, rect.height);
  const minDim = Math.min(rect.width, rect.height);
  if (maxDim < 220 || minDim < 140) return false;
  if (isUiChromeOrAvatar(img)) return false;

  const src = img.currentSrc || img.src || '';
  if (!isDownloadableUrl(src)) return false;
  if (src.includes('emoji') || src.includes('static.xx.fbcdn.net/images/emoji')) return false;
  return true;
}

/**
 * Kiểm tra phần tử video có đang hiển thị đủ lớn để gắn nút hay không.
 * @param {HTMLVideoElement} video
 * @returns {boolean}
 */
export function isMeaningfulVideo(video) {
  if (!video) return false;
  const rect = video.getBoundingClientRect();
  const maxDim = Math.max(rect.width, rect.height);
  const minDim = Math.min(rect.width, rect.height);
  const inChatOrComment = Boolean(
    video.closest(
      '[data-e2e*="comment"], [data-e2e*="message"], [data-e2e*="chat"], [role="gridcell"], [role="row"]',
    ),
  );
  if (inChatOrComment) {
    return maxDim >= 48 && minDim >= 48 && !isUiChromeOrAvatar(video);
  }
  return maxDim >= 200 && minDim >= 140 && !isUiChromeOrAvatar(video);
}

/**
 * Tìm phần tử cha gần nhất có kích thước vừa khít với ảnh/video,
 * tránh gắn nút vào container quá rộng của cả bài viết.
 * @param {HTMLElement} el
 * @returns {HTMLElement|null}
 */
export function findTightMediaContainer(el) {
  if (!el) return null;
  const elRect = el.getBoundingClientRect();
  let current = el.parentElement;

  for (let depth = 0; depth < 3 && current && current !== document.body; depth += 1) {
    const rect = current.getBoundingClientRect();
    const widthDiff = Math.abs(rect.width - elRect.width);
    const heightDiff = Math.abs(rect.height - elRect.height);
    if (widthDiff <= 36 && heightDiff <= 36 && Math.max(rect.width, rect.height) >= 200) {
      return current;
    }
    current = current.parentElement;
  }

  return el.parentElement;
}

/**
 * Lấy URL tốt nhất từ thẻ video (tránh blob: nếu có source http).
 * @param {HTMLVideoElement} video
 * @param {Array<object>} capturedPool
 * @returns {string}
 */
export function resolveVideoUrl(video, capturedPool = []) {
  if (!video) return '';
  const candidates = [
    video.currentSrc,
    video.src,
    ...Array.from(video.querySelectorAll('source')).map((s) => s.src),
  ];

  for (const candidate of candidates) {
    if (isDownloadableUrl(candidate)) {
      return candidate;
    }
  }

  const latestCaptured = capturedPool.find((item) => item.type === 'video' && isDownloadableUrl(item.url));
  return latestCaptured ? latestCaptured.url : '';
}
