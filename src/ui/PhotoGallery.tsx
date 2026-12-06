import type { PhotoRecord } from '../core/camera/photoStore';

export interface PhotoGalleryProps {
  photos: PhotoRecord[];
  onDownload: (photo: PhotoRecord) => void;
  onDelete: (id: string) => void;
}

/**
 * 本地相册：展示已拍照片，可下载到本机或删除。
 *
 * 照片按拍摄时间从早到晚排列，最后拍的在最下面。
 */
export function PhotoGallery({
  photos,
  onDownload,
  onDelete,
}: PhotoGalleryProps) {
  if (photos.length === 0) {
    return (
      <p className="text-xs text-white/35">还没有照片，做一个 OK 手势即可拍照</p>
    );
  }

  return (
    <ul className="grid grid-cols-3 gap-2">
      {photos.map((photo, index) => (
        <li key={photo.id} className="flex flex-col gap-1">
          <img
            src={photo.dataUrl}
            alt={`本地照片 ${index + 1}`}
            className="h-16 w-full rounded object-cover"
          />
          <div className="flex gap-1">
            <button
              type="button"
              aria-label={`下载 本地照片 ${index + 1}`}
              onClick={() => onDownload(photo)}
              className="flex-1 rounded border border-white/15 px-1 py-0.5 text-[10px] text-white/70 hover:border-pink-300/60"
            >
              下载
            </button>
            <button
              type="button"
              aria-label={`删除 本地照片 ${index + 1}`}
              onClick={() => onDelete(photo.id)}
              className="flex-1 rounded border border-white/15 px-1 py-0.5 text-[10px] text-white/50 hover:border-red-300/60 hover:text-red-200"
            >
              删除
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}