# 第三方许可与上游署名声明

本文件记录 BewlyTube 的版权与附加条款、上游项目署名、第三方素材与商标归属，以及主要开源依赖的许可信息。

---

## 一、本项目许可与附加条款

BewlyTube 源代码采用 **GNU Affero General Public License v3.0（AGPL-3.0）** 发布，完整许可正文见仓库根目录 [LICENSE](LICENSE)。

依据 GNU AGPL-3.0 第 7 条（Additional Terms），本项目声明以下附加条款与商标/品牌保留：

1. **保留版权与来源署名（Section 7(b)）**：本作品的所有副本或修改版本，均须保留显著的版权声明及对原始来源的作者署名。
2. **修改版本名称区分（Section 7(c)）**：若分发本软件的修改版本，必须对软件名称进行可区分的修改（例如添加 `-Modified` 后缀），以明确标示其已被修改的状态。
3. **禁止未经授权背书或推广（Section 7(d)）**：未经版权持有者事先书面同意，不得使用原作者的项目名称或相关材料，为基于本软件衍生的产品进行背书或推广。
4. **品牌标识权利保留（Section 7(e)）**：本项目不授权第三方将 BewlyTube 名称、Logo、字标或其他品牌标识（包括 `assets/icon-*.png`、`src/assets/brand/*`、`.github/bewlytube-logo-light.svg`）用于商业用途。

---

## 二、上游项目署名（Upstream Attribution）

BewlyTube 是面向 YouTube 网页版独立维护的第三方扩展，不是下列任何上游项目的官方作品，也不代表其背书或合作关系。

### 1. BewlyBewly! Ave Mujica

- **项目地址**：<https://github.com/VentusUta/BewlyBewly-AveMujica>
- **许可证**：GNU AGPL-3.0（含 Section 7 附加条款）
- **使用说明**：BewlyTube 的视觉风格、交互语言及早期样式/组件结构参考并衍生自该项目。自重构成 YouTube 全站原生外壳接管架构后，面向 YouTube 的业务逻辑与页面适配均为独立实现。
- **合规说明**：依照其 AGPL-3.0 及 Section 7 条款，本项目延续 AGPL-3.0 许可、保留上述来源署名、采用可区分的独立名称 `BewlyTube`，并明确声明非上游官方作品。

### 2. BewlyBewly

- **项目地址**：<https://github.com/BewlyBewly/BewlyBewly>
- **版权声明**：Copyright (c) hakadao and BewlyBewly contributors
- **许可证**：MIT License（许可正文见文末附录）
- **使用说明**：`BewlyBewly! Ave Mujica` 的上游原项目，Bewly 风格界面体系的开创者。

### 3. vitesse-webext

- **项目地址**：<https://github.com/antfu-collective/vitesse-webext>（原 `antfu/vitesse-webext`）
- **版权声明**：Copyright (c) 2021-present Anthony Fu
- **许可证**：MIT License（许可正文见文末附录）
- **使用说明**：本项目的浏览器扩展构建与工程脚手架结构（包括 `scripts/prepare.ts`、`scripts/manifest.ts`、`scripts/utils.ts`、`vite.config.content.ts`、`tsup.config.ts` 等）基于该模板演变而来。

---

## 三、第三方素材与商标声明

### 1. MingCute Icon

- **项目地址**：<https://github.com/Richard9394/MingCute>
- **作者 / 版权**：MingCute Design (Richard9394)
- **许可证**：Apache License 2.0（<https://www.apache.org/licenses/LICENSE-2.0>）
- **使用与修改说明（依据 Apache-2.0 第 4(b) 条）**：
  - 界面组件通过 `@iconify/json`（UnoCSS `i-mingcute:*`）使用 MingCute 图标集。
  - `scripts/gen-native-icons.ts` 从 `@iconify/json` 中提取部分 MingCute SVG 路径，并进行了子路径拆分、画布缩放与平移变换，生成 `src/styles/adaptedStyles/nativeIcons.scss` 与 `src/contentScripts/nativeIconParts.ts` 中用于适配 YouTube 原生图标与交互动画的矢量图形。

### 2. 推荐开源字体（按需在线加载，未打包分发）

本仓库与扩展构建产物**不包含**以下字体文件。仅当用户在设置中选择对应推荐字体且本机未安装时，由浏览器按需从 Google Fonts 加载：

- **LXGW WenKai（霞鹜文楷）**：<https://github.com/lxgw/LxgwWenKai> — SIL Open Font License 1.1（SIL OFL 1.1）
- **Geist / Geist Pixel**：<https://github.com/vercel/geist-font> — SIL Open Font License 1.1（SIL OFL 1.1）
- **Newsreader**：<https://github.com/productiontype/Newsreader> — SIL Open Font License 1.1（SIL OFL 1.1）

### 3. YouTube 名称与商标素材

- **涉及文件**：`src/assets/third-party/youtube-logo.svg`
- **权利归属**：YouTube 名称及标志为 Google LLC 的注册商标，所有权利归 Google LLC 所有。
- **许可排除声明**：该 SVG 商标素材**不属于**本项目的 GNU AGPL-3.0 开源许可授权范围，仅在扩展设置的可选搜索页标识中用于指代 YouTube 服务本身，不表示本项目与 YouTube 或 Google 存在任何隶属、赞助或背书关系。

---

## 四、主要开源依赖许可汇总

以下列出 `package.json` 中的直接依赖及其声明的许可证（完整依赖树及对应 LICENSE 文件见各 npm 包元数据）：

### 运行时打包进入扩展产物的核心依赖

| 包名 | 许可证 | 源码 / 主页 |
|---|---|---|
| `vue` | MIT | <https://github.com/vuejs/core> |
| `pinia` | MIT | <https://github.com/vuejs/pinia> |
| `vue-i18n` | MIT | <https://github.com/intlify/vue-i18n-next> |
| `@vueuse/core` | MIT | <https://github.com/vueuse/vueuse> |
| `webext-bridge` | MIT | <https://github.com/antfu/webext-bridge> |
| `webextension-polyfill` | **MPL-2.0** | <https://github.com/mozilla/webextension-polyfill> |

> 关于 `webextension-polyfill`（Mozilla Public License 2.0）：本项目未修改该库源码，按原样通过构建工具打包引用；依据 MPL-2.0 第 3.2 条，其完整源码可从上述官方仓库获取，且可与 GNU AGPL-3.0 项目组合分发。

### 构建、开发与测试期直接依赖

| 许可证 | 对应直接依赖 |
|---|---|
| **MIT** | `@antfu/eslint-config`、`@iconify/json`、`@intlify/unplugin-vue-i18n`、`@rollup/plugin-replace`、`@types/fs-extra`、`@types/js-yaml`、`@types/node`、`@types/webextension-polyfill`、`@unocss/preset-attributify`、`@vitejs/plugin-vue`、`@vue/compiler-sfc`、`@vue/language-core`、`chokidar`、`concurrently`、`cross-env`、`eslint`、`eslint-plugin-format`、`eslint-plugin-simple-import-sort`、`fs-extra`、`js-yaml`、`jsdom`、`kolorist`、`lint-staged`、`postcss`、`postcss-selector-parser`、`sass`、`simple-git-hooks`、`tsup`、`unocss`、`unplugin-auto-import`、`vite`、`vitest`、`vue-tsc` |
| **Apache-2.0** | `typescript` |
| **BSD-2-Clause** | `terser` |
| **ISC** | `knip`、`rimraf` |
| **MPL-2.0** | `web-ext` |
| **GPL-3.0** | `@ffflorian/jszip-cli`（仅用于本地打包脚本，不进入扩展运行时产物） |

---

## 附录：MIT License 原文

适用于上述标注为 MIT License 的上游项目与组件（如 BewlyBewly、vitesse-webext 等）：

```text
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
