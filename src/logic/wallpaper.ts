/**
 * 壁纸（第五百二十九～五百三十一轮，docs/02 §6 第 44 条）。
 *
 * 本地上传的图片存在扩展存储的单独键 `wallpaperLocalImage` 里（data URL），不放进设置：
 * 设置每次改动都整份写回存储，带着一张图会很重；导出设置文件也不该夹带图片。
 * 第五百三十一轮取消分辨率压缩与 JPEG 重编码：清单已申请 `unlimitedStorage` 权限，
 * 直接通过 FileReader 原样保留图片分辨率与格式，仅限制单文件体积不超过 30MB，避免过大图卡顿内存。
 */

export const WALLPAPER_LOCAL_KEY = 'wallpaperLocalImage'

const MAX_WALLPAPER_BYTES = 30 * 1024 * 1024

export type WallpaperReadResult =
  | { ok: true, dataUrl: string }
  | { ok: false, reason: 'not_image' | 'too_large' }

/** 原样读取本地图片为 data URL，不做分辨率缩放与有损重编码 */
export async function readWallpaperFile(file: File): Promise<WallpaperReadResult> {
  if (!file.type.startsWith('image/'))
    return { ok: false, reason: 'not_image' }
  if (file.size > MAX_WALLPAPER_BYTES)
    return { ok: false, reason: 'too_large' }
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/'))
        resolve({ ok: true, dataUrl: reader.result })
      else
        resolve({ ok: false, reason: 'not_image' })
    }
    reader.onerror = () => resolve({ ok: false, reason: 'not_image' })
    reader.readAsDataURL(file)
  })
}

/** 只接受 http / https 链接；其它（javascript:、data: 等）一律当作没填 */
export function isWallpaperUrl(url: string): boolean {
  try {
    const u = new URL(url.trim())
    return u.protocol === 'https:' || u.protocol === 'http:'
  }
  catch {
    return false
  }
}
