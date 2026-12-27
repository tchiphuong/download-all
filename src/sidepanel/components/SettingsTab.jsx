/**
 * Tab cài đặt hành vi nút tải nổi, thư mục lưu và danh sách mạng xã hội kích hoạt.
 */
import { Label, Switch } from '@heroui/react';
import { PLATFORMS } from '../../shared/constants.js';

export function SettingsTab({ settings, onUpdateSettings }) {
  const handleTogglePlatform = (platformId, isSelected) => {
    onUpdateSettings({
      enabledPlatforms: {
        ...settings.enabledPlatforms,
        [platformId]: isSelected,
      },
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <h3 className="text-xs font-semibold text-slate-800">Tùy chọn chung</h3>

        <div className="mt-3 flex flex-col gap-3">
          <Switch
            isSelected={Boolean(settings.showFloatingButton)}
            onChange={(isSelected) => onUpdateSettings({ showFloatingButton: isSelected })}
          >
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Switch.Content>
              <Label className="text-xs font-medium text-slate-700">
                Hiện nút tải trực tiếp trên bài viết
              </Label>
            </Switch.Content>
          </Switch>

          <Switch
            isSelected={settings.autoConvertWebpToGif !== false}
            onChange={(isSelected) => onUpdateSettings({ autoConvertWebpToGif: isSelected })}
          >
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Switch.Content>
              <Label className="text-xs font-medium text-slate-700">
                Tự động chuyển WebP / Sticker sang GIF
              </Label>
            </Switch.Content>
          </Switch>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sv-subfolder" className="text-xs font-medium text-slate-700">
              Thư mục con trong Downloads
            </label>
            <input
              id="sv-subfolder"
              type="text"
              value={settings.subFolder || ''}
              onChange={(e) => onUpdateSettings({ subFolder: e.target.value })}
              placeholder="SocialVault"
              className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <h3 className="text-xs font-semibold text-slate-800">Mạng xã hội đang bật</h3>
        <div className="mt-3 flex flex-col gap-2.5">
          {Object.values(PLATFORMS).map((pf) => (
            <Switch
              key={pf.id}
              isSelected={settings.enabledPlatforms?.[pf.id] !== false}
              onChange={(isSelected) => handleTogglePlatform(pf.id, isSelected)}
            >
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
              <Switch.Content>
                <Label className="text-xs font-medium text-slate-700">{pf.label}</Label>
              </Switch.Content>
            </Switch>
          ))}
        </div>
      </div>
    </div>
  );
}
