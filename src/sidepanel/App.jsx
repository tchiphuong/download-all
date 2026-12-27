/**
 * Giao diện chính của SocialVault Side Panel (tab bên phải Chrome).
 */
import { useMemo, useState } from 'react';
import { Button, Chip, Tabs } from '@heroui/react';
import { useSidePanelData } from '../hooks/useSidePanelData.js';
import { HistoryTab } from './components/HistoryTab.jsx';
import {
  DownloadIcon,
  MusicIcon,
  RefreshIcon,
  SpinnerIcon,
  VaultLogoIcon,
  VideoIcon,
} from './components/Icons.jsx';
import { MediaCard } from './components/MediaCard.jsx';
import { PreviewModal } from './components/PreviewModal.jsx';
import { SettingsTab } from './components/SettingsTab.jsx';

export function App() {
  const {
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
  } = useSidePanelData();

  const [mediaFilter, setMediaFilter] = useState('all');
  const [previewIndex, setPreviewIndex] = useState(-1);

  const filteredItems = useMemo(() => {
    if (mediaFilter === 'all') return items;
    return items.filter((item) => item.type === mediaFilter);
  }, [items, mediaFilter]);

  const allVisibleSelected =
    filteredItems.length > 0 && filteredItems.every((i) => selectedUrls.includes(i.url));

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Header cố định trên cùng */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white">
            <VaultLogoIcon className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-tight text-slate-900">SocialVault</h1>
            <div className="mt-0.5 flex items-center gap-1.5">
              <Chip size="sm" variant="soft" color={platform ? 'success' : 'default'}>
                {platform ? platform.label : 'Chưa mở MXH'}
              </Chip>
            </div>
          </div>
        </div>

        <Button
          size="sm"
          isIconOnly
          variant="secondary"
          aria-label="Quét lại trang"
          title="Quét lại trang"
          isDisabled={!platform || platform.useLocalHelper || isScanning}
          onPress={scanCurrentTab}
        >
          <RefreshIcon className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
        </Button>
      </header>

      {/* Thông báo trạng thái thao tác */}
      {statusNotice && (
        <div
          className={`mx-4 mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
            statusNotice.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-teal-200 bg-teal-50 text-teal-800'
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      {/* Điều hướng Tabs chính */}
      <main className="flex-1 px-4 py-3">
        <Tabs className="w-full">
          <Tabs.ListContainer>
            <Tabs.List aria-label="Điều hướng SocialVault" className="w-full">
              <Tabs.Tab id="media">
                Media ({items.length})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="history">
                Lịch sử ({history.length})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="settings">
                Cài đặt
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>

          <Tabs.Panel id="media" className="pt-3">
            {platform?.useLocalHelper ? (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {activeTab.title || platform.label}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">{activeTab.url}</p>
                  </div>
                  <Chip size="sm" variant="soft" color={helperOnline ? 'success' : 'danger'}>
                    {helperOnline ? 'Helper sẵn sàng' : 'Chưa bật Helper'}
                  </Chip>
                </div>

                {!helperOnline ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-medium">
                      Chạy lệnh dưới đây 1 lần duy nhất để cấp quyền Native Host (không chạy ngầm):
                    </p>
                    <code className="mt-1.5 block break-all rounded bg-amber-100/80 px-2 py-1.5 font-mono text-[11px]">
                      {`powershell -ExecutionPolicy Bypass -File "e:\\Coding\\download-all\\scripts\\install-native-host.ps1" -ExtensionId "${extensionId}"`}
                    </code>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onPress={() => {
                          const cmd = `powershell -ExecutionPolicy Bypass -File "e:\\Coding\\download-all\\scripts\\install-native-host.ps1" -ExtensionId "${extensionId}"`;
                          navigator.clipboard?.writeText(cmd);
                        }}
                      >
                        Copy lệnh cài
                      </Button>
                      <Button size="sm" variant="secondary" onPress={checkHelperStatus}>
                        Kiểm tra lại
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      isDisabled={Boolean(helperBusyMode)}
                      onPress={() => downloadViaHelper('mp3')}
                    >
                      {helperBusyMode === 'mp3' ? (
                        <SpinnerIcon className="w-3.5 h-3.5" />
                      ) : (
                        <MusicIcon className="w-3.5 h-3.5" />
                      )}
                      {helperBusyMode === 'mp3' ? 'Đang tải MP3...' : 'Tải MP3 (320kbps)'}
                    </Button>
                    {platform.id === 'youtube' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        isDisabled={Boolean(helperBusyMode)}
                        onPress={() => downloadViaHelper('mp4')}
                      >
                        {helperBusyMode === 'mp4' ? (
                          <SpinnerIcon className="w-3.5 h-3.5" />
                        ) : (
                          <VideoIcon className="w-3.5 h-3.5" />
                        )}
                        {helperBusyMode === 'mp4' ? 'Đang tải MP4...' : 'Tải Video MP4'}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Thanh lọc & tải hàng loạt */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'all', label: 'Tất cả' },
                      { id: 'image', label: 'Ảnh' },
                      { id: 'video', label: 'Video' },
                    ].map((opt) => (
                      <Button
                        key={opt.id}
                        size="sm"
                        variant={mediaFilter === opt.id ? 'primary' : 'tertiary'}
                        onPress={() => setMediaFilter(opt.id)}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>

                  {filteredItems.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onPress={() => selectAllUrls(filteredItems)}
                      >
                        {allVisibleSelected ? 'Bỏ chọn' : 'Chọn hết'}
                      </Button>
                      {selectedUrls.length > 0 && (
                        <Button
                          size="sm"
                          isDisabled={isDownloading}
                          onPress={downloadSelected}
                        >
                          <DownloadIcon className="w-3.5 h-3.5" />
                          Tải ({selectedUrls.length})
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {!platform ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      Mở một trang mạng xã hội hoặc nhạc để bắt đầu
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Hỗ trợ Facebook, Instagram, TikTok, Douyin, X, Threads, YouTube, Zing MP3, SoundCloud.
                    </p>
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center">
                    <p className="text-sm font-medium text-slate-700">Chưa bắt được ảnh/video nào</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Anh cuộn nhẹ trang hoặc bấm nút Quét trang ở góc trên để tìm media.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {filteredItems.map((item, idx) => (
                      <MediaCard
                        key={item.url}
                        item={item}
                        isSelected={selectedUrls.includes(item.url)}
                        onToggleSelect={toggleSelectUrl}
                        onDownload={downloadOne}
                        onPreview={() => setPreviewIndex(idx)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </Tabs.Panel>

          <Tabs.Panel id="history" className="pt-3">
            <HistoryTab history={history} onClearHistory={clearHistory} />
          </Tabs.Panel>

          <Tabs.Panel id="settings" className="pt-3">
            <SettingsTab settings={settings} onUpdateSettings={updateSettings} />
          </Tabs.Panel>
        </Tabs>
      </main>

      <PreviewModal
        items={filteredItems}
        activeIndex={previewIndex}
        onChangeIndex={setPreviewIndex}
        onClose={() => setPreviewIndex(-1)}
        onDownload={downloadOne}
        onDownloadGif={downloadAsGif}
        onDownloadWebp={downloadAsWebp}
      />
    </div>
  );
}
