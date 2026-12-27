/**
 * Content Script chính chạy trên các trang mạng xã hội.
 * Kết nối dữ liệu từ MAIN-world Network Interceptor, quét DOM bằng Adapter,
 * gắn nút tải nổi và đồng bộ danh sách media lên Background / Side Panel.
 */
import { DEFAULT_SETTINGS, MSG_TYPES } from '../shared/constants.js';
import {
  detectPlatformFromUrl,
  extractVideoUrlsFromPayload,
  inferExtension,
  isDownloadableUrl,
} from '../shared/mediaUtils.js';
import { convertIfWebpUrl, convertMediaToGifBlob } from '../shared/gifExporter.js';
import {
  attachYouTubePlaylistButtons,
  runPlatformAdapter,
} from './adapters/platformAdapters.js';

if (!window.__SOCIALVAULT_CONTENT__) {
  window.__SOCIALVAULT_CONTENT__ = true;

  const platform = detectPlatformFromUrl(window.location.href);
  let scanCurrentPage = () => [];

  // Luôn đăng ký listener ở top-level để Background gọi sang không bao giờ bị lỗi mất kết nối
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === MSG_TYPES.SCAN_TAB_MEDIA) {
      try {
        const items = scanCurrentPage();
        sendResponse({ ok: true, items });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Lỗi quét DOM trang' });
      }
      return true;
    }
    return false;
  });

  if (platform) {
    scanCurrentPage = initContentScript(platform);
  }
}

function initContentScript(activePlatform) {
  const capturedPool = [];
  const seenUrls = new Set();
  let settings = { ...DEFAULT_SETTINGS };
  let scanTimer = null;

  /**
   * Gửi media mới bắt được lên Background Service Worker.
   * @param {Array<object>} items
   */
  function reportMedia(items) {
    const fresh = [];
    for (const item of items) {
      if (!item?.url || !isDownloadableUrl(item.url)) continue;
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      const normalized = {
        ...item,
        platform: item.platform || activePlatform.id,
      };
      capturedPool.unshift(normalized);
      fresh.push(normalized);
    }

    if (fresh.length > 0) {
      chrome.runtime
        .sendMessage({
          type: MSG_TYPES.MEDIA_DETECTED,
          payload: { items: fresh },
        })
        .catch(() => {
          // Bỏ qua nếu service worker đang tạm nghỉ
        });
    }
  }

  /**
   * Chuyển Blob sang Data URL để gửi cho Background tải xuống.
   * @param {Blob} blob
   * @returns {Promise<string>}
   */
  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Không thể đọc dữ liệu GIF.'));
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Yêu cầu Background tải 1 file media (tự xuất GIF nếu là WebP/Sticker và cài đặt đang bật).
   * @param {object} item
   */
  async function requestDownload(item) {
    let payload = item;
    const isWebpOrSticker =
      item?.quality === 'Sticker' || inferExtension(item?.url || '', item?.type) === 'webp';

    if (settings.autoConvertWebpToGif !== false && isWebpOrSticker) {
      const gifBlob = await convertMediaToGifBlob(item.url, item.type);
      const dataUrl = await blobToDataUrl(gifBlob);
      payload = { ...item, dataUrl, forceExt: 'gif' };
    } else if (settings.autoConvertWebpToGif !== false && item?.type === 'image') {
      try {
        const gifBlob = await convertIfWebpUrl(item.url);
        if (gifBlob) {
          const dataUrl = await blobToDataUrl(gifBlob);
          payload = { ...item, dataUrl, forceExt: 'gif' };
        }
      } catch {
        // Nếu CDN chặn CORS từ content script thì để Background tải thẳng
      }
    }

    const res = await chrome.runtime.sendMessage({
      type: MSG_TYPES.DOWNLOAD_ONE,
      payload,
    });
    if (!res?.ok) {
      throw new Error(res?.error || 'Tải xuống thất bại');
    }
  }

  function scanEmbeddedScripts() {
    const scripts = document.querySelectorAll('script[type="application/json"]');
    const extraVideos = [];
    for (const script of scripts) {
      if (script.dataset.svScanned === '1') continue;
      script.dataset.svScanned = '1';
      const items = extractVideoUrlsFromPayload(script.textContent || '');
      if (items.length > 0) {
        extraVideos.push(...items);
      }
    }
    if (extraVideos.length > 0) {
      reportMedia(extraVideos);
    }
  }

  /**
   * Yêu cầu Background tải MP3 trực tiếp từ dòng playlist YouTube / YouTube Music.
   * @param {{url: string, coverUrl?: string}} track
   */
  async function requestPlaylistMp3Download(track) {
    const res = await chrome.runtime.sendMessage({
      type: MSG_TYPES.NATIVE_DOWNLOAD,
      payload: {
        url: track.url,
        coverUrl: track.coverUrl || '',
        mode: 'mp3',
        platform: 'youtube',
      },
    });
    if (!res?.ok) {
      throw new Error(res?.error || 'Không thể tải bài hát này');
    }
  }

  /**
   * Quét DOM hiện tại bằng adapter của nền tảng.
   */
  function scanPage() {
    scanEmbeddedScripts();
    const isPlatformEnabled = settings.enabledPlatforms?.[activePlatform.id] !== false;
    const attachButtons = Boolean(settings.showFloatingButton && isPlatformEnabled);

    if (activePlatform.id === 'youtube') {
      if (attachButtons) {
        attachYouTubePlaylistButtons(requestPlaylistMp3Download);
      }
      return [];
    }

    const domItems = runPlatformAdapter({
      platformId: activePlatform.id,
      attachButtons,
      capturedPool,
      onDownload: requestDownload,
    });

    reportMedia(domItems);
    return capturedPool;
  }

  function scheduleScan(mutations) {
    if (Array.isArray(mutations)) {
      const onlyOwnButtons = mutations.every((m) =>
        Array.from(m.addedNodes).every(
          (n) =>
            n instanceof HTMLElement &&
            (n.classList?.contains('sv-dl-btn') || n.classList?.contains('sv-dl-inline-btn')),
        ),
      );
      if (onlyOwnButtons) return;
    }
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scanPage, 500);
  }

  // Lắng nghe dữ liệu từ MAIN-world Network Interceptor
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.source !== 'SOCIALVAULT_MAIN') return;
    if (Array.isArray(event.data.items)) {
      reportMedia(event.data.items);
      scheduleScan();
    }
  });

  // Tải cài đặt và bắt đầu theo dõi DOM
  chrome.runtime
    .sendMessage({ type: MSG_TYPES.GET_SETTINGS })
    .then((res) => {
      if (res?.ok && res.settings) {
        settings = res.settings;
      }
    })
    .catch(() => {})
    .finally(() => {
      scanPage();
      if (document.body) {
        const observer = new MutationObserver(scheduleScan);
        observer.observe(document.body, {
          childList: true,
          subtree: true,
        });
      }
    });

  return scanPage;
}
