/**
 * Các Adapter chuyên biệt cho từng mạng xã hội:
 * Facebook, Instagram, TikTok, Douyin, X (Twitter), Threads.
 */
import { isDownloadableUrl } from '../../shared/mediaUtils.js';
import { attachDownloadButton, attachInlineDownloadButton } from '../ui/floatingButton.js';
import {
  findTightMediaContainer,
  isMeaningfulImage,
  isMeaningfulVideo,
  pickLargestFromSrcset,
  resolveVideoUrl,
} from './baseAdapter.js';

/**
 * Nâng cấp URL ảnh X (Twitter) lên chất lượng gốc (name=orig).
 * @param {string} url
 * @returns {string}
 */
function upgradeXImageUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('twimg.com') && parsed.pathname.includes('/media/')) {
      parsed.searchParams.set('name', 'orig');
      return parsed.toString();
    }
  } catch {
    // Giữ nguyên URL nếu không parse được
  }
  return url;
}

function extractTikTokEmbeddedData() {
  const results = [];
  const el = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__');
  if (!el?.textContent) return results;

  try {
    const matches = el.textContent.match(/https?:\\?\/\\?\/[^"'\s\\]*(?:tiktokcdn|tiktokv)[^"'\s\\]*/g) || [];
    for (const m of matches) {
      const url = m.replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
      if (isDownloadableUrl(url) && !url.includes('.jpg') && !url.includes('.webp')) {
        results.push({ url, type: 'video', quality: 'HD' });
      }
    }
  } catch {
    // Bỏ qua nếu dữ liệu DOM không hợp lệ
  }
  return results;
}

function extractDouyinEmbeddedData() {
  const results = [];
  const el = document.getElementById('RENDER_DATA');
  if (!el?.textContent) return results;

  try {
    const decoded = decodeURIComponent(el.textContent);
    const matches = decoded.match(/https?:\/\/[^"'\s]*(?:douyinvod|byte)[^"'\s]*/g) || [];
    for (const url of matches) {
      if (isDownloadableUrl(url) && !url.includes('.jpg') && !url.includes('.webp')) {
        results.push({ url, type: 'video', quality: 'HD' });
      }
    }
  } catch {
    // Bỏ qua nếu decode thất bại
  }
  return results;
}

const ADAPTER_CONFIGS = {
  facebook: {
    imageSelector: 'img[src*="fbcdn.net"]',
    videoSelector: 'video',
    upgradeImage: (img) => img.currentSrc || img.src,
    imageFilter: (img) => {
      const src = img.currentSrc || img.src || '';
      if (src.includes('p50x50') || src.includes('s40x40')) return false;
      const inChat = Boolean(img.closest('[role="gridcell"], [role="row"], [aria-label*="Messages" i], [aria-label*="Tin nhắn" i]'));
      if (inChat && isDownloadableUrl(src)) {
        const style = window.getComputedStyle(img);
        if (style.borderRadius === '50%' || style.borderRadius === '9999px') return false;
        const r = img.getBoundingClientRect();
        return r.width >= 56 && r.height >= 56;
      }
      return isMeaningfulImage(img);
    },
    getAuthor: (el) => {
      const article = el.closest('[role="article"]');
      const link = article?.querySelector('h2 a, h3 a, h4 a, strong a');
      return link?.textContent?.trim() || '';
    },
  },
  instagram: {
    imageSelector: 'article img, main img',
    videoSelector: 'video',
    upgradeImage: (img) => pickLargestFromSrcset(img.srcset) || img.currentSrc || img.src,
    imageFilter: (img) => {
      const src = img.currentSrc || img.src || '';
      return isMeaningfulImage(img) && !src.includes('s150x150');
    },
    getAuthor: (el) => {
      const article = el.closest('article');
      const headerLink = article?.querySelector('header a');
      return headerLink?.textContent?.trim() || '';
    },
  },
  threads: {
    imageSelector: '[data-pressable-container="true"] img, main img, article img',
    videoSelector: 'video',
    upgradeImage: (img) => pickLargestFromSrcset(img.srcset) || img.currentSrc || img.src,
    imageFilter: (img) => isMeaningfulImage(img),
    getAuthor: (el) => {
      const post = el.closest('[data-pressable-container="true"], article');
      const userLink = post?.querySelector('a[href^="/@"]');
      return userLink?.textContent?.trim() || '';
    },
  },
  x: {
    imageSelector: 'article[data-testid="tweet"] img[src*="pbs.twimg.com/media"]',
    videoSelector: 'article[data-testid="tweet"] video',
    upgradeImage: (img) => upgradeXImageUrl(img.currentSrc || img.src),
    imageFilter: (img) => isMeaningfulImage(img),
    getAuthor: (el) => {
      const tweet = el.closest('article[data-testid="tweet"]');
      const handle = tweet?.querySelector('div[data-testid="User-Name"] a[href^="/"]');
      return handle?.getAttribute('href')?.replace('/', '') || '';
    },
  },
  tiktok: {
    imageSelector:
      'img[src*="tiktokcdn"], img[src*="byteimg"], img[src*="ibytedtos"], [data-e2e*="comment"] img, [data-e2e*="sticker"] img, [data-e2e*="message"] img, [data-e2e*="chat"] img, [class*="Message"] img, [class*="Chat"] img',
    videoSelector: 'video',
    upgradeImage: (img) => img.currentSrc || img.src,
    imageFilter: (img) => {
      const src = img.currentSrc || img.src || '';
      if (!isDownloadableUrl(src) || src.includes('-avt-')) return false;
      const style = window.getComputedStyle(img);
      if (style.borderRadius === '50%' || style.borderRadius === '9999px') return false;
      const inCommentOrChat = Boolean(
        img.closest(
          '[data-e2e*="comment"], [data-e2e*="sticker"], [data-e2e*="message"], [data-e2e*="chat"], [class*="Message"], [class*="Chat"]',
        ),
      );
      if (inCommentOrChat) {
        const r = img.getBoundingClientRect();
        return r.width >= 48 && r.height >= 48;
      }
      return isMeaningfulImage(img);
    },
    getAuthor: (el) => {
      const card = el.closest('[data-e2e="recommend-list-item-container"], [data-e2e="browse-video"]');
      const authorEl = card?.querySelector('[data-e2e="video-author-uniqueid"], h3');
      return authorEl?.textContent?.trim() || '';
    },
    extraScan: extractTikTokEmbeddedData,
  },
  douyin: {
    imageSelector: 'img[src*="douyinpic"], img[src*="byteimg"]',
    videoSelector: 'video',
    upgradeImage: (img) => img.currentSrc || img.src,
    imageFilter: (img) => isMeaningfulImage(img),
    getAuthor: () => '',
    extraScan: extractDouyinEmbeddedData,
  },
};

/**
 * Quét DOM của trang hiện tại theo adapter của nền tảng và tùy chọn gắn nút Download.
 * @param {object} options
 * @param {string} options.platformId
 * @param {boolean} options.attachButtons
 * @param {Array<object>} options.capturedPool
 * @param {(item: object) => Promise<void>} options.onDownload
 * @returns {Array<object>}
 */
export function runPlatformAdapter({
  platformId,
  attachButtons,
  capturedPool,
  onDownload,
}) {
  const config = ADAPTER_CONFIGS[platformId];
  if (!config) return [];

  const found = [];

  // 1. Quét ảnh chất lượng cao trên DOM (bỏ qua ảnh đã xử lý để tránh giật lag)
  const images = document.querySelectorAll(config.imageSelector);
  for (const img of images) {
    if (img.dataset.svBound === '1') continue;
    if (!config.imageFilter(img)) continue;
    const url = config.upgradeImage(img);
    if (!isDownloadableUrl(url)) continue;

    img.dataset.svBound = '1';
    const author = config.getAuthor(img);
    const item = {
      url,
      thumbnail: url,
      type: 'image',
      platform: platformId,
      author,
      quality: 'Gốc',
    };
    found.push(item);

    if (attachButtons) {
      const container = findTightMediaContainer(img);
      if (container) {
        attachDownloadButton(container, () => onDownload(item), 'Tải ảnh');
      }
    }
  }

  // 2. Quét thẻ video trên DOM
  const videos = document.querySelectorAll(config.videoSelector);
  for (const video of videos) {
    if (video.dataset.svBound === '1') continue;
    if (!isMeaningfulVideo(video)) continue;
    const url = resolveVideoUrl(video, capturedPool);
    if (!isDownloadableUrl(url)) continue;

    video.dataset.svBound = '1';
    const author = config.getAuthor(video);
    const poster = video.poster && isDownloadableUrl(video.poster) ? video.poster : '';

    const item = {
      url,
      thumbnail: poster,
      type: 'video',
      platform: platformId,
      author,
      quality: 'Video',
    };
    found.push(item);

    if (attachButtons) {
      const container = findTightMediaContainer(video);
      if (container) {
        attachDownloadButton(container, () => onDownload(item), 'Tải video');
      }
    }
  }

  // 3. Quét dữ liệu nhúng riêng của TikTok / Douyin nếu có
  if (typeof config.extraScan === 'function') {
    const extras = config.extraScan();
    for (const extra of extras) {
      found.push({
        ...extra,
        platform: platformId,
        author: '',
      });
    }
  }

  return found;
}

/**
 * Gắn icon Download trực tiếp vào từng dòng bài hát trong playlist YouTube / YouTube Music
 * để tải MP3 mà không cần bấm Play.
 * @param {(payload: {url: string, coverUrl: string}) => Promise<void>} onDownloadTrack
 */
export function attachYouTubePlaylistButtons(onDownloadTrack) {
  const rows = document.querySelectorAll(
    'ytmusic-player-queue-item, ytmusic-responsive-list-item-renderer, ytd-playlist-video-renderer, ytd-playlist-panel-video-renderer',
  );

  for (const row of rows) {
    if (row.dataset.svBound === '1') continue;

    let videoId = row.getAttribute('data-sv-vid') || '';
    if (!videoId) {
      const link = row.querySelector('a[href*="watch?v="]');
      if (link?.href) {
        try {
          videoId = new URL(link.href).searchParams.get('v') || '';
        } catch {
          videoId = '';
        }
      }
    }
    if (!videoId) continue;

    row.dataset.svBound = '1';
    const trackUrl = `https://www.youtube.com/watch?v=${videoId}`;
    let coverUrl = row.querySelector('img')?.src || '';
    if (coverUrl.includes('googleusercontent.com') && /=w\d+-h\d+/.test(coverUrl)) {
      coverUrl = coverUrl.replace(/=w\d+-h\d+[^&]*/, '=w1080-h1080-l90-rj');
    }

    const menuEl = row.querySelector('ytmusic-menu-renderer, #menu');
    const hostSlot = row.querySelector('.fixed-columns') || menuEl?.parentElement || row;
    attachInlineDownloadButton(
      hostSlot,
      () => onDownloadTrack({ url: trackUrl, coverUrl }),
      'Tải MP3',
    );
  }
}
