/**
 * Tab hiển thị lịch sử các file đã tải xuống.
 */
import { Button, Chip } from '@heroui/react';
import { ImageIcon, TrashIcon, VideoIcon } from './Icons.jsx';

function formatTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

export function HistoryTab({ history, onClearHistory }) {
  if (!history || history.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center">
        <p className="text-sm font-medium text-slate-700">Chưa có lịch sử tải xuống</p>
        <p className="mt-1 text-xs text-slate-500">
          Các ảnh và video anh tải về sẽ được lưu lại tại đây để tiện tra cứu.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">
          Gần nhất ({history.length} mục)
        </span>
        <Button size="sm" variant="ghost" onPress={onClearHistory}>
          <TrashIcon className="w-3.5 h-3.5" />
          Xóa lịch sử
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        {history.map((entry) => (
          <div
            key={entry.id}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              {entry.type === 'video' ? (
                <VideoIcon className="w-4 h-4" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-slate-800" title={entry.filename}>
                {entry.filename}
              </p>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                <span>{formatTime(entry.createdAt)}</span>
                <Chip size="sm" variant="soft">
                  {entry.platform}
                </Chip>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
