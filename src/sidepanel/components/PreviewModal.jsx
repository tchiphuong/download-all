/**
 * Modal xem trước hình ảnh hoặc phát thử video ngay trong Side Panel.
 * Tự động preload ảnh kế tiếp/trước đó để chuyển ảnh tức thì.
 */
import { useEffect, useState } from 'react';
import { Button, Chip } from '@heroui/react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
  SpinnerIcon,
} from './Icons.jsx';

export function PreviewModal({
  items,
  activeIndex,
  onChangeIndex,
  onClose,
  onDownload,
  onDownloadGif,
  onDownloadWebp,
}) {
  const [busyAction, setBusyAction] = useState('');
  const item = activeIndex >= 0 && activeIndex < items.length ? items[activeIndex] : null;
  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex >= 0 && activeIndex < items.length - 1;

  const runAction = async (key, fn) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction('');
    }
  };

  // Hỗ trợ phím Esc, mũi tên Trái/Phải
  useEffect(() => {
    if (!item) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onChangeIndex(activeIndex - 1);
      if (e.key === 'ArrowRight' && hasNext) onChangeIndex(activeIndex + 1);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, hasNext, hasPrev, item, onChangeIndex, onClose]);

  // Preload ảnh trước và sau để lướt xem tức thì
  useEffect(() => {
    if (!item) return;
    const neighbors = [items[activeIndex - 1], items[activeIndex + 1]].filter(
      (n) => n && n.type === 'image' && n.url,
    );
    for (const neighbor of neighbors) {
      const img = new Image();
      img.src = neighbor.url;
    }
  }, [activeIndex, item, items]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước media"
      onClick={onClose}
    >
      {/* Thanh trên cùng */}
      <div
        className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Chip size="sm" variant="soft" color={item.type === 'video' || item.type === 'audio' ? 'accent' : 'default'}>
            {item.type === 'video' ? 'Video' : item.type === 'audio' ? 'Nhạc' : 'Ảnh'}
          </Chip>
          <span className="truncate text-xs font-medium text-slate-200">
            {item.title || (item.author ? `@${item.author}` : item.platform)} ({activeIndex + 1}/{items.length})
          </span>
        </div>

        <Button
          size="sm"
          isIconOnly
          variant="ghost"
          aria-label="Đóng xem trước"
          className="text-white hover:bg-white/15"
          onPress={onClose}
        >
          <CloseIcon className="w-4 h-4" />
        </Button>
      </div>

      {/* Vùng hiển thị ảnh/video */}
      <div
        className="flex flex-1 items-center justify-center overflow-hidden p-3"
        onClick={(e) => e.stopPropagation()}
      >
        {item.type === 'video' ? (
          <video
            key={item.url}
            src={item.url}
            poster={item.thumbnail || undefined}
            controls
            autoPlay
            loop
            playsInline
            className="max-h-full w-full rounded-lg bg-black object-contain"
          />
        ) : item.type === 'audio' ? (
          <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-xl bg-slate-900/90 p-4 text-white">
            {item.thumbnail && (
              <img
                src={item.thumbnail}
                alt={item.title || 'Album cover'}
                className="h-44 w-44 rounded-lg object-cover shadow-lg"
              />
            )}
            <div className="w-full text-center">
              <p className="truncate text-sm font-semibold">{item.title || 'Bản nhạc'}</p>
              {item.author && <p className="mt-0.5 truncate text-xs text-slate-400">{item.author}</p>}
            </div>
            <audio key={item.url} src={item.url} controls autoPlay className="w-full" />
          </div>
        ) : (
          <img
            key={item.url}
            src={item.url}
            alt={item.author || 'Xem trước ảnh'}
            className="max-h-full max-w-full rounded-lg object-contain"
          />
        )}
      </div>

      {/* Thanh điều khiển dưới */}
      <div
        className="flex items-center justify-between gap-2 border-t border-white/10 px-3 py-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            isIconOnly
            variant="secondary"
            aria-label="Media trước"
            isDisabled={!hasPrev}
            onPress={() => onChangeIndex(activeIndex - 1)}
          >
            <ChevronLeftIcon className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            isIconOnly
            variant="secondary"
            aria-label="Media kế tiếp"
            isDisabled={!hasNext}
            onPress={() => onChangeIndex(activeIndex + 1)}
          >
            <ChevronRightIcon className="w-4 h-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          {item.type === 'image' && (
            <Button
              size="sm"
              variant="secondary"
              isDisabled={Boolean(busyAction)}
              onPress={() => runAction('webp', () => onDownloadWebp(item))}
            >
              {busyAction === 'webp' && <SpinnerIcon className="w-3.5 h-3.5" />}
              {busyAction === 'webp' ? 'Đang xuất...' : 'WebP'}
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            isDisabled={Boolean(busyAction)}
            onPress={() => runAction('gif', () => onDownloadGif(item))}
          >
            {busyAction === 'gif' && <SpinnerIcon className="w-3.5 h-3.5" />}
            {busyAction === 'gif' ? 'Đang xuất...' : 'GIF'}
          </Button>
          <Button
            size="sm"
            isDisabled={Boolean(busyAction)}
            onPress={() => runAction('raw', () => onDownload(item))}
          >
            {busyAction === 'raw' ? (
              <SpinnerIcon className="w-3.5 h-3.5" />
            ) : (
              <DownloadIcon className="w-3.5 h-3.5" />
            )}
            {busyAction === 'raw' ? 'Đang tải...' : 'Tải gốc'}
          </Button>
        </div>
      </div>
    </div>
  );
}
