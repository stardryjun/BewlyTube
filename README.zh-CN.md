<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/bewlytube-logo.svg">
    <img src=".github/bewlytube-logo-light.svg" width="390" alt="BewlyTube">
  </picture>
</h1>

<p align="center">给 YouTube 网页版做的 Bewly 风格美化扩展</p>

<p align="center">
  <a href="README.md">English</a> | 简体中文
</p>

<p align="center">
  <a href="#代码许可与品牌使用"><img alt="代码许可证" src="https://img.shields.io/github/license/stardryjun/BewlyTube?label=许可证"></a>
  <a href="package.json"><img alt="源码版本" src="https://img.shields.io/github/package-json/v/stardryjun/BewlyTube?label=版本"></a>
</p>

这是一个毛玻璃版 YouTube 浏览器页面美化插件，旨在提供不同于 YouTube 原生页面的选择。

BewlyTube 是独立维护的第三方扩展。安装前请阅读[免责声明](#免责声明)。

## 预览

<p align="center">
  <img src=".github/screenshots/01-home-dock.webp" alt="带悬浮 Dock 栏的首页界面" width="100%">
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src=".github/screenshots/02-watch-later.webp" alt="稍后观看毛玻璃播放列表页" width="100%">
      <br><sub><b>稍后观看</b> — 毛玻璃侧栏与列表视图</sub>
    </td>
    <td width="50%" align="center">
      <img src=".github/screenshots/03-history-timeline.webp" alt="观看记录时间线视图" width="100%">
      <br><sub><b>历史记录时间线</b> — 按天时间轴与悬浮操作栏</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src=".github/screenshots/04-theme-colors.webp" alt="10 组预设主题色 Dock 效果" width="100%">
      <br><sub><b>主题色切换</b> — 10 组预设色板与自定义取色</sub>
    </td>
    <td width="50%" align="center">
      <img src=".github/screenshots/05-theme-mask-transition.webp" alt="深浅色切换圆形遮罩动画" width="100%">
      <br><sub><b>深浅切换</b> — 从 Dock 按钮扩散的圆形遮罩过渡</sub>
    </td>
  </tr>
</table>

## 安装

**BewlyTube 暂未正式上架 Chrome 网上应用店（Chrome Web Store）。**

试用插件方式为：
1. 从 [Release](https://github.com/stardryjun/BewlyTube/releases/latest) 下载压缩包并解压。

2. 进入 chrome://extensions/ 或“管理扩展程序”。

3. 开启「开发者模式」，点击「加载已解压的扩展程序」。

4. 选择刚刚解压出的文件夹，刷新 YouTube 页面即可。

> [!CAUTION]
> 请勿删除或移动解压后的文件夹，浏览器需要从该目录加载扩展。
>
> 请下载 `BewlyTube-vX.X.X.zip`，而非 GitHub 自动生成的 `Source code`。

如需手动编译，需要 [Git](https://git-scm.com/) 和 [Bun](https://bun.sh/)：

```sh
git clone https://github.com/stardryjun/BewlyTube.git
cd BewlyTube
bun install --frozen-lockfile
bunx cross-env NODE_ENV=production bun run build:prepare
bunx cross-env NODE_ENV=production bun run build:js
bunx cross-env NODE_ENV=production bun run build:bg
```

1. 打开 `chrome://extensions/`
2. 开启「开发者模式」，点击「加载已解压的扩展程序」，选择项目里的 **`extension/`** 文件夹。
3. 打开 [YouTube](https://www.youtube.com/)。如果页面已经打开，刷新一次即可。

> [!IMPORTANT]
> YouTube 偶尔会改版。如果碰到按钮消失、页面排版错乱等情况，可以先到 **设置 → BewlyTube 页面 → 使用原版 YouTube 页面** 暂时回到原版界面，不需停用扩展。之后请将bug提交给我，提交详情可以参考[反馈与贡献](#反馈与贡献)。

## 隐私

设置、搜索历史和本地壁纸都存在你的浏览器里。搜索历史存在本地，为了显示搜索建议，**按回车前输入的文字会发送给 Google**。推荐字体和URL壁纸也需要联网加载。详情见[隐私政策](PRIVACY.md)。

## 致谢

特别感谢 [BewlyBewly](https://github.com/BewlyBewly/BewlyBewly) 和 [BewlyBewly! Ave Mujica](https://github.com/VentusUta/BewlyBewly-AveMujica) 的作者和贡献者制作、维护插件的稳定使用，我是该插件的忠实用户。

另外：

- [MingCute Icon](https://github.com/Richard9394/MingCute) 提供了界面图标。
- [vitesse-webext](https://github.com/antfu/vitesse-webext) 提供了浏览器扩展工程模板。
- [霞鹜文楷](https://github.com/lxgw/LxgwWenKai)、[Geist](https://github.com/vercel/geist-font) 和 [Newsreader](https://github.com/productiontype/Newsreader) 是设置中可选的推荐字体。

## 反馈与贡献

在 [GitHub Issues](https://github.com/stardryjun/BewlyTube/issues) 留言，也可直接点击扩展的「设置 → 关于 → 反馈问题」。请带上浏览器和扩展版本，告诉我在哪个页面、如何复现、切回原版后是否正常。注意保护账号隐私。

这个项目只做 YouTube 网页的外观和交互。视频下载、广告拦截、会员功能解锁和独立账号服务不在计划内，也不会改写推荐算法。之后会测试大部分的youtube插件的兼容性作为补充。

## 免责声明

BewlyTube 并非 BewlyBewly、BewlyBewly! Ave Mujica 或其他衍生项目团队的官方作品，与 YouTube 或 Google 也没有隶属或合作关系。文中提及的第三方名称和商标归各自权利人所有。

请以[本仓库的 Releases](https://github.com/stardryjun/BewlyTube/releases) 为准。其他网站或商店提供的同名扩展可能经过修改，维护者无法核实其内容。手动更新前，建议先导出设置并另存本地壁纸原图。

BewlyTube 依赖 YouTube 的网页结构。YouTube 改版或其他扩展同时修改页面时，部分功能可能失效。本软件按现状提供，不保证在所有环境下都能正常运行。在适用法律允许的范围内，作者和贡献者不对因使用或无法使用本软件而造成的损失承担责任。

## 代码许可与品牌使用

采用 GNU AGPL-3.0 协议，完整条款见 [LICENSE](LICENSE)。上游署名、第三方素材与依赖许可声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，相关权利归各自权利人所有。

**本项目不授权第三方将 BewlyTube 名称、Logo、字标或其他品牌标识用于商业用途。**

1. 本作品的所有副本或修改版本，均须保留显著的版权声明及对原始来源的作者署名。

2. 若分发本软件的修改版本，必须对软件名称进行可区分的修改（例如添加“-Modified”后缀），以明确标示其已被修改的状态。

3. 未经版权持有者事先书面同意，不得使用原作者的项目名称或相关材料，来为基于本软件衍生的产品进行背书或推广。
