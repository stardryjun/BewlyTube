/**
 * 观看记录里点作者名进入频道（第四百四十三轮，仓库所有者：没有办法直接从历史记录里点开作者）。
 *
 * 观看记录用横排卡片（`.ytLockupMetadataViewModelHorizontal`），作者名只是一段纯文字、不是链接；
 * 原生其实给每条记录都配了可点的作者头像（数据在 lockupMetadataViewModel.image.decoratedAvatarViewModel，
 * 点击即进入该频道），但 YouTube 自己的样式把横排卡片的头像设成 display: none（实测规则
 * `.ytLockupMetadataViewModelHorizontal .ytLockupMetadataViewModelAvatar { display: none }`）。
 *
 * 这里在作者名上点击时，转交给这个隐藏的原生头像去点（实测隐藏状态下 click 同样跳转到频道），
 * 跳转由 YouTube 自己完成：不拼链接、不发请求。作者名的可点样式在 historyPage.scss。
 */
import { isNativeHandback } from '~/utils/main'

const CHANNEL_NAME = [
  'ytd-browse[page-subtype="history"] yt-lockup-view-model',
  '.ytContentMetadataViewModelMetadataRow:first-child',
  '> .ytContentMetadataViewModelMetadataText:first-child',
].join(' ')

export function setupHistoryChannelLink() {
  document.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || isNativeHandback())
      return
    const name = (e.target as Element | null)?.closest?.(CHANNEL_NAME)
    if (!name)
      return
    const avatar = name.closest('yt-lockup-view-model')?.querySelector<HTMLElement>('.ytLockupMetadataViewModelAvatar .ytSpecAvatarShapeTappable')
    if (!avatar)
      return
    // 卡片自身也监听点击（进入视频），抢在它之前处理并拦下
    e.preventDefault()
    e.stopImmediatePropagation()
    avatar.click()
  }, { capture: true })
}
