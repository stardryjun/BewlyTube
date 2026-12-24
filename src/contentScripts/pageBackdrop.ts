/**
 * 页面背景：主题色渐变与壁纸（第五百二十九轮，docs/02 §6 第 44 条）。样式见 adaptedStyles/pageBackdrop.scss。
 *
 * 只负责把设置翻译成 <html> 上的类与变量：
 * - `bwt-page-backdrop`：开了页面渐变或有可用壁纸时挂上，原生 ytd-app / body 底色改透明；
 * - `bwt-theme-gradient-bg` / `bwt-wallpaper`：各自那一层；
 * - `--bwt-wallpaper-image`、`--bwt-wallpaper-blur`、`--bwt-homepage-bg-mask-opacity`。
 * 类只在外壳生效时匹配样式（选择器带 `:not(.bewlytube-original)`），切回原版页面不用另外撤。
 *
 * 本地图片是 data URL（可能上 MB），不直接写进 style 属性：转成 blob 链接再引用，换图时释放旧链接。
 */

import { isWallpaperUrl } from '~/logic/wallpaper'

interface PageBackdropOptions {
  gradient: boolean
  mode: 'none' | 'url' | 'local'
  url: string
  localImage: string
  maskOpacity: number
  blur: number
}

let blobUrl = ''
let blobSource = ''

async function localImageUrl(dataUrl: string): Promise<string> {
  if (dataUrl === blobSource)
    return blobUrl
  if (blobUrl)
    URL.revokeObjectURL(blobUrl)
  blobUrl = ''
  blobSource = dataUrl
  if (!dataUrl)
    return ''
  const blob = await (await fetch(dataUrl)).blob()
  // 等待期间又换了图：这次的结果作废
  if (blobSource !== dataUrl)
    return blobUrl
  blobUrl = URL.createObjectURL(blob)
  return blobUrl
}

export async function syncPageBackdrop(opts: PageBackdropOptions) {
  let image = ''
  if (opts.mode === 'url' && isWallpaperUrl(opts.url))
    image = opts.url.trim()
  else if (opts.mode === 'local' && opts.localImage)
    image = await localImageUrl(opts.localImage)
  if (opts.mode !== 'local')
    void localImageUrl('')

  const root = document.documentElement
  const hasWallpaper = image !== ''
  root.classList.toggle('bwt-page-backdrop', opts.gradient || hasWallpaper)
  root.classList.toggle('bwt-theme-gradient-bg', opts.gradient)
  root.classList.toggle('bwt-wallpaper', hasWallpaper)
  if (hasWallpaper) {
    root.style.setProperty('--bwt-wallpaper-image', `url(${JSON.stringify(image)})`)
    root.style.setProperty('--bwt-wallpaper-blur', `${Math.min(Math.max(opts.blur, 0), 40)}px`)
    root.style.setProperty('--bwt-homepage-bg-mask-opacity', `${Math.min(Math.max(opts.maskOpacity, 0), 100)}%`)
  }
  else {
    root.style.removeProperty('--bwt-wallpaper-image')
    root.style.removeProperty('--bwt-wallpaper-blur')
    root.style.removeProperty('--bwt-homepage-bg-mask-opacity')
  }
}
