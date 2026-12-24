# BewlyTube 隐私政策 / Privacy Policy

更新于 2026-12-21 · [English](#english)

BewlyTube 在 `www.youtube.com` 上调整网页外观和交互。开发者不运营接收扩展使用数据的服务器，不出售用户数据，也不将其用于广告或行为分析。

## 哪些信息留在浏览器里？

- 为显示顶栏、通知和账号菜单，扩展在当前标签页读取 YouTube 页面已有的信息，例如头像、频道名称、通知数量和主题。扩展无需单独登录，不把这些信息发送给开发者。
- 扩展使用浏览器的本地扩展存储保存设置、搜索历史和本地壁纸。`storage` 用于读写这些数据，`unlimitedStorage` 用于容纳较大的壁纸图片。
- 可以在搜索浮层清空本地搜索历史。这不会清除 Google 或 YouTube 账号中的记录。卸载扩展会移除该扩展的本地存储。
- 导出设置时，浏览器会保存一份 JSON 文件。它不含搜索历史或本地壁纸原图，但可能包含网络壁纸地址。请在分享前检查内容；卸载扩展不会删除已导出的文件。

## 哪些操作会发出网络请求？

| 操作 | 接收方与用途 |
| --- | --- |
| 在扩展搜索框输入文字 | 为显示搜索建议，浏览器会在提交前将输入内容发送至 Google（`suggestqueries.google.com`）。即使最后没有搜索，也可能已发送部分输入。清空历史不会撤回请求。 |
| 提交搜索、观看视频或操作账号 | 由 YouTube 原生服务处理。扩展对 `www.youtube.com` 的访问用于显示和操作网页，对搜索建议域名的访问用于获取补全结果。 |
| 选择需要在线加载的推荐字体 | 本机缺少相应字体时，浏览器从 Google Fonts 获取样式和字体文件（`fonts.googleapis.com`、`fonts.gstatic.com`）。 |
| 使用网络壁纸 | 浏览器向所填地址请求图片。若不希望访问图片服务器，可选择本地壁纸。 |

服务提供方可收到 IP 地址等常规请求信息。Google 和 YouTube 的处理方式见 [Google 隐私政策](https://policies.google.com/privacy)，其他图片服务适用各自的政策。

## 联系与更新

本政策的更新将发布在本页。一般问题可通过 [GitHub Issues](https://github.com/stardryjun/BewlyTube/issues) 联系维护者。反馈是公开的，请勿附上私人账号信息、未遮挡的截图或完整设置备份。

## English

Last updated: 2026-12-21

BewlyTube customizes the interface on `www.youtube.com`. The developer runs no server to receive extension usage data, does not sell user data and does not use it for advertising or behavioral analytics.

### In your browser

- To display the top bar, notifications and account menu, BewlyTube reads information already on the current YouTube page, such as your avatar, channel name, notification count and theme. It requires no separate sign-in and does not send this information to the developer.
- The extension uses `storage` to save settings, search history and local wallpapers in your browser. `unlimitedStorage` accommodates large wallpaper images.
- Clearing history in the search panel removes local entries, not your Google or YouTube account history. Uninstalling removes the extension's local storage.
- Exported JSON files exclude search history and local wallpaper images but may contain remote wallpaper URLs. Review files before sharing. Uninstalling does not delete exported files.

### Network requests

- **Search suggestions:** As you type, your browser sends text to Google at `suggestqueries.google.com` for autocomplete. Partial queries may be sent even if you never submit a search. Clearing local history cannot undo these requests.
- **YouTube:** Access to `www.youtube.com` lets the extension display and operate the interface. YouTube handles submitted searches, playback and account actions.
- **Fonts:** If a selected recommended font is missing locally, your browser may request styles and font files from `fonts.googleapis.com` and `fonts.gstatic.com`.
- **Remote wallpapers:** Your browser retrieves the image from the URL you specify. Choose a local image to avoid this request.

Providers can receive ordinary request information such as your IP address. See [Google's Privacy Policy](https://policies.google.com/privacy) for Google and YouTube. Image hosts have their own policies.

Updates will appear on this page. For general questions, contact the maintainer through [GitHub Issues](https://github.com/stardryjun/BewlyTube/issues). Issues are public. Do not post private account details, unredacted screenshots or full backups.
