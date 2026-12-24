import fs from 'node:fs/promises'
import process from 'node:process'

/**
 * 自动化扩展重载与实时验证脚本
 *
 * 机制原理：
 * 1. 触发本机已安装的 Extensions Reloader 扩展（访问 http://reload.extensions/），
 *    自动静默热重载所有处于开发模式（unpacked）的扩展（包括 BewlyTube）；
 * 2. 通过 Chrome Remote Debugging 端口 (9222) 找到 YouTube 页面并刷新；
 * 3. 如带 --screenshot 参数，可进行 CDP 截图验证，验证完成后请务必删除临时截图。
 */

async function reloadExtensions() {
  const cdpPort = process.env.CDP_PORT || '9222'
  console.log('🔄 正在通知 Extensions Reloader 热重载扩展...')

  try {
    const extPage = await fetch(`http://127.0.0.1:${cdpPort}/json/new?http://reload.extensions/`, { method: 'PUT' }).then(r => r.json())
    // 延迟 500ms 后关闭 reload 临时 tab
    setTimeout(() => {
      if (extPage?.id)
        fetch(`http://127.0.0.1:${cdpPort}/json/close/${extPage.id}`).catch(() => {})
    }, 600)
  }
  catch (e: any) {
    console.warn('⚠️ 访问 http://reload.extensions/ 失败:', e.message)
  }

  // 若当前打开了 chrome://extensions/ 标签页，触发原生重载按钮双重确保
  try {
    const targets = await fetch(`http://127.0.0.1:${cdpPort}/json`).then(r => r.json())
    const extManagerTab = targets.find((t: any) => t.url && t.url.includes('chrome://extensions') && t.type === 'page')
    if (extManagerTab) {
      const ws = new WebSocket(extManagerTab.webSocketDebuggerUrl)
      await new Promise(r => ws.onopen = r)
      ws.send(JSON.stringify({
        id: 999,
        method: 'Runtime.evaluate',
        params: {
          expression: `(() => {
            const manager = document.querySelector("extensions-manager");
            const items = manager?.shadowRoot?.querySelector("extensions-item-list")?.shadowRoot?.querySelectorAll("extensions-item");
            if (items) {
              for (const item of items) {
                if (item.id === "eiijbghnhdghkppngkkngcjpccaabfal") {
                  item.shadowRoot?.querySelector("#dev-reload-button")?.click();
                }
              }
            }
          })()`,
        },
      }))
      await new Promise(r => setTimeout(r, 200))
      ws.close()
    }
  }
  catch {}

  // 缓冲等待扩展后台 ServiceWorker 重载完毕
  await new Promise(r => setTimeout(r, 1200))

  try {
    const res = await fetch(`http://127.0.0.1:${cdpPort}/json`)
    const targets = await res.json()
    const yt = targets.find((t: any) => t.url && t.url.includes('youtube.com') && t.type === 'page')

    if (!yt) {
      console.log('ℹ️ 未检测到运行中的 YouTube 标签页。')
      return
    }

    console.log(`🌐 正在刷新 YouTube 标签页 (${yt.id})...`)
    const ws = new WebSocket(yt.webSocketDebuggerUrl)
    await new Promise(resolve => ws.onopen = resolve)

    let id = 1
    function send(method: string, params: any = {}) {
      return new Promise<any>((resolve) => {
        const msgId = id++
        const handler = (event: any) => {
          const data = JSON.parse(event.data)
          if (data.id === msgId) {
            ws.removeEventListener('message', handler)
            resolve(data.result)
          }
        }
        ws.addEventListener('message', handler)
        ws.send(JSON.stringify({ id: msgId, method, params }))
      })
    }

    await send('Page.reload', { ignoreCache: true })
    console.log('✅ YouTube 页面已自动刷新完成！新版 BewlyTube 已挂载生效。')

    if (process.argv.includes('--screenshot')) {
      await new Promise(r => setTimeout(r, 2000))
      const screenshot = await send('Page.captureScreenshot', { format: 'png' })
      const tmpPath = '/tmp/yt_verify.png'
      await fs.writeFile(tmpPath, screenshot.data, 'base64')
      console.log(`📸 验证截图已保存至 ${tmpPath}（请在验证后及时删除）`)
    }

    ws.close()
  }
  catch (err: any) {
    console.error('❌ 自动化通信失败:', err.message)
  }
}

reloadExtensions()
