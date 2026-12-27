/**
 * Offscreen Document giúp Service Worker chuyển file local sang data: URL
 * để chrome.downloads.download() giữ đúng tên file, hiện trên Ctrl+J và không bị IDM bắt.
 */
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu file.'));
    reader.readAsDataURL(blob);
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'SV_OFFSCREEN_FETCH_BLOB') return false;

  (async () => {
    const res = await fetch(message.downloadUrl);
    if (!res.ok) {
      throw new Error(`Lỗi đọc file tạm (${res.status})`);
    }
    const rawBlob = await res.blob();
    const mime = message.downloadUrl.endsWith('.mp4') ? 'video/mp4' : 'audio/mpeg';
    const typedBlob = rawBlob.type === mime ? rawBlob : new Blob([rawBlob], { type: mime });
    const dataUrl = await blobToDataUrl(typedBlob);
    return { ok: true, blobUrl: dataUrl };
  })()
    .then(sendResponse)
    .catch((err) => sendResponse({ ok: false, error: err?.message || 'Lỗi chuyển đổi file tải xuống' }));

  return true;
});
