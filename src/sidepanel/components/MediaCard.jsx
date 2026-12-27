/**
 * Thẻ hiển thị một ảnh hoặc video bắt được trên trang trong Side Panel.
 */
import { useState } from 'react';
import { Button, Chip } from '@heroui/react';
import { CheckIcon, DownloadIcon, ImageIcon, MusicIcon, SpinnerIcon, VideoIcon } from './Icons.jsx';

export function MediaCard({ item, isSelected, onToggleSelect, onDownload, onPreview }) {
  const [isBusy, setIsBusy] = useState(false);
  const isVideo = item.type === 'video';
  const isAudio = item.type === 'audio';
  const badgeLabel = isVideo ? 'Video' : isAudio ? 'Nhạc' : 'Ảnh';

  const handleDownload = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await onDownload(item);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-xl border bg-white transition-colors ${
        isSelected ? 'border-teal-600 ring-2 ring-teal-600/20' : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onPreview(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPreview(item);
          }
        }}
        className="relative aspect-square w-full cursor-pointer overflow-hidden bg-slate-100 focus:outline-none"
        title="Bấm để xem trước"
      >
        {item.thumbnail ? (
          <img
            src={item.thumbnail}
            alt={item.author || 'Media preview'}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
            {isVideo ? (
              <VideoIcon className="w-7 h-7" />
            ) : isAudio ? (
              <MusicIcon className="w-7 h-7" />
            ) : (
              <ImageIcon className="w-7 h-7" />
            )}
            <span className="text-[11px] font-medium">
              {isVideo ? 'Video stream' : isAudio ? 'Nhạc' : 'Hình ảnh'}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(item.url);
          }}
          aria-label="Chọn media này"
          className={`absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-md border transition-colors ${
            isSelected
              ? 'border-teal-600 bg-teal-600 text-white'
              : 'border-white/60 bg-slate-900/50 text-transparent hover:border-white'
          }`}
        >
          <CheckIcon className="w-3.5 h-3.5" />
        </button>

        <div className="pointer-events-none absolute top-2 right-2">
          <Chip size="sm" variant="soft" color={isVideo || isAudio ? 'accent' : 'default'}>
            {badgeLabel}
          </Chip>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
        <button
          type="button"
          onClick={() => onPreview(item)}
          className="min-w-0 flex-1 text-left"
          title="Bấm để xem trước"
        >
          <p className="truncate text-xs font-medium text-slate-800 hover:text-teal-700">
            {item.title || (item.author ? `@${item.author}` : item.quality || 'Media gốc')}
          </p>
          <p className="truncate text-[11px] text-slate-400">{item.platform}</p>
        </button>

        <Button
          size="sm"
          isIconOnly
          variant="secondary"
          aria-label="Tải xuống"
          isDisabled={isBusy}
          onPress={handleDownload}
        >
          {isBusy ? <SpinnerIcon className="w-3.5 h-3.5" /> : <DownloadIcon className="w-3.5 h-3.5" />}
        </Button>
      </div>
    </div>
  );
}
