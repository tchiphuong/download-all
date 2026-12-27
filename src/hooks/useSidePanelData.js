/**
 * Custom hook quản lý dữ liệu Side Panel: tab hiện tại, media bắt được,
 * tải từng mục / tải hàng loạt, lịch sử và cài đặt.
 */
import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, MSG_TYPES } from '../shared/constants.js';
import {
  convertIfWebpUrl,
  convertImageToWebpBlob,
  convertMediaToGifBlob,
} from '../shared/gifExporter.js';
import { buildDownloadPath, detectPlatformFromUrl, inferExtension } from '../shared/mediaUtils.js';

/**
 * Gọi message tới Background Service Worker.
 * @param {string} type
 * @param {object} [payload]
 */
async function sendBgMessage(type, payload) {
  const res = await chrome.runtime.sendMessage({ type, payload });
  if (!res?.ok) {
    throw new Error(res?.error || 'Không thể kết nối với Background Service Worker.');
  }
  return res;
}

/**
 * Hook đồng bộ trạng thái tab đang active và danh sách media cho Side Panel.
 */
export function useSidePanelData() {
  const [activeTab, setActiveTab] = useState({ id: null, url: '', title: '' });
  const [platform, setPlatform] = useState(null);
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [selectedUrls, setSelectedUrls] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [helperOnline, setHelperOnline] = useState(false);
  const [helperBusyMode, setHelperBusyMode] = useState('');
  const [extensionId, setExtensionId] = useState('');
  const [statusNotice, setStatusNotice] = useState(null);

  const checkHelperStatus = useCallback(async () => {
    try {
      const res = await sendBgMessage(MSG_TYPES.NATIVE_PING);
      setExtensionId(res.extensionId || chrome.runtime?.id || '');
      setHelperOnline(res.connected !== false && Boolean(res.ok));
    } catch {
      setExtensionId(chrome.runtime?.id || '');
      setHelperOnline(false);
    }
  }, []);

  const loadActiveTabAndMedia = useCallback(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    const detected = detectPlatformFromUrl(tab.url || '');
    setActiveTab({ id: tab.id, url: tab.url || '', title: tab.title || '' });
    setPlatform(detected);
    if (detected?.useLocalHelper) {
      checkHelperStatus().catch(() => {});
    }

    const res = await sendBgMessage(MSG_TYPES.GET_TAB_MEDIA, { tabId: tab.id });
    let nextItems = res.items || [];

    // Nếu tab MXH chưa có dữ liệu (vừa mở Side Panel hoặc vừa Reload extension), tự quét ngay không cần F5
    if (detected && !detected.useLocalHelper && nextItems.length === 0) {
      try {
        const scanRes = await sendBgMessage(MSG_TYPES.SCAN_TAB_MEDIA, { tabId: tab.id });
        nextItems = scanRes.items || [];
      } catch {
        // Bỏ qua nếu tab chưa sẵn sàng
      }
    }

    setItems(nextItems);
    setSelectedUrls([]);
  }, []);

  const loadHistory = useCallback(async () => {
    const res = await sendBgMessage(MSG_TYPES.GET_HISTORY);
    setHistory(res.history || []);
  }, []);

  const loadSettings = useCallback(async () => {
    const res = await sendBgMessage(MSG_TYPES.GET_SETTINGS);
    if (res.settings) {
      setSettings(res.settings);
    }
  }, []);

  useEffect(() => {
    loadActiveTabAndMedia().catch((err) => setStatusNotice({ type: 'error', text: err.message }));
    loadHistory().catch(() => {});
    loadSettings().catch(() => {});

    const onRuntimeMessage = (message) => {
      if (message?.type === MSG_TYPES.MEDIA_UPDATED && message.tabId === activeTab.id) {
        setItems(message.items || []);
      }
    };

    const onTabActivated = () => {
      loadActiveTabAndMedia().catch(() => {});
    };

    const onTabUpdated = (tabId, changeInfo, tab) => {
      if (tabId !== activeTab.id) return;
      if (changeInfo.status === 'complete') {
        loadActiveTabAndMedia().catch(() => {});
        return;
      }
      if (changeInfo.url || changeInfo.title) {
        const nextUrl = tab?.url || changeInfo.url || activeTab.url;
        const nextTitle = tab?.title || changeInfo.title || activeTab.title;
        setActiveTab((prev) => ({ ...prev, url: nextUrl, title: nextTitle }));
        const nextPlatform = detectPlatformFromUrl(nextUrl);
        setPlatform(nextPlatform);
        if (nextPlatform?.useLocalHelper) {
          checkHelperStatus().catch(() => {});
        }
      }
    };

    chrome.runtime.onMessage.addListener(onRuntimeMessage);
    chrome.tabs.onActivated.addListener(onTabActivated);
    chrome.tabs.onUpdated.addListener(onTabUpdated);

    return () => {
      chrome.runtime.onMessage.removeListener(onRuntimeMessage);
      chrome.tabs.onActivated.removeListener(onTabActivated);
      chrome.tabs.onUpdated.removeListener(onTabUpdated);
    };
  }, [activeTab.id, activeTab.title, activeTab.url, checkHelperStatus, loadActiveTabAndMedia, loadHistory, loadSettings]);

  const scanCurrentTab = useCallback(async () => {
    if (!activeTab.id) return;
    setIsScanning(true);
    setStatusNotice(null);
    try {
      const res = await sendBgMessage(MSG_TYPES.SCAN_TAB_MEDIA, { tabId: activeTab.id });
      setItems(res.items || []);
      setStatusNotice({
        type: 'success',
        text: `Đã quét xong, tìm thấy ${(res.items || []).length} media trên trang.`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err.message || 'Không thể quét trang. Hãy tải lại tab mạng xã hội rồi thử lại.',
      });
    } finally {
      setIsScanning(false);
    }
  }, [activeTab.id]);

  const downloadAsGif = useCallback(
    async (item) => {
      setStatusNotice(null);
      let objectUrl = '';
      try {
        setStatusNotice({ type: 'success', text: 'Đang chuyển đổi sang GIF...' });
        const gifBlob = await convertMediaToGifBlob(item.url, item.type);
        objectUrl = URL.createObjectURL(gifBlob);
        const filename = buildDownloadPath({
          platform: item.platform,
          type: 'image',
          url: item.url,
          author: item.author,
          subFolder: settings.subFolder,
        }).replace(/\.[a-z0-9]+$/i, '.gif');

        await chrome.downloads.download({
          url: objectUrl,
          filename,
          conflictAction: 'uniquify',
          saveAs: false,
        });

        setStatusNotice({ type: 'success', text: `Đã lưu GIF: ${filename}` });
        setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
      } catch (err) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        setStatusNotice({ type: 'error', text: err.message || 'Không thể xuất file GIF.' });
      }
    },
    [settings.subFolder],
  );

  const downloadAsWebp = useCallback(
    async (item) => {
      setStatusNotice(null);
      let objectUrl = '';
      try {
        setStatusNotice({ type: 'success', text: 'Đang chuyển đổi sang WebP...' });
        const webpBlob = await convertImageToWebpBlob(item.url);
        objectUrl = URL.createObjectURL(webpBlob);
        const filename = buildDownloadPath({
          platform: item.platform,
          type: 'image',
          url: item.url,
          subFolder: settings.subFolder,
        }).replace(/\.[a-z0-9]+$/i, '.webp');

        await chrome.downloads.download({
          url: objectUrl,
          filename,
          conflictAction: 'uniquify',
          saveAs: false,
        });

        setStatusNotice({ type: 'success', text: `Đã lưu WebP: ${filename}` });
        setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
      } catch (err) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        setStatusNotice({ type: 'error', text: err.message || 'Không thể xuất file WebP.' });
      }
    },
    [settings.subFolder],
  );

  const shouldAutoGif = useCallback(
    (item) => {
      if (settings.autoConvertWebpToGif === false || !item?.url) return false;
      return item.quality === 'Sticker' || inferExtension(item.url, item.type) === 'webp';
    },
    [settings.autoConvertWebpToGif],
  );

  const downloadOne = useCallback(
    async (item) => {
      if (shouldAutoGif(item)) {
        await downloadAsGif(item);
        return;
      }

      // Kiểm tra MIME thực tế cho ảnh không có đuôi .webp rõ ràng trong URL (như TikTok ~tplv-obj.image)
      if (settings.autoConvertWebpToGif !== false && item?.type === 'image' && item?.url) {
        try {
          const gifBlob = await convertIfWebpUrl(item.url);
          if (gifBlob) {
            const objectUrl = URL.createObjectURL(gifBlob);
            const filename = buildDownloadPath({
              platform: item.platform,
              type: 'image',
              url: item.url,
              subFolder: settings.subFolder,
            }).replace(/\.[a-z0-9]+$/i, '.gif');

            await chrome.downloads.download({
              url: objectUrl,
              filename,
              conflictAction: 'uniquify',
              saveAs: false,
            });
            setStatusNotice({ type: 'success', text: `Đã lưu GIF: ${filename}` });
            setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
            return;
          }
        } catch {
          // Nếu fetch kiểm tra MIME bị CORS từ trang khác thì rơi về tải chuẩn qua Background
        }
      }

      setStatusNotice(null);
      try {
        await sendBgMessage(MSG_TYPES.DOWNLOAD_ONE, item);
        setStatusNotice({ type: 'success', text: 'Đã bắt đầu tải file xuống máy.' });
        await loadHistory();
      } catch (err) {
        setStatusNotice({ type: 'error', text: err.message });
      }
    },
    [downloadAsGif, loadHistory, settings.autoConvertWebpToGif, settings.subFolder, shouldAutoGif],
  );

  const downloadSelected = useCallback(async () => {
    const chosen = items.filter((item) => selectedUrls.includes(item.url));
    if (chosen.length === 0) return;

    setIsDownloading(true);
    setStatusNotice(null);
    try {
      const gifItems = chosen.filter((item) => shouldAutoGif(item));
      const normalItems = chosen.filter((item) => !shouldAutoGif(item));

      let okCount = 0;
      if (normalItems.length > 0) {
        const res = await sendBgMessage(MSG_TYPES.DOWNLOAD_BATCH, { items: normalItems });
        okCount += (res.results || []).filter((r) => r.ok).length;
      }
      for (const gifItem of gifItems) {
        await downloadAsGif(gifItem);
        okCount += 1;
      }

      const failCount = chosen.length - okCount;
      setStatusNotice({
        type: failCount > 0 ? 'error' : 'success',
        text:
          failCount > 0
            ? `Đã tải ${okCount}/${chosen.length} file (${failCount} file lỗi).`
            : `Đã tải thành công ${okCount} file.`,
      });
      setSelectedUrls([]);
      await loadHistory();
    } catch (err) {
      setStatusNotice({ type: 'error', text: err.message });
    } finally {
      setIsDownloading(false);
    }
  }, [downloadAsGif, items, loadHistory, selectedUrls, shouldAutoGif]);

  const updateSettings = useCallback(async (patch) => {
    const res = await sendBgMessage(MSG_TYPES.UPDATE_SETTINGS, patch);
    if (res.settings) {
      setSettings(res.settings);
    }
  }, []);

  const clearHistory = useCallback(async () => {
    await sendBgMessage(MSG_TYPES.CLEAR_HISTORY);
    setHistory([]);
  }, []);

  const toggleSelectUrl = useCallback((url) => {
    setSelectedUrls((prev) =>
      prev.includes(url) ? prev.filter((item) => item !== url) : [...prev, url],
    );
  }, []);

  const selectAllUrls = useCallback((targetItems) => {
    setSelectedUrls((prev) => {
      const targetList = targetItems.map((i) => i.url);
      const allSelected = targetList.length > 0 && targetList.every((u) => prev.includes(u));
      return allSelected ? [] : targetList;
    });
  }, []);

  const downloadViaHelper = useCallback(
    async (mode = 'mp3') => {
      if (!activeTab.url || !platform) return;
      setHelperBusyMode(mode);
      setStatusNotice({
        type: 'success',
        text: `Đang tải ${mode.toUpperCase()} qua yt-dlp, anh đợi chút nha...`,
      });
      try {
        const res = await sendBgMessage(MSG_TYPES.NATIVE_DOWNLOAD, {
          url: activeTab.url,
          tabId: activeTab.id,
          mode,
          platform: platform.id,
        });
        setStatusNotice({
          type: 'success',
          text: `Đã lưu xong: Downloads/${res.filename}`,
        });
        await loadHistory();
      } catch (err) {
        setStatusNotice({
          type: 'error',
          text: err.message || 'Không thể tải qua Native Host.',
        });
      } finally {
        setHelperBusyMode('');
      }
    },
    [activeTab.url, loadHistory, platform],
  );

  return {
    activeTab,
    platform,
    items,
    history,
    settings,
    selectedUrls,
    isScanning,
    isDownloading,
    helperOnline,
    helperBusyMode,
    extensionId,
    statusNotice,
    checkHelperStatus,
    downloadViaHelper,
    scanCurrentTab,
    downloadOne,
    downloadAsGif,
    downloadAsWebp,
    downloadSelected,
    updateSettings,
    clearHistory,
    toggleSelectUrl,
    selectAllUrls,
  };
}
