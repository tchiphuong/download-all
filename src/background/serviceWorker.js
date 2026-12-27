/**
 * Background Service Worker (Manifest V3)
 * Quản lý Side Panel, danh sách media theo từng tab, tải xuống và lịch sử.
 */
import {
  DEFAULT_SETTINGS,
  MAX_HISTORY_ITEMS,
  MSG_TYPES,
  NATIVE_HOST_NAME,
  PLATFORMS,
  STORAGE_KEYS,
} from '../shared/constants.js';
import { buildDownloadPath, isDownloadableUrl } from '../shared/mediaUtils.js';

/** Bộ nhớ tạm danh sách media bắt được theo tabId */
const tabMediaStore = new Map();

/** Lưu tên file mong muốn trước khi gọi chrome.downloads.download để onDeterminingFilename ép tên chuẩn */
const pendingFilenamesByKey = new Map();

function makeDownloadKey(url) {
  if (!url) return '';
  return url.length <= 256 ? url : `${url.slice(0, 128)}::${url.slice(-128)}::${url.length}`;
}

if (chrome.downloads?.onDeterminingFilename) {
  chrome.downloads.onDeterminingFilename.addListener((downloadItem, suggest) => {
    if (downloadItem.byExtensionId !== chrome.runtime.id) return;
    const key = makeDownloadKey(downloadItem.url);
    const desiredFilename = pendingFilenamesByKey.get(key);
    if (desiredFilename) {
      pendingFilenamesByKey.delete(key);
      suggest({ filename: desiredFilename, conflictAction: 'uniquify' });
    }
  });
}

/**
 * Cấu hình để bấm vào icon extension sẽ mở thẳng Side Panel ở cạnh phải Chrome.
 */
async function configureSidePanel() {
  if (chrome.sidePanel?.setPanelBehavior) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
}

/**
 * Thiết lập rule declarativeNetRequest gắn Referer hợp lệ cho CDN Douyin/TikTok/Instagram/X
 * khi extension thực hiện tải xuống, tránh lỗi 403 Forbidden.
 */
async function setupRefererRules() {
  if (!chrome.declarativeNetRequest?.updateDynamicRules) return;

  const rules = [
    {
      id: 1,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: PLATFORMS.douyin.referer },
        ],
      },
      condition: {
        urlFilter: '*douyinvod.com*',
        resourceTypes: ['other', 'xmlhttprequest', 'media'],
      },
    },
    {
      id: 2,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: PLATFORMS.douyin.referer },
        ],
      },
      condition: {
        urlFilter: '*douyinpic.com*',
        resourceTypes: ['other', 'xmlhttprequest', 'image'],
      },
    },
    {
      id: 3,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: PLATFORMS.tiktok.referer },
        ],
      },
      condition: {
        urlFilter: '*tiktokcdn.com*',
        resourceTypes: ['other', 'xmlhttprequest', 'media'],
      },
    },
  ];

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1, 2, 3],
    addRules: rules,
  });
}

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanel().catch((err) => console.error('Lỗi cấu hình Side Panel:', err));
  setupRefererRules().catch((err) => console.error('Lỗi cấu hình DNR rules:', err));
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanel().catch((err) => console.error('Lỗi startup Side Panel:', err));
});

// Dọn dữ liệu khi đóng tab
chrome.tabs.onRemoved.addListener((tabId) => {
  tabMediaStore.delete(tabId);
});

// Chỉ xóa cache media khi tab thực sự tải lại trang (F5/điều hướng mới),
// không xóa khi SPA (TikTok, Threads, X, FB) đổi URL bằng history.pushState
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading' && !changeInfo.url) {
    tabMediaStore.delete(tabId);
    notifySidePanel(tabId);
  }
});

/**
 * Đọc cài đặt người dùng từ chrome.storage.local.
 */
async function getSettings() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const saved = data[STORAGE_KEYS.SETTINGS] || {};
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    enabledPlatforms: {
      ...DEFAULT_SETTINGS.enabledPlatforms,
      ...(saved.enabledPlatforms || {}),
    },
  };
}

/**
 * Ghi nhận một mục vào lịch sử tải xuống.
 */
async function appendHistory(entry) {
  const data = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  const current = Array.isArray(data[STORAGE_KEYS.HISTORY]) ? data[STORAGE_KEYS.HISTORY] : [];
  const updated = [entry, ...current].slice(0, MAX_HISTORY_ITEMS);
  await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: updated });
}

/**
 * Gộp media mới vào kho của tab (chống trùng theo URL).
 */
function mergeTabMedia(tabId, incomingItems) {
  if (!tabId || !Array.isArray(incomingItems) || incomingItems.length === 0) return;

  const existing = tabMediaStore.get(tabId) || new Map();
  let changed = false;

  for (const item of incomingItems) {
    if (!item?.url || !isDownloadableUrl(item.url)) continue;
    const prev = existing.get(item.url);
    if (!prev) {
      existing.set(item.url, {
        ...item,
        detectedAt: Date.now(),
      });
      changed = true;
    } else if ((!prev.thumbnail && item.thumbnail) || (!prev.author && item.author)) {
      existing.set(item.url, {
        ...prev,
        thumbnail: prev.thumbnail || item.thumbnail,
        author: prev.author || item.author,
        title: prev.title || item.title,
      });
      changed = true;
    }
  }

  tabMediaStore.set(tabId, existing);
  if (changed) {
    notifySidePanel(tabId);
  }
}

/**
 * Thông báo cho Side Panel cập nhật danh sách media nếu đang mở.
 */
function notifySidePanel(tabId) {
  const items = getMediaList(tabId);
  chrome.runtime
    .sendMessage({
      type: MSG_TYPES.MEDIA_UPDATED,
      tabId,
      items,
    })
    .catch(() => {
      // Side Panel chưa mở thì bỏ qua lỗi không có receiver
    });
}

function getMediaList(tabId) {
  const map = tabMediaStore.get(tabId);
  if (!map) return [];
  return Array.from(map.values()).sort((a, b) => (b.detectedAt || 0) - (a.detectedAt || 0));
}

/**
 * Tạo Offscreen Document (nếu chưa có) và fetch file loopback thành blob: URL
 * để chrome.downloads.download() tải trực tiếp mà không bị IDM chặn.
 */
async function fetchAsBlobUrl(downloadUrl) {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
  });
  if (existingContexts.length === 0) {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['BLOBS'],
      justification: 'Chuyển đổi stream local thành blob URL cho chrome.downloads',
    });
  }

  const res = await chrome.runtime.sendMessage({
    type: 'SV_OFFSCREEN_FETCH_BLOB',
    downloadUrl,
  });
  if (!res?.ok || !res?.blobUrl) {
    throw new Error(res?.error || 'Không thể tạo blob URL để tải xuống.');
  }
  return res.blobUrl;
}

/**
 * Thực hiện tải 1 file media qua chrome.downloads.download.
 */
async function handleDownloadOne(payload) {
  const { url, platform, type, author, dataUrl, forceExt } = payload || {};
  const downloadTarget = dataUrl && dataUrl.startsWith('data:image/gif') ? dataUrl : url;
  if (!dataUrl && !isDownloadableUrl(url)) {
    throw new Error('URL media không hợp lệ hoặc là blob URL chưa giải mã được.');
  }

  const settings = await getSettings();
  const normalizedType = type === 'video' || type === 'audio' ? type : 'image';
  let filename = buildDownloadPath({
    platform,
    type: normalizedType,
    url,
    author,
    subFolder: settings.subFolder,
  });
  if (forceExt) {
    filename = filename.replace(/\.[a-z0-9]+$/i, `.${forceExt}`);
  }

  const downloadId = await chrome.downloads.download({
    url: downloadTarget,
    filename,
    conflictAction: 'uniquify',
    saveAs: false,
  });

  await appendHistory({
    id: `${Date.now()}_${downloadId}`,
    downloadId,
    url,
    filename,
    platform: platform || 'social',
    type: normalizedType,
    author: author || '',
    createdAt: Date.now(),
  });

  return { downloadId, filename };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type, payload } = message || {};

  (async () => {
    switch (type) {
      case MSG_TYPES.MEDIA_DETECTED: {
        const tabId = sender.tab?.id || payload?.tabId;
        mergeTabMedia(tabId, payload?.items || []);
        return { ok: true, count: getMediaList(tabId).length };
      }

      case MSG_TYPES.GET_TAB_MEDIA: {
        const tabId = payload?.tabId;
        return { ok: true, items: getMediaList(tabId) };
      }

      case MSG_TYPES.CLEAR_TAB_MEDIA: {
        const tabId = payload?.tabId;
        tabMediaStore.delete(tabId);
        notifySidePanel(tabId);
        return { ok: true };
      }

      case MSG_TYPES.SCAN_TAB_MEDIA: {
        const tabId = payload?.tabId;
        if (!tabId) throw new Error('Thiếu tabId để quét trang.');

        const tabInfo = await chrome.tabs.get(tabId).catch(() => null);
        if (!tabInfo?.url || !tabInfo.url.startsWith('http')) {
          return { ok: false, error: 'Tab hiện tại không phải trang web hỗ trợ quét media.' };
        }

        let res;
        try {
          res = await chrome.tabs.sendMessage(tabId, { type: MSG_TYPES.SCAN_TAB_MEDIA });
        } catch (err) {
          const msg = err?.message || '';
          if (!msg.includes('Receiving end does not exist')) {
            throw err;
          }
          // Tab mở trước khi nạp/reload extension -> tự động inject script vào tab rồi quét lại
          try {
            await chrome.scripting.executeScript({
              target: { tabId },
              files: ['inject.js'],
              world: 'MAIN',
            });
            await chrome.scripting.executeScript({
              target: { tabId },
              files: ['content.js'],
            });
            await new Promise((r) => setTimeout(r, 250));
            res = await chrome.tabs.sendMessage(tabId, { type: MSG_TYPES.SCAN_TAB_MEDIA });
          } catch {
            return {
              ok: false,
              error: 'Không thể kết nối với tab này. Anh thử tải lại (F5) trang web rồi quét lại nhé.',
            };
          }
        }

        if (res?.items?.length) {
          mergeTabMedia(tabId, res.items);
        }
        return { ok: true, items: getMediaList(tabId) };
      }

      case MSG_TYPES.DOWNLOAD_ONE: {
        const result = await handleDownloadOne(payload);
        return { ok: true, ...result };
      }

      case MSG_TYPES.DOWNLOAD_BATCH: {
        const items = Array.isArray(payload?.items) ? payload.items : [];
        if (items.length === 0) throw new Error('Không có mục nào được chọn để tải.');
        const results = [];
        for (const item of items) {
          try {
            const res = await handleDownloadOne(item);
            results.push({ ok: true, url: item.url, ...res });
          } catch (err) {
            results.push({ ok: false, url: item.url, error: err.message });
          }
        }
        return { ok: true, results };
      }

      case MSG_TYPES.GET_SETTINGS: {
        const settings = await getSettings();
        return { ok: true, settings };
      }

      case MSG_TYPES.UPDATE_SETTINGS: {
        const current = await getSettings();
        const next = {
          ...current,
          ...(payload || {}),
          enabledPlatforms: {
            ...current.enabledPlatforms,
            ...(payload?.enabledPlatforms || {}),
          },
        };
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
        return { ok: true, settings: next };
      }

      case MSG_TYPES.GET_HISTORY: {
        const data = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
        return { ok: true, history: data[STORAGE_KEYS.HISTORY] || [] };
      }

      case MSG_TYPES.CLEAR_HISTORY: {
        await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: [] });
        return { ok: true };
      }

      case MSG_TYPES.NATIVE_PING: {
        try {
          const res = await chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, { action: 'ping' });
          return {
            ok: Boolean(res?.ok),
            extensionId: chrome.runtime.id,
          };
        } catch {
          return {
            ok: true,
            connected: false,
            extensionId: chrome.runtime.id,
          };
        }
      }

      case MSG_TYPES.NATIVE_DOWNLOAD: {
        const settings = await getSettings();
        const mode = payload?.mode === 'mp4' ? 'mp4' : 'mp3';
        let targetUrl = payload?.url || '';
        let coverUrl = '';

        // Nếu đang đứng ở YouTube Music, lấy thêm link bài đang phát và ảnh bìa gốc từ player bar
        try {
          const parsed = new URL(targetUrl);
          const isYt = parsed.hostname.endsWith('youtube.com');
          const hasVideo = Boolean(parsed.searchParams.get('v')) || parsed.pathname.startsWith('/shorts/');
          if (isYt && payload?.tabId) {
            const [{ result: playerMeta } = {}] = await chrome.scripting.executeScript({
              target: { tabId: payload.tabId },
              func: () => {
                const el = document.querySelector(
                  'a.ytp-title-link[href*="watch?v="], ytmusic-player-bar a[href*="watch?v="]',
                );
                const img = document.querySelector('ytmusic-player-bar img.image');
                let thumb = img?.src || '';
                if (thumb.includes('googleusercontent.com') && /=w\d+-h\d+/.test(thumb)) {
                  thumb = thumb.replace(/=w\d+-h\d+[^&]*/, '=w1080-h1080-l90-rj');
                }
                return { href: el?.href || '', thumb };
              },
            });
            if (!hasVideo) {
              if (playerMeta?.href) {
                targetUrl = playerMeta.href;
              } else if (parsed.pathname.includes('/playlist')) {
                throw new Error('Anh đang ở trang danh sách phát riêng tư. Hãy bấm phát một bài hát trước rồi bấm Tải MP3 nhé.');
              }
            }
            if (playerMeta?.thumb) {
              coverUrl = playerMeta.thumb;
            }
          }
        } catch (resolveErr) {
          if (resolveErr.message?.includes('danh sách phát')) {
            throw resolveErr;
          }
        }

        const res = await chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, {
          action: 'download',
          url: targetUrl,
          coverUrl,
          mode,
          platform: payload?.platform || 'youtube',
          subFolder: settings.subFolder,
        });
        if (!res?.ok || !res?.downloadUrl) {
          throw new Error(res?.error || 'Không thể tải bằng Native Host.');
        }

        const blobUrl = await fetchAsBlobUrl(res.downloadUrl);
        const dlKey = makeDownloadKey(blobUrl);
        pendingFilenamesByKey.set(dlKey, res.filename);
        setTimeout(() => pendingFilenamesByKey.delete(dlKey), 30000);

        const downloadId = await chrome.downloads.download({
          url: blobUrl,
          filename: res.filename,
          conflictAction: 'uniquify',
          saveAs: false,
        });

        await appendHistory({
          id: `${Date.now()}_${downloadId}`,
          downloadId,
          url: targetUrl,
          filename: res.filename,
          platform: payload?.platform || 'youtube',
          type: mode === 'mp4' ? 'video' : 'audio',
          author: '',
          createdAt: Date.now(),
        });
        return { ok: true, downloadId, filename: res.filename };
      }

      default:
        return { ok: false, error: 'Loại thông điệp không được hỗ trợ.' };
    }
  })()
    .then(sendResponse)
    .catch((err) => {
      console.error('Lỗi xử lý message tại Background:', err);
      sendResponse({ ok: false, error: err.message || 'Lỗi không xác định' });
    });

  return true;
});
