/**
 * Script chạy ở MAIN world để bắt URL media gốc (đặc biệt video HD thay cho blob:)
 * từ phản hồi fetch / XMLHttpRequest của các mạng xã hội.
 */
import { extractVideoUrlsFromPayload } from '../shared/mediaUtils.js';

(function initNetworkInterceptor() {
  if (window.__SOCIALVAULT_INTERCEPTOR__) return;
  window.__SOCIALVAULT_INTERCEPTOR__ = true;

  const CHANNEL = 'SOCIALVAULT_MAIN';
  const sentUrls = new Set();

  function emitItems(items) {
    const fresh = [];
    for (const item of items) {
      if (!item?.url || sentUrls.has(item.url)) continue;
      sentUrls.add(item.url);
      fresh.push(item);
    }
    if (fresh.length > 0) {
      window.postMessage({ source: CHANNEL, items: fresh }, '*');
    }
  }

  function inspectText(text) {
    if (!text || text.length > 600000) return;
    const found = extractVideoUrlsFromPayload(text);
    if (found.length > 0) {
      emitItems(found);
    }
  }

  // Hook window.fetch
  const originalFetch = window.fetch;
  window.fetch = async function patchedFetch(...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('json') || contentType.includes('javascript')) {
        const cloned = response.clone();
        cloned.text().then(inspectText).catch(() => {});
      }
    } catch {
      // Không làm gián đoạn request gốc của trang
    }
    return response;
  };

  // Hook XMLHttpRequest
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function patchedOpen(method, url, ...rest) {
    this.__svUrl = typeof url === 'string' ? url : '';
    return originalOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function patchedSend(body) {
    this.addEventListener('load', function onLoad() {
      try {
        if (this.responseType === '' || this.responseType === 'text') {
          inspectText(this.responseText);
        } else if (this.responseType === 'json' && this.response) {
          inspectText(JSON.stringify(this.response));
        }
      } catch {
        // Bỏ qua nếu response không đọc được
      }
    });
    return originalSend.call(this, body);
  };

  // Gắn videoId từ Polymer data property (chỉ có ở MAIN world) lên attribute cho Content Script đọc
  if (window.location.hostname.endsWith('youtube.com')) {
    const syncYtVideoIds = () => {
      const items = document.querySelectorAll(
        'ytmusic-player-queue-item, ytmusic-responsive-list-item-renderer',
      );
      for (const el of items) {
        if (el.getAttribute('data-sv-vid')) continue;
        const vid =
          el.data?.videoId ||
          el.data?.playlistPanelVideoRenderer?.videoId ||
          el.__data?.data?.videoId ||
          '';
        if (vid) {
          el.setAttribute('data-sv-vid', vid);
        }
      }
    };

    let ytTimer = null;
    const scheduleSync = () => {
      if (ytTimer) clearTimeout(ytTimer);
      ytTimer = setTimeout(syncYtVideoIds, 350);
    };

    window.addEventListener('DOMContentLoaded', () => {
      syncYtVideoIds();
      if (document.body) {
        new MutationObserver(scheduleSync).observe(document.body, {
          childList: true,
          subtree: true,
        });
      }
    });
  }
})();
