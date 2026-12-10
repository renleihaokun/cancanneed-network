# 附录：纯前端仿 iOS 液态玻璃方案 · 分项明细与全量数据

> 本文件由 `LIQUID_GLASS_SURVEY.md` 的调研过程产出，合并了 4 份分项明细与全量数据表。
> 采集日期 **2026-10-15**。star/license/最后提交取自 GitHub Search API；npm 版本/许可证/依赖/体积取自 registry.npmjs.org，周下载量取自 api.npmjs.org（区间 2026-10-06 ~ 2026-10-12）。
> 未取得的字段一律标「未核实」，未做推测填充。

## 目录

- **附录 A** Chromium `backdrop-filter: url()` 真折射路线清单
- **附录 B** 跨浏览器（克隆副本 / WebGL·WebGPU / 快照）60 条实现明细
- **附录 C** 在线 Demo / 生成器 / 权威文章 / Web 规范现状
- **附录 D** 组件生态 / 纯 CSS glassmorphism / 原生·跨端参照
- **附录 E** 全量数据表（GitHub 仓库 87 条 / npm 包 288 条）
- **附录 F** R1 路线原始分组调研报告（74 个项目，A·B·C·D 四组）

---

## 附录 A Chromium `backdrop-filter: url()` 真折射路线清单

> 数据来源：GitHub Search API / `api.github.com/repos/*`（star、license、pushed_at）、`registry.npmjs.org`（版本、许可证、依赖数、解包体积）、`api.npmjs.org`（周下载量，区间 2026-10-06 ~ 2026-10-12）、`raw.githubusercontent.com`（README 与**源码原文**）。采集日 **2026-10-15**。
> 标「未核实」的字段表示未取得可信来源，**未做任何推测填充**。

### A.0 三条关键修正（附行号级源码证据）

这一路线在二手综述里被大面积误述，以下三条均已由**直接拉取源码**验证：

#### 修正 1：`rdev/liquid-glass-react`（6,399★ / 周下载 32,552，全路线第一）**不属于本路线**

```tsx
// https://raw.githubusercontent.com/rdev/liquid-glass-react/master/src/index.tsx
L180  const isFirefox = navigator.userAgent.toLowerCase().includes("firefox")
L191  filter: isFirefox ? null : `url(#${filterId})`,          // ← url() 写在 filter 上
L192  backdropFilter: `blur(${...}px) saturate(${saturation}%)`, // ← backdrop 只有 blur
```

`url()` 挂在**普通 `filter`** 上（作用于内部的 `<span class="glass__warp">` 折射层），`backdrop-filter` 只承担模糊与饱和。因此它属于 **R2 路线**，不是 R1；且代码里**显式对 Firefox 关闭了该 filter**（`isFirefox ? null`）。`lucasromerodb/liquid-glass-effect-macos`（826★）同理：`.liquidGlass-effect { backdrop-filter: blur(3px); filter: url(#glass-distortion); }`。

> ⚠️ 结论：**把 `url()` 真正写进 `backdrop-filter` 的参考实现是 `shuding/liquid-glass`**，已核实其 L70：
> `backdrop-filter: url(#${this.id}_filter) blur(0.25px) contrast(1.2) brightness(1.05) saturate(1.1);`
> **不要把 rdev 的写法当成 `backdrop-filter: url()` 的样例照抄。**

#### 修正 2：Chromium 的 backdrop 路径**读不到 `feImage` 位图**

独立项目 `vantezzen/cupertinocn` 在其 README 中明确记录：

> "Chromium bends the live backdrop. **Its backdrop filter cannot read an image map**, so the same lens is rebuilt from filter primitives (flood, blur, threshold, Sobel gradients)..."
> —— <https://raw.githubusercontent.com/vantezzen/cupertinocn/main/README.md> L93

**这意味着「预生成 PNG 位移图 + `feImage` + `feDisplacementMap` 走 `backdrop-filter`」的方案在当前 Chrome 上可能只表现为整块斜向平移，而非真实边缘折射。** 可行的替代是用**自生成像素的 filter 原语**重建透镜：`feFlood` + `feGaussianBlur` + `feComponentTransfer`（阈值）+ `feConvolveMatrix`（Sobel 梯度）。

> ⚠️ 与修正 1 叠加后的实际含义：rdev 那种「`filter: url()` + `feImage` 位移图」的写法之所以广为流传且看起来有效，恰恰是因为它走的是 `filter` 而非 `backdrop-filter`。**凡依赖位图位移图并声称走 backdrop 路径的实现，必须实测。**

#### 修正 3：`backdrop-filter: url()` **没有任何可靠特性探测**

- Safari / Firefox 会**解析**该声明却**什么都不画**；`CSS.supports()` 与 `@supports` 在 Safari 上都返回 **true（假阳性）**。
- 可靠做法只有两种：**引擎探测**（如 `!!window.chrome && style.backdropFilter.includes('url')`）或 **CSS 声明顺序**（把纯 `blur()` 那条写在含 `url()` 的那条**前面**，让不支持的引擎回退到它）。
- 另有两个连带坑：**Safari 会把紧邻的 `blur()` 一起丢掉**；**Firefox 不支持 `-webkit-backdrop-filter` 别名**，必须用 `@supports (-moz-appearance: none)` 单独补一条 blur 声明。

### A.1 分组总览

| 组 | 含义 | 条目数 |
| --- | --- | --- |
| **A 组** | 真 `backdrop-filter: url(#svg)` 折射 | 36 |
| **B 组** | `backdrop-filter: blur()` + **同层** `filter: url(#svg)`（实为 R2，常被误归为 A 组） | 8 |
| **C 组** | 零构建教程 / 代码片段（可直接抄） | 10 |
| **D 组** | 相邻但不属本路线（WebGL / 模糊降级 / 生成器） | 16 |

### A.2 总览表

| 名称 | 链接 | 许可证 | 技术手段 | 开箱即用 | 浏览器 |
| --- | --- | --- | --- | --- | --- |
| **shuding/liquid-glass** | [github](https://github.com/shuding/liquid-glass)（1,196★, MIT, 2026-03-26） | MIT | **真正的 `backdrop-filter: url(#id_filter)`** 参考实现（L70 已核实）；控制台粘贴即可运行 | ✅ 单文件 `liquid-glass.js`（9KB） | Chromium |
| deepika-builds/liquid-glass | [github](https://github.com/deepika-builds/liquid-glass)（270★, MIT, 2026-07-09） | MIT | canvas 生成位移图 → `feImage` + 三段 `feDisplacementMap` 做色散 → `backdrop-filter: url()` | ✅ 单文件 10KB，零依赖 | Chromium 折射；Safari/FF 自动磨砂 |
| **quick-liquid** | [npm](https://www.npmjs.com/package/quick-liquid) · [github](https://github.com/amarnath3003/quickLiquid)（245★, MIT） | MIT | 位移折射 + `backdrop-filter`，"Ultra-optimized / minimal compute" | ✅ npm v0.1.2（2026-09-13），**0 依赖**，解包 512KB | Chromium |
| VII-Cae/hyalite--liquid-glass | [github](https://github.com/VII-Cae/hyalite--liquid-glass) · [demo](https://vii-cae.github.io/hyalite--liquid-glass/demo/index.html)（234★, MIT） | MIT | 玻璃平板 + 倒角边缘 → SDF 透镜贴图 + SVG 位移 + `backdrop-filter` | ✅ 单文件 `hyalite.js`（50KB），无需构建 | Chromium 折射；其余磨砂 |
| sohumsuthar/liquid-glass | [github](https://github.com/sohumsuthar/liquid-glass) · [npm](https://www.npmjs.com/package/@sohumsuthar/liquid-glass) | MIT | 对 macOS 26 控制中心**标定**：Snell 光线追踪位移图 + Fresnel 边缘衰减 + 真实冕牌玻璃色散；4 层合成；含 `FPSGuard` 自动降级 | ✅ npm，含 optics 子路径导出 | Chromium；Safari 走 `-webkit-` 别名落到 blur；Firefox 需 `@supports (-moz-appearance:none)` |
| archisvaze/liquid-glass | [github](https://github.com/archisvaze/liquid-glass) · [demo](https://liquid-glass-eta.vercel.app)（799★, MIT, 2026-10-14） | MIT | 双引擎：SVG 版 `feDisplacementMap`+`backdrop-filter`（可配 IOR）；WebGL 版 Three.js 全屏 GLSL 光线折射 | ✅ 直接打开 html | SVG 版 Chromium；WebGL 版全浏览器 |
| nikdelvin/liquid-glass | [github](https://github.com/nikdelvin/liquid-glass) · [demo](https://liquid.by.nikdelv.in)（111★, MIT） | MIT | Astro + Tailwind；`feDisplacementMap`/`feGaussianBlur`/`feColorMatrix` + `backdrop-filter`；预生成 `displacement-map-*.png` / `specular-map-*.png` | ⚠️ 需 Astro 构建 | Chromium；Safari 退化为 glassmorphism |
| plasma-ui (CruxGarden) | [github](https://github.com/CruxGarden/plasma-ui) · [demo](https://cruxgarden.github.io/plasma-ui/)（295★, MIT） | MIT | React 液态玻璃组件集 | ✅ npm/源码 | 未核实 |
| rizzytoday/liquid-glass | [github](https://github.com/rizzytoday/liquid-glass) · [demo](https://rizzy.today/liquid-glass/)（21★, MIT） | MIT | SVG 位移 + 色散，"Copy one file"，零依赖 | ✅ 单文件 | Chromium（README 自述） |
| wave2234/liquid-glass-recipes | [github](https://github.com/wave2234/liquid-glass-recipes)（28★, MIT） | MIT | 「三块玻璃的配方」：毛玻璃 / 磨砂 / 液态玻璃，纯 CSS + 一个内联 SVG | ✅ 直接抄 | Chromium |
| LeonardSEO/liquid-glass-react | [github](https://github.com/LeonardSEO/liquid-glass-react)（8★, MIT） | MIT | 单个 `feDisplacementMap` + SDF 位移图（含 Python 生成脚本），~5KB | ✅ 但需先生成位移图 PNG | Chromium；Safari/FF 落到 `blur()` |
| **eirasmx/webglass** | [github](https://github.com/eirasmx/webglass) · [demo](https://webglass.vercel.app)（2★, MIT, 2026-09-21） | MIT | "Snell–Descartes refraction, SDF-accurate bezels, specular rim lighting"，纯前端 | ✅ `<script src>` 直接引 | Chromium 路线 |
| **borabiricik/liquid-glass** | [github](https://github.com/borabiricik/liquid-glass) · [生成器](https://liquid-glass-generator.vercel.app)（17★, **无 license**, 2025-06-18） | ⚠️ NONE | 带在线生成器 / 可视化调参 | ✅ | 未核实 |
| **srdavo/liquid-glass** | [github](https://github.com/srdavo/liquid-glass)（52★, **无 license**, 2025-11-22） | ⚠️ NONE | Web Component 形态 | ✅ | 未核实 |
| **vantezzen/cupertinocn** | [github](https://github.com/vantezzen/cupertinocn) · [demo](https://vantezzen.github.io/cupertinocn/)（0★, **无 license**, 2026-09-18） | ⚠️ NONE | **shadcn 风格的玻璃组件**；Chromium 无法读位图位移图，改用 `flood/blur/threshold/Sobel` 原语重建透镜（**修正 2 的出处**） | ✅ shadcn registry | Chromium 弯背景；Safari/FF 仅保留 blur + wash + rim |
| **nachiket0310/glass-ui** | [github](https://github.com/nachiket0310/glass-ui)（1★, **无 license**, 2026-07-08） | ⚠️ NONE | SVG filters 交互式 build log + live demo | ✅ | 未核实 |
| Tomatosoup97/liquid-glass | [github](https://github.com/Tomatosoup97/liquid-glass) | 未核实 | 未核实（README 抓取失败） | 未核实 | 未核实 |
| ~~rdev/liquid-glass-react~~ | [github](https://github.com/rdev/liquid-glass-react)（6,399★, MIT, 2025-06-13） | MIT | ❌ **不属于本路线**：`filter: url()` + `backdrop-filter: blur()`（见修正 1） | ✅ | 见主报告 R2 |

### A.3 npm 侧同路线包（实抓数据）

| 包 | 版本（发布日） | 依赖 | 解包体积 | 周下载 | 备注 |
| --- | --- | ---: | ---: | ---: | --- |
| `liquid-glass-react` | 1.1.1 (2025-06-11) | 0 | 176 KB | **32,552** | ⚠️ 实为 R2（修正 1）；**已停更 16 个月**但下载量仍居全路线第一 |
| `quick-liquid` | 0.1.2 (2026-09-13) | 0 | 512 KB | **894** | MIT；"Ultra-optimized"，本路线零构建首推 |
| `@sohumsuthar/liquid-glass` | 2.x | — | — | 259 | 物理标定 + 性能门控 |
| `@dpawlikowski/liquid-glass` | 0.3.0 (2026-07-02) | — | — | 130 | "Pure CSS and SVG liquid glass refraction effect inspired by iOS and visionOS" |
| `tw-glass` | 0.0.5 (2026-04-24) | 0 | 42 KB | 105 | **Tailwind CSS v4 插件**，SVG 位移贴图真折射；`filterUnits="objectBoundingBox"`；宿主仓库 `assistant-ui/assistant-ui` |
| `@liquefy-ui/react` | 1.2.0 (2026-10-14) | — | — | 92 | 透明玻璃光学 + WebGL 触感 |
| `@mizuui/liquid-glass-core` | 0.1.4 (2026-09-30) | 0 | 16 KB | 26 | 框架无关，"real backdrop refraction, not frosted blur" |
| `@taehalim/liquid-glass` | 0.1.5 (2026-05-19) | — | — | 4 | "SVG displacement filters and backdrop-filter" |
| `liquidglass.css` | 0.0.24 (2026-04-20) | — | — | 2 | "Physics-based liquid glass refraction effect using CSS and SVG filters" |
| `@longzai-intelligence-liquid-glass/svg-filter` | 0.0.1 (2026-08-31) | 1 | 14 KB | 6 | ⚠️ **UNLICENSED（明确未授权）**，禁止商用 |

### A.4 源码级核验（本文档作者亲自拉取源码扫描，2026-10-15）

| 项目 | 源文件 | 体积 | 关键代码 / 命中信号 |
| --- | --- | ---: | --- |
| rdev/liquid-glass-react | `src/index.tsx` | 21 KB | L191 `filter: isFirefox ? null : 'url(#id)'`；L192 `backdropFilter: blur() saturate()`；另有 `ShaderDisplacementGenerator` 与 `displacementMap` / `polarDisplacementMap` / `prominentDisplacementMap` 三套贴图 |
| shuding/liquid-glass | `liquid-glass.js` | 9 KB | **L70 `backdrop-filter: url(#id_filter) blur(0.25px) contrast(1.2) brightness(1.05) saturate(1.1)`**；另命中 `feDisplacementMap`、`feImage`、`filter: url(`、`getContext(`、`toDataURL` |
| deepika-builds/liquid-glass | `liquid-glass.js` | 8 KB | `backdrop-filter`、`backdropFilter`、`feDisplacementMap`、`feImage`、`getContext(`、`toDataURL` |
| VII-Cae/hyalite--liquid-glass | `hyalite.js` | 50 KB | `backdrop-filter`、`feDisplacementMap`、`feImage`、`filter: url(`、`getContext(`、`createImageData`、`toDataURL` |
| vantezzen/cupertinocn | `README.md` | — | L93 "Its backdrop filter cannot read an image map"（修正 2 的出处） |

### A.5 本路线的已知工程坑

1. **`feImage` 在 backdrop 路径读不到位图**（修正 2）——凡预生成 PNG 位移图的 backdrop 方案都必须实测；替代品是 `feFlood`/`feGaussianBlur`/`feComponentTransfer`/`feConvolveMatrix`(Sobel) 原语重建透镜。
2. **无可靠特性探测**（修正 3）：`@supports` 与 `CSS.supports` 在 Safari 假阳性；只能靠引擎探测或声明顺序。
3. **`color-interpolation-filters="sRGB"` 必须显式声明**（deepika-builds README 专章警告）——SVG filter 默认 linearRGB 会重新映射位移图的中性灰 128，导致整块元素恒定位移。
4. **0×0 的宿主 `<svg>` 不能用 `display:none`**（deepika-builds README）。
5. **`feImage` 不能用外部 URL**（sohumsuthar README：必须 base64 内联，零尺寸 SVG 下外链在部分浏览器静默失败）。
6. **位移图生成是 O(w×h)，只在尺寸/形状变化时重算**；移动位置只改 filter 子区域。避免单边 >800px 的大玻璃。
7. **Safari 与 Firefox 的降级路径不同**：Safari 通过 `-webkit-backdrop-filter` 让 blur 声明胜出（但含 `url()` 那条**会连旁边的 blur 一起丢弃**）；Gecko 从未实现该别名，必须用 `@supports (-moz-appearance: none)` 单独写 blur 声明，否则整条 filter 被丢弃。

### A.6 本路线的高星无证项目（商用前必须确认授权）

以下仓库在 `main`/`master` × `LICENSE`/`LICENSE.md`/`LICENSE.txt`/`license`/`COPYING` 全部 404，且仓库页无许可标识（GitHub API 的 `license` 字段为 NONE，已逐一实抓）：

`lucasromerodb/liquid-glass-effect-macos`（826★）、`ybouane/liquidglass`（547★）、`huozhi/vaso`（373★）、`WXperia/liquid-glass-vue`（290★）、`srdavo/liquid-glass`（52★）、`borabiricik/liquid-glass`（17★）、`vantezzen/cupertinocn`、`nachiket0310/glass-ui`、`jeantimex/glass-effect-webgpu`。
另有 `@longzai-intelligence-liquid-glass/svg-filter` 在 npm 上明确标 **UNLICENSED**。

### A.7 停更风险

| 项目 | 最后提交 | 备注 |
| --- | --- | --- |
| rdev/liquid-glass-react | **2025-06-13** | 周下载仍 32,552（全路线第一），但已停更约 16 个月 |
| dashersw/liquid-glass-js | 2025-06-12 | 1,444★ |
| lucasromerodb/liquid-glass-effect-macos | 2025-06-10 | 826★ |
| archisvaze/liquid-glass | 2026-10-14 | 更新活跃，但**只是 demo，不是可安装的库** |

---

## 附录 B 跨浏览器（克隆副本 / WebGL·WebGPU / 快照）60 条实现明细

# 跨浏览器「仿 iOS 26 液态玻璃折射」开源实现全景调研
## 第二批：路线 A（`filter: url(#svg)`）· 路线 B（WebGL/WebGPU/Three.js）· 路线 C（快照 + 位移贴图）

> 调研时间：2026-10-15（Asia/Hong_Kong）
> 调研方法：exa 检索 + 直接抓取 GitHub 仓库页面 / 官方文档页 + `registry.npmjs.org` API 取 npm 元数据。
> **全程未调用 `api.github.com`**（按任务要求规避限速）。
> 所有 star / 下载量 / license / 更新时间均来自实际抓取；抓不到的字段一律写「未核实」，不做记忆推断。

### 数据可信度约定

| 标记 | 含义 |
| --- | --- |
| ✅ 已核实 | 数字直接来自抓取到的页面正文或 npm registry JSON |
| ⚠️ 转述 | 来自项目自己的 README/文档声明（是项目方的说法，不是我的实测） |
| 未核实 | 该字段未抓到，或页面未展示 |
| 🔴 冲突 | 多个来源对同一事实说法不一致，必须实测才能定论 |

---

## 1. 十条核心结论：跨浏览器的物理现实

1. **`backdrop-filter: url(#svg-filter)` 只在 Chromium 生效**，这是整条赛道的分水岭。WebKit 有明确 bug（[WebKit Bug 245510](https://bugs.webkit.org/show_bug.cgi?id=245510)），Firefox 从未实现；两者会「解析属性但什么都不画」。几乎所有「Chromium-only」的库都栽在这里。
2. **`filter: url(#svg-filter)`（普通 filter，作用于元素自身）三大引擎都渲染** —— 这是路线 A 能跨浏览器的唯一根据。代价是：它只能弯折**元素自己的像素**，不能采样「身后的背景」。
3. 由此推出跨浏览器只有三条真路线：
   - **A**：给玻璃一层**克隆/副本**（把要折射的内容复制一份放在玻璃下面/里面），对副本施加 `filter: url(#…)`；
   - **B**：**WebGL/WebGPU 自己采样纹理**做折射（需要把背景变成纹理：图片、canvas、video，或整页快照）；
   - **C**：**快照 + 位移贴图**（html2canvas / SVG `foreignObject` / 浏览器自己的 HTML-in-Canvas）→ 再交给 SVG 位移贴图或着色器。
4. **Safari 失效原因是分层的**，不能一句「Safari 不支持」概括：
   - `backdrop-filter: url()` → WebKit 245510，确定失效；
   - **`feImage`**：`vitrio` 声称在 Safari 26 上**完全不渲染**（static markup / dynamic DOM / `data:` / `blob:` / `http:` 全部为空）⚠️；但 `liquidglass.dev`、`samasante/liquid-glass`、`openglass` 都声称在 Safari 正常折射 🔴 —— **这是本次调研最重要的待实测冲突项**（见 §6.4）；
   - `data:` URI 作为 `feImage` 源：Outpace Studios 明确说「真 WebKit 会静默拒绝 `data:` URI，`blob:` 才能加载」⚠️ —— 这很可能就是上述冲突的真正原因；
   - **Safari 不把 `<video>` 交给 SVG filter 管线**（WebKit 把视频留在合成器上）—— `samasante`、`Amir-Abushanab`、`Aave`、`liquidglass.dev` 四家独立确认，视频折射必须走 WebGL；
   - SVG filter 不作用于 `foreignObject` 里的 HTML（[WebKit Bug 313914](https://bugs.webkit.org/show_bug.cgi?id=313914)，2026-05-02 提交，Safari 26，状态 NEW，`rdar://176710209`）；
   - WebKit **按 filter id 缓存输出** → 动态玻璃必须每次更新换新 id，否则画面冻结（Aave 文章、`samasante`、`openglass`、`liquid-glass-js` 均确认）；
   - WebKit 对 **filter 源图尺寸有上限** → 大面积玻璃会碎块或整体消失（Aave、`liquidglass.dev`、`samasante`）；
   - WebKit 的 `feGaussianBlur` 会把结果偏移半个半径 → 不要在 filter 里做模糊（`openglass`）；
   - WebKit 对**带 transform 缩放的子树**可能直接不跑 filter（`liquid-glass-js` 明确规避）；
   - 被 filter 的源里若再嵌套 `filter`/`backdrop-filter`，WebKit 会静默放弃外层位移（`openglass`）。
5. **Firefox 独门武器：`-moz-element()`**。它可以把一个真实元素的**实时图像**当背景（不需要克隆、不需要快照），`Amir-Abushanab/liquid-glass-js` 用它做了 Firefox 专属路径。Chromium/Safari 都没有。
6. **iOS 上所有浏览器都是 WebKit**，所以「Safari 的限制」= 「iOS 的限制」，包括 Chrome iOS。
7. **HTML-in-Canvas（HIC）是新的第四条路**（`drawElementImage2D` / `texElementImage2D` / `copyElementImageToTexture` / `requestPaint`），能直接折射**活 DOM**，但**目前只在 Chrome/Chromium 的 `chrome://flags/#canvas-draw-element` 后面**（Chrome Canary / Brave 147+）。Firefox、Safari 全部没有。
8. **纯前端 / 可离线 / 无后端：三条路线全部满足**，没有任何方案依赖服务器。真正的坑不是后端，而是：CORS 污染的跨域图片、字体无法内联（`@surdeddd` 文档明确列出快照路线的这两条限制），以及 WebGPU/HIC 的浏览器可用性。
9. **视频与 canvas 内容在 Safari 一定需要 WebGL**（SVG filter 触达不到），这是跨浏览器方案必须双引擎（SVG + WebGL）的根本原因；主流库（`samasante`、`Amir-Abushanab`、`liquidglass.dev`、`tomagranate`、`glasskit`、`vitrio`）都做了这个双引擎切换。
10. **没有银弹**。要在 Chrome + Safari + Firefox 三端都拿到「真折射」，目前工程上唯一被多家独立验证、且不依赖 flag 的架构是：**把要折射的内容做一份受控副本，用 `filter: url(#…)` + 运行时生成的位移贴图去弯折副本；视频/canvas 再切 WebGL**。这也是 Aave Labs 在《Building Glass for the Web》里给出的路线。

---

## 2. 总览表

> 「浏览器支持」列写的是**项目自己声明**的支持情况（⚠️ 转述）；「是否开箱即用」= 零依赖/零构建/可直接 CDN 引入或复制单文件。
> 路线：**A** = SVG 位移贴图作用于元素自身/克隆层；**B** = WebGL/WebGPU/Three.js 着色器；**C** = 快照（html2canvas / foreignObject / HIC）+ 位移贴图。

| 名称 | 路线 | 许可证 | 浏览器支持（项目声明） | 是否开箱即用 | 链接 |
| --- | --- | --- | --- | --- | --- |
| samasante/liquid-glass | A（+B 处理视频） | MIT ✅ | Chrome/Safari/Firefox 全折射（wrap 自身像素）；**折射页面任意背景仅 Chromium** | 零依赖，React peer | https://github.com/samasante/liquid-glass |
| gentpan/liquidglass（liquidglass.dev） | A（+B WebGL） | MIT ✅ | Chrome/Safari/Firefox 一致折射（标记背景）；任意 DOM 仅 Chromium | 零依赖、零构建、两个 ES 模块 | https://github.com/gentpan/liquidglass |
| Amir-Abushanab/liquid-glass-js | A（+B WebGL +Firefox `-moz-element()`） | MIT ✅ | Chrome/Safari/Firefox；`backdrop` 路径仅 Chromium | 零依赖 core，pnpm 安装 | https://github.com/Amir-Abushanab/liquid-glass-js |
| PallavAg/liquid-glass-web-react | A | MIT ✅ | Chrome/Safari/Firefox，无 fallback | 零依赖，React | https://github.com/PallavAg/liquid-glass-web-react |
| naturaldesignapp/openglass | A | MIT ✅ | Chrome/Safari/Firefox（折射副本） | 零依赖 core，React peer | https://github.com/naturaldesignapp/openglass |
| tomagranate/liquid-glass | A（+B canvas/video） | MIT ✅ | Chromium/Firefox/Safari | 零依赖 core | https://github.com/tomagranate/liquid-glass |
| Surdeddd/liquidglassjs | A + B + C（能力分级路由） | MIT ✅ | Chromium `css-svg`；Safari/Firefox `svg-content` 活副本 | 零依赖，CDN/script 可用 | https://github.com/Surdeddd/liquidglassjs |
| eamonliu/vitrio | A | MIT ✅ | Blink/Gecko 全折射；**WebKit 退化为合成器近似（无逐像素折射）** | 零依赖，CDN 可用 | https://github.com/eamonliu/vitrio |
| amnn-in/glasskit（glasskit-js） | A + B（模式可切换） | MIT ✅ | `svg`=Chromium；`svg-clone`=全部；`webgl`=全部 | 零依赖，CDN/单标签 | https://github.com/amanblog/glasskit |
| huozhi/vaso | A（+自动克隆回退） | MIT（npm ✅；GitHub 未标） | Chromium 原生；Safari/Firefox 自动克隆最近祖先折射 | 零依赖，React，`npm add vaso` | https://github.com/huozhi/vaso |
| DevBehindYou/LiquidLens | A（多平台） | Other（GitHub 标注）✅ | **Web 端真折射仅 Chromium**，Safari/Firefox 磨砂回退 | 一个 JS + 两个 CSS，无构建 | https://github.com/DevBehindYou/LiquidLens |
| yurkagon/react-liquid-glass-svg | A | MIT ✅ | Chromium/Firefox 全折射；Safari 噪声+模糊回退 | 零依赖，~2KB gzip | https://github.com/yurkagon/react-liquid-glass-svg |
| rizroze(rizzytoday)/liquid-glass | A（backdrop 路径） | MIT ✅ | Chromium 全效果；Safari/Firefox 模糊回退 | 零依赖，复制一个文件 | https://github.com/rizroze/liquid-glass |
| deepika-builds/liquid-glass | A（backdrop 路径） | MIT ✅ | Chromium 真折射；Safari/Firefox 磨砂回退 | 零依赖，单文件 | https://github.com/deepika-builds/liquid-glass |
| nikdelvin/liquid-glass | A（backdrop 路径） | MIT ✅ | Chrome 76+/Firefox 103+ 全效果；Safari 15+ 回退 | Astro 组件（需构建） | https://github.com/nikdelvin/liquid-glass |
| taehalim/liquid-glass | A（backdrop 路径） | MIT ✅ | Chromium 可靠；Safari/Firefox CSS 回退 | 零依赖，CDN/无构建 | https://github.com/taehalim/liquid-glass |
| winaviation/liquid-web + liquid-glass-demo | A | MIT ✅（liquid-web）/ 未标注（demo） | demo：Chrome+Firefox 可用、**Safari 明确失效**；liquid-web：非 Chromium 走模糊回退 | 零构建，Web Component | https://github.com/winaviation/liquid-web |
| koirodev/liquid-web | A | MIT ✅ | 未核实（README 未给矩阵） | 零依赖，CDN | https://github.com/koirodev/liquid-web |
| lucasromerodb/liquid-glass-effect-macos | A（`filter`+`backdrop-filter` 混用） | 未标注（GitHub 无 license 字段） | 未核实（demo 形态） | 纯 HTML/CSS，直接开文件 | https://github.com/lucasromerodb/liquid-glass-effect-macos |
| trusktr/html-liquid-glass | C→A（`foreignObject` + `filter`） | 未标注 | Chrome/Edge/Firefox 可用，**Safari 不可用**（WebKit 313914） | 单 HTML 文件 | https://github.com/trusktr/html-liquid-glass |
| Z1Code/glass-refraction | A（backdrop 路径） | MIT ✅ | 未核实 | npm + 一个 `<GlassFilters/>` | https://github.com/Z1Code/glass-refraction |
| exist08/liquid-glass-component | A | MIT（npm ✅） | 未核实（README 未给矩阵） | 零依赖，~3KB gzip，无构建 | https://github.com/exist08/liquid-glass-component |
| IVoyt/liqvued（Vue 3） | A（backdrop 路径） | MIT ✅ | Chrome/Edge/Opera 全效果；Safari/Firefox 模糊回退 | Vue peer | https://github.com/IVoyt/liqvued |
| YanAndFish/liquid-glass（@yafh/liquid-glass） | A | MIT ✅ | 未核实 | Vue 3 peer + Web Component 入口 | https://github.com/YanAndFish/liquid-glass |
| aslanon/liquid-glass-vue | A | MIT ✅ | 未核实 | Vue 3 / Nuxt 3 | https://github.com/aslanon/liquid-glass-vue |
| Daisigu/vue-liquid-glass | A | MIT（README+npm ✅） | 未核实 | Vue 3 组件+指令 | https://github.com/Daisigu/vue-liquid-glass |
| Raya UI liquid-glass（Vue/Nuxt） | A（backdrop 路径） | 未核实（shadcn 分发） | **明确 Chromium only**，Safari/Firefox 只留霜面 | `npx raya-ui add` | https://www.raya-ui.com/docs/components/liquid-glass |
| rdev/liquid-glass-react | A（+`mode:"shader"`） | MIT ✅ | 未核实（README 未给矩阵） | React，6.3k+ stars | https://github.com/rdev/liquid-glass-react |
| lucaperullo/simple-liquid-glass | A + B（iOS 自动 WebGL） | MIT ✅ | Chromium SVG；iOS/iPadOS WebGL；桌面 Safari CSS 边缘镜面；Firefox DOM mirror | 零依赖（渲染器自带），React + Web Component | https://github.com/lucaperullo/simple-liquid-glass |
| @surdeddd 之外的 @hashintel/refractive | A（backdrop 路径） | (MIT OR Apache-2.0) ✅ | **明确仅 Chrome** | React HOC | https://github.com/hashintel/hash |
| Salnika/refractive（hashintel 的 fork/重发） | A + C（快照回退） | MIT ✅ | Chromium 原生；Firefox/Safari 走 DOM 快照回退 | React HOC | https://github.com/Salnika/refractive |
| naughtyduk/liquidGL（liquid-gl） | B（WebGPU→WebGL→CSS） | Other（GitHub ✅）/ npm 标 MIT | 所有现代浏览器，WebGPU→WebGL2→WebGL1→CSS 自动降级 | 零依赖，一个 script | https://github.com/naughtyduk/liquidGL |
| AndrewPrifer/liquid-dom | B（WebGPU）+ C（HIC） | MIT ✅ | 需 `navigator.gpu`（WebGPU）；DOM 内容需 Chrome flag | monorepo（core/react/three/r3f/layout） | https://github.com/AndrewPrifer/liquid-dom |
| iyinchao/liquid-glass-studio | B（WebGL2 + WebGPU） | MIT ✅ | 需 WebGL2/WebGPU | React + Vite（需构建） | https://github.com/iyinchao/liquid-glass-studio |
| archisvaze/liquid-glass（webgl.html） | A（index.html）+ B（webgl.html） | 未标注 | SVG 版仅 Chromium；**WebGL 版全现代浏览器** | 直接开 HTML 文件 | https://github.com/archisvaze/liquid-glass |
| ybouane/liquidglass | B + C（自带栅格化 + foreignObject） | MIT（npm ✅；GitHub 未标） | WebGL 1.0 + Canvas2D + `foreignObject`；"实际所有常青浏览器" | 零依赖，CDN 可用 | https://github.com/ybouane/liquidglass |
| famence/aqualens | B + C（html2canvas-pro 快照） | MIT ✅ | 需 WebGL2；快照依赖 html2canvas-pro | peer 依赖 html2canvas-pro | https://github.com/famence/aqualens |
| aliajafari/Liquid-Glass-with-WebGL | C + B（html2canvas → WebGL2） | Other（GitHub ✅） | 需 WebGL2，否则 CSS fallback | 需先引入 html2canvas（CDN） | https://github.com/aliajafari/Liquid-Glass-with-WebGL |
| 6iedog/liquid-canvas（@liquid-canvas/core） | C + B + A（三层降级） | MIT（npm ✅） | native=Chrome 138+ w/ flag；html2canvas=全部；CSS=全部 | 零依赖 core，React/Vue 绑定 | https://github.com/6iedog/liquid-canvas |
| Hla-aung/liquid-glass | B + C（html2canvas-pro 实时采样） | MIT ✅ | 需 WebGL2 | three peer + html2canvas-pro | https://github.com/Hla-aung/liquid-glass |
| Whynotmetoo/liquid-glass-canvas | B（仅 canvas/WebGL 源） | MIT（npm ✅） | 需 WebGL | 依赖 `three` | https://github.com/Whynotmetoo/liquid-glass-canvas |
| JohnDeved/hic-liquid-glass | B + C（three-html-render polyfill） | 未标注 | WebGL 路径全现代浏览器；CSS 路径仅 Chromium | React 19 + Vite（需构建） | https://github.com/JohnDeved/hic-liquid-glass |
| jeantimex/glass-effect-webgpu | B + C（HIC / html2canvas 回退） | 未标注 | 需 WebGPU（Chrome 113+/Edge 113+，Firefox 需 flag）；HIC 需 Canary flag | 需构建 | https://github.com/jeantimex/glass-effect-webgpu |
| Saqoosha/Spectral-Glass | B（WebGPU + WGSL 光谱色散） | Other ✅ | WebGPU：Chrome/Edge 120+、Safari 18+；HIC 背景需 Chrome flag | 技术 demo，非库 | https://github.com/Saqoosha/Spectral-Glass |
| i4w7w4a/Liquid_Prnc_Glass | B（Three.js + GLSL 视频/图像折射） | MIT ✅ | 未核实（需 WebGL） | 需构建（Vite） | https://github.com/i4w7w4a/Liquid_Prnc_Glass |
| ShengzhiWu/liquid-glass | B（Three.js + metaball 粒子） | MIT ✅ | 未核实 | 静态 HTML demo | https://github.com/ShengzhiWu/liquid-glass |
| rxing365/html-liquid-glass-effect-webgl | B | 未标注 | 未核实 | 单 HTML demo | https://github.com/rxing365/html-liquid-glass-effect-webgl |
| ektogamat/apple-liquid-glass | B（R3F） | MIT（README 声明 ⚠️；GitHub 无字段） | 未核实（需 WebGL） | 教学示例 | https://github.com/ektogamat/apple-liquid-glass |
| StarKnightt/liquid-glass | B（原生 WebGL2，单文件） | MIT ✅ | 需 WebGL2 | `npx shadcn add` 或复制一个文件 | https://github.com/StarKnightt/liquid-glass |
| @ozcanyldzhn/liquid-glass-js | A + B（`engine="svg"`/`"webgl"`） | MIT ✅ | 未核实 | Web Component，CDN 可用 | https://www.npmjs.com/package/@ozcanyldzhn/liquid-glass-js |
| RuslanGabbasov/react-liquid-glass（react-liquid-glass-hook） | B（WebGPU） | MIT（npm ✅） | **需 Chrome 113+/Edge 113+** | 零依赖 hook | https://github.com/RuslanGabbasov/react-liquid-glass |
| paper-design/shaders（FlutedGlass / LiquidMetal） | B（WebGL 图像滤镜） | Apache-2.0 ✅ | 未核实（需 WebGL） | 零依赖 / React 包 | https://github.com/paper-design/shaders |
| pmndrs/drei：MeshTransmissionMaterial / MeshRefractionMaterial | B（three.js 透射材质） | MIT ✅ | 未核实（需 WebGL） | `@react-three/drei` 提供 | https://github.com/pmndrs/drei |
| mihailt/r3f-effects-3d-glass | B（教学 demo） | 未标注 | 未核实 | Next.js 示例 | https://github.com/mihailt/r3f-effects-3d-glass |
| repalash/three-html-render（HIC polyfill） | C（foreignObject 栅格化） | MIT ✅ | 声称支持 Safari/Firefox/iOS/Android（非 Chrome Canary 专属） | 零依赖 | https://github.com/repalash/three-html-render |
| html2canvas-pro | C（工具） | MIT ✅ | 未核实 | 零依赖 | https://github.com/yorickshan/html2canvas-pro |
| html2canvas | C（工具，已停更主线） | MIT ✅ | 未核实 | 2 个依赖 | https://github.com/niklasvh/html2canvas |
| kube.io《Liquid Glass in the Browser: Refraction with CSS and SVG》 | 方法论（A + backdrop 路径） | 文章（非库） | demo **仅 Chrome** | — | https://kube.io/blog/liquid-glass-css-svg/ |
| Aave Labs《Building Glass for the Web》 | 方法论（A 路线权威出处） | 文章（**未发布库**） | 声称 Chromium/Safari/Firefox 三端可用 | — | https://aave.com/design/building-glass-for-the-web |
| W3C SVGWG issue #1142（标准提案） | 标准讨论 | — | — | — | https://github.com/w3c/svgwg/issues/1142 |

---

## 3. 路线 A 详述：`filter: url(#svg)` 作用于元素自身 / 克隆层

### A1. samasante/liquid-glass（`@samasante/liquid-glass`）

- **URL**：https://github.com/samasante/liquid-glass ・ 站点：https://glass.samasante.com/?view=docs
- **作者**：samasante
- **许可证**：MIT ✅（npm registry `license: MIT`）
- **路线**：A（SVG 位移贴图作用于被包裹元素自身）+ B（视频/canvas 走 WebGL）
- **实现细节**：把圆角矩形 SDF 栅格化成位移贴图（R/G 存 X/Y 位移，B 存高光遮罩），喂给 `filter: url(#…)` 上的 `feDisplacementMap`，配 3 次 RGB 分离做色散；几何用轻量 motion value 逐帧**命令式**写入，不触发 React 重渲染。
- **包体积**：npm `dist.unpackedSize` = **417,647 B（≈408 KB，未压缩含类型/多格式）**✅；README 自述「tiny, 0 deps」⚠️；零运行时依赖 ✅（React 仅 peer）。
- **浏览器支持**（BROWSERS.md ⚠️）：Chromium / WebKit（Safari、iOS）/ Gecko（Firefox）**全部✅ 位移+色散+高光**；`filterResolution > 1` 的超级采样**仅 Chromium**，Safari 强制 1×（否则 WebKit 会静默丢掉色散与高光 pass）。
- **Safari 相关内置修正**（其 BROWSERS.md 明确列出，可复用）：① WebKit 不做超级采样；② 位移贴图只在**形状变化**时重建，移动时不重建；③ **每次更新都换新 filter id**（绕 WebKit 按 id 缓存）；④ Safari 的 specular 从合成前的原始 map 采样（WebKit `feComposite` 顺序不同）。
- **关键限制**：弯折「活的页面背景」靠 `backdrop-filter: url()`，**仅 Chrome/Edge**；Safari/Firefox 下被包裹元素仍会霜面+着色+描边，但不会弯折实时页面 —— 要弯折必须显式传 `refract={node}`（折射一份副本）。Safari **不会**给活体 `<video>` 做 SVG filter，媒体一律走 WebGL。
- **是否零依赖/零构建**：零运行时依赖 ✅；React 组件需构建，但同仓库导出 headless 层。
- **在线 demo**：https://glass.samasante.com/ ✅
- **star**：未核实（抓取的 GitHub 页面正文未展示 stars 区块）

### A2. gentpan/liquidglass（liquidglass.dev）

- **URL**：https://github.com/gentpan/liquidglass ・ 文档：https://liquidglass.dev/docs/
- **作者**：gentpan
- **许可证**：MIT ✅（GitHub 页面 `License: MIT License`；文档页亦声明 MIT）
- **路线**：A（+ `glass-webgl.js` 处理 video/canvas → B）
- **实现细节**：`createGlass(element, options)` 给任意元素安一块透镜，弯折**该元素自己的像素**；位移贴图 `renderLensMap()` 运行时按透镜形状生成（R/G 管弯折、B 管边缘高光），官方说「WebKit 只渲染 bounding-box filter units，且各引擎对位移的缩放不同 —— 库实测后做了补偿」。
- **包体积**：自述「两个 ES 模块，合计约 30 KB gzipped」⚠️（npm 上未发布，故无 registry 数字）
- **浏览器支持**（官方矩阵 ⚠️）：
  | 背景 | Chrome·Edge | Safari·iOS | Firefox |
  | --- | --- | --- | --- |
  | 已标记的图片 / CSS 背景 | 真折射 | **真折射** | **真折射** |
  | 任意其他 DOM | 经 `backdrop-filter` 真折射 | 磨砂模糊（`--lg-fallback`） | 磨砂模糊 |
  官方称「用 Chrome 153、Safari 27、Firefox 156 渲染同一页面并全分辨率比对截图验证」⚠️。
- **注意**：`transform: translate()` 移动玻璃不会错位；**不要用 `transform: scale()`**。
- **组件**：`<lg-switch> <lg-slider> <lg-segmented> <lg-button> <lg-panel> <lg-navbar> <lg-menubar> <lg-menu> <lg-dock> <lg-lens>` + `toast()`，全部基于原生 input/radio，玻璃层是 `aria-hidden` + `pointer-events:none` 的副本（无障碍设计正确）。
- **是否零依赖/零构建**：**零依赖 + 零构建** ✅，一个 `<script type="module">` 引入，托管文件开了 CORS。
- **在线 demo**：https://liquidglass.dev/ ✅（含 playground）
- **star**：8 ✅（created 2026-09-19；forks 0）

### A3. Amir-Abushanab/liquid-glass-js（`@liquidglassjs/core` / `/element` / `/qr`）

- **URL**：https://github.com/Amir-Abushanab/liquid-glass-js ・ 展示：https://amir-abushanab.github.io/liquid-glass-js/
- **作者**：Amir Abushanab
- **许可证**：MIT ✅
- **路线**：A 为主（`filter: url()` 作用于**活 DOM**），B 与 QR 为可选逃生舱
- **实现细节**：`mountGlass(root, opts)` 自动选渲染器：① 有 `refract` 元素 → 对活 DOM 上 SVG filter（主路径）；② 有 `source`（canvas/video/img）+ WebGL2 → WebGL（懒加载）；③ `behind`（活的页面内容）→ **Firefox 上用 `-moz-element()` 把该元素变成实时图像**再折射（Chromium 用 `backdrop-filter: url()`，WebKit 保持磨砂）；④ `backdrop`（CSS 背景）→ 对 viewport-locked 克隆做 SVG filter；⑤ 兜底 → 磨砂 `backdrop-filter`。
- **包体积**：`@liquidglassjs/core` npm `unpackedSize` = **678,564 B** ✅；`@liquidglassjs/element` = 39,125 B ✅（唯一依赖 core）。
- **浏览器支持**：路径 1–3（`filter: url()`）**所有引擎都渲染**⚠️；路径 4 在 Chromium 能折射活页面，Safari/Firefox 只得到 `blur()`（**它们能解析 `backdrop-filter: url()` 但什么都不画**，作者直接引 WebKit 245510）。
- **额外亮点**：`mountGlassGroup` 用 smooth-min 让多个圆角的**折射场**融合（不是 CSS gooey 只融 alpha）；`mountGlassText` / `mountGlassShape` 把字形/任意 alpha 轮廓变成玻璃；放大镜用 `popover` 顶层渲染避免被 `overflow:hidden` 裁掉。
- **是否零依赖/零构建**：core 零依赖 ✅（`qrcode` 只在 `/qr` 入口）；WebGL 与 `-moz-element()` 路径均懒加载。
- **star**：5 ✅（forks 0；created 2026-07-22）

### A4. PallavAg/liquid-glass-web-react

- **URL**：https://github.com/PallavAg/liquid-glass-web-react ・ demo：https://agpallav.com/liquid-glass
- **作者**：PallavAg
- **许可证**：MIT ✅
- **路线**：A（`feDisplacementMap` 作用于内容自身）
- **实现细节**：运行时生成位移贴图 → SVG `feDisplacementMap` 弯折元素**自己已绘制的像素**；3 次不同 scale 的位移采样产生色散；lens 移动只改 filter 的 subregion 属性；**Safari/WebKit 每次更新给 filter 换新 ID**（否则缓存旧帧）。
- **包体积**：npm `unpackedSize` = **189,095 B** ✅；README 自述「zero dependencies, tree-shakeable, ~5 kB min+gzip」⚠️。
- **浏览器支持**：作者称 Chrome/Safari/Firefox + 桌面/移动**无 flag 无 fallback**⚠️。
- **已知限制**（README）：**Safari 下 `<video>` 永远进不了 SVG filter 管线（WebKit 限制）**，要在 Safari 折射活视频必须换 WebGL —— 因此作者把 `computeDisplacementMap` 导出，方便喂给自己的 shader。
- **是否零依赖/零构建**：零依赖 ✅；导出 `LiquidGlassEngine` 供非 React 使用。
- **star**：85 ✅（forks 9；created 2026-06-10）

### A5. naturaldesignapp/openglass

- **URL**：https://github.com/naturaldesignapp/openglass ・ 主页：https://openglass-one.vercel.app/
- **作者**：sambam60 / naturaldesignapp
- **许可证**：MIT ✅
- **路线**：A（可移植「玻璃材质」：位移贴图 + 未过滤的边缘/高光叠加层）
- **实现细节**：把材质抽成一个纯 options 对象；`makeOpenGlassDisplacementMap(material, margin)` 生成 R/G 编码的位移贴图 **data URL**，既能驱动 SVG `feDisplacementMap`，也能喂 WebGL shader（同一张图）。`<GlassLens>` 折射的是**副本**，children 清晰叠在上面。
- **包体积**：npm `unpackedSize` = **474,473 B** ✅；零运行时依赖 ✅（React peer）。
- **WebKit 专属注意事项（README 写得很细，价值高）** ⚠️：① filter 输出按 id 缓存 → 拖拽/重克隆/换材质后要传**新的 id**；② **不要在 filter 内做模糊**（WebKit 的 `feGaussianBlur` 会偏移输出），改成对源 DOM 做 CSS `filter: blur()`；③ 被折射的源里**不要嵌套 CSS filter/backdrop-filter**，否则 WebKit 会静默放弃外层位移与色散；④ `isWebKitEngine()` 用于分支。
- **浏览器支持**：文案称「Chrome、Safari、Firefox 都折射」（折射副本路径）⚠️。
- **star**：43 ✅（forks 3；created 2026-06-21）

### A6. tomagranate/liquid-glass（`@tomagranate/liquid-glass`）

- **URL**：https://github.com/tomagranate/liquid-glass
- **作者**：tomagranate
- **许可证**：MIT ✅
- **路线**：A（普通 `filter: url(#glass)`）+ B（`WebGLGlass` 处理 canvas/video）
- **实现细节**：整个效果只靠一个 `feDisplacementMap` 图元；**不从玻璃下面采样任何东西**，移动的是内容自己的像素；`applyGlass` 在元素内部搭层，折射**页面背景的一份副本**，真实元素保持可选中/可点击。
- **包体积**：npm `unpackedSize` = **233,028 B** ✅；vanilla SVG 后端零依赖 ✅（React 仅可选 peer）。
- **浏览器支持**：声称 Chromium/Firefox/Safari 全部可用、无 flag ⚠️。
- **star**：1 ✅（forks 0；created 2026-06-15）

### A7. Surdeddd/liquidglassjs（`@surdeddd/liquidglass`）

- **URL**：https://github.com/Surdeddd/liquidglassjs ・ 站点：https://liquidglassjs.vercel.app/ ・ 浏览器矩阵文档：https://github.com/Surdeddd/liquidglassjs/blob/main/docs/browser-support.md
- **作者**：Surdeddd
- **许可证**：MIT ✅
- **路线**：**A+B+C 能力分级路由**（最系统的一家）
- **实现细节**：探测浏览器能力后按层路由：
  ```
  css-svg       backdrop-filter + 位移贴图     Chromium · 活 DOM
  svg-content   反向定位的活体副本             Safari + Firefox · 活 DOM
  webgl-scene   自有场景的全 GPU 光学          显式开启
  webgl-overlay 单一共享 canvas + 整页快照     metaball 融合
  css-fallback  优雅模糊 + 着色                所有浏览器
  ```
  另有 spring 物理（按压挤压/回弹抖动/悬停磁吸）、iOS 26 metaball 融合、自适应对比度着色、`prefers-reduced-motion` / `prefers-reduced-transparency` 支持、fps watchdog 自动降级。
- **包体积**：npm `unpackedSize` = **677,463 B** ✅；官网自称 **27 kB brotli、0 依赖** ⚠️。
- **浏览器支持**（官方文档 ⚠️）：Blink→`css-svg`；**WebKit（Safari/所有 iOS 浏览器）→`svg-content`，活 DOM 真折射**；Gecko→同样 `svg-content`；能力用 `CSS.supports('filter','url(#lg)')` **特性探测而非版本门限**。Firefox 永远不会命中 `css-svg`（无 `backdrop-filter: url()`）。
- **已知限制**：WebKit 上 SVG filter 是 CPU 光栅化，大玻璃、或 backdrop 元素非常大/变化剧烈时会掉帧；`webgl-overlay` 快照有常规 DOM-to-image 限制（**无 CORS 头的跨域图片、无法内联的 webfont 不会出现在折射纹理里**）。
- **框架**：vanilla 引擎 + `/element` Web Component + React 18/19 + Vue 3（含 `v-liquid-glass` 指令）+ Svelte action ✅
- **star**：2 ✅（forks 0；created 2026-07-09）

### A8. eamonliu/vitrio（npm `vitrio`，旧名 `liquid-glass-js`）

- **URL**：https://github.com/eamonliu/vitrio ・ 旧仓库名 https://github.com/eamonliu/liquid-glass-js（重定向到同一仓库）
- **作者**：Eamon Liu
- **许可证**：MIT ✅（两个 npm 包均 MIT）
- **路线**：A（克隆模式）
- **实现细节**：把圆角矩形 SDF + 厚度剖面 `(1-(1-t)^k)^(1/k)`（圆→超椭圆）生成位移贴图，R/G 存逐像素位移，用 `feImage → feDisplacementMap` 应用；位移**向内**，凸面收束光线 → 放大，如真实透镜；三次不同 scale 的 pass 产生色散；第二张 canvas 编码基于法线的高光。跨浏览器靠 **clone mode**：把你指定的背景元素克隆进一个小的、被裁剪的覆盖层，再对该克隆施加 filter。
- **包体积**：`vitrio` npm `unpackedSize` = **632,659 B**✅；`liquid-glass-js` = 292,817 B ✅；README 自述「~13 kB min、零依赖、ESM/CJS/UMD + 类型」⚠️。
- **浏览器支持**（**重要，与多数库的乐观说法相反**）⚠️：Blink（Chrome/Edge）与 Gecko（Firefox）逐像素折射；**WebKit（Safari 及所有 iOS 浏览器）完全不渲染 `feImage`** —— 作者称对 Safari 26 做了实测：静态标记、动态 DOM、`data:`/`blob:`/`http:` 源**全部得到空结果**，因此在 WebKit 上退化为「无 SVG filter 成本的合成器近似」（边缘匹配的 transform 放大 + 法线高光 + 模糊），`chroma` 在 WebKit 无可见效果。
- **是否零依赖/零构建**：零依赖 ✅；有 UMD，`<script src="https://unpkg.com/vitrio">` 直接可用 ✅；React / Vue 3 子路径导出。
- **在线 demo**：仓库内 `index.html` / `examples/*.html` + GitHub Pages
- **star**：0 ✅（forks 0；created 2026-06-10）

### A9. amnn-in/glasskit（npm `glasskit-js`）

- **URL**：https://github.com/amanblog/glasskit（现已重定向到 **amnn-in/glasskit**）・ 生成器：https://amanblog.github.io/glasskit/
- **作者**：amnn-in
- **许可证**：MIT ✅
- **路线**：A+B 可切换 4 种引擎
- **实现细节**（模式表 ⚠️）：
  | 模式 | 真折射 | 浏览器 | 折射对象 |
  | --- | --- | --- | --- |
  | `css` | ✗（模糊） | 全部 | 实时背景 |
  | `svg` | ✓ | **Chromium** | 实时背景 |
  | `svg-clone` | ✓ | **全部** | 克隆的 DOM 元素 |
  | `webgl` | ✓ | **全部** | img/canvas/video |
  | `auto` | — | — | Chromium→`svg`；否则有 `background` 就 `svg-clone`；再否则 `css` |
  `svg-clone` 就是跨浏览器的核心技巧：Safari/Firefox 不允许 `backdrop-filter` 里放 SVG filter，于是**克隆背景元素并过滤克隆体**。
- **包体积**：npm `unpackedSize` = **43,780 B** ✅；零依赖 ✅
- **是否零构建**：✅ `<script src="https://unpkg.com/glasskit-js">` 或 `<glass-kit>` Web Component 或 `glasskit-js/react`
- **star**：1 ✅（forks 0；created 2026-06-22）

### A10. huozhi/vaso（npm `vaso`）—— 自动克隆回退，行为设计值得参考

- **URL**：https://github.com/huozhi/vaso ・ demo：https://vasooo.vercel.app
- **作者**：huozhi（Vercel 工程师）
- **许可证**：MIT（npm registry ✅；GitHub 页面未列 license 字段）
- **路线**：A
- **实现细节**：Chromium 走 `backdrop-filter` 内的 SVG filter；**Safari/Firefox 自动改成「克隆最近一个可见内容的祖先」再折射副本**，无需配置。克隆体逐帧保持对齐（拖拽、滚动、过渡都同步）；**video 与 canvas 逐帧镜像进克隆体**；DOM 变化会重新克隆，且等新克隆的图片/视频加载完才切换；主题/迟到样式表触发刷新而不重新克隆；透明区域用内容背后的颜色填充避免重影。
- **限制**：源超过 **400 个元素**就不克隆（此时玻璃保留模糊和边缘）；克隆体内依赖外部祖先的 CSS 可能与原件不一致；远离视口的玻璃暂停克隆。
- **包体积**：npm `unpackedSize` = **52,619 B** ✅；零依赖 ✅，`npm add vaso`
- **star**：371 ✅（forks 7；created 2025-06-28）

### A11. DevBehindYou/LiquidLens（`@liquidlens/core`）

- **URL**：https://github.com/DevBehindYou/LiquidLens
- **作者**：Ashutosh Sharma（DevBehindYou）
- **许可证**：**Other**（GitHub 标注 ✅，LICENSE 里主要是 Apple 商标免责声明；npm `@liquidlens/core` 的 `license` 字段为空）
- **路线**：A（Web）+ 多平台（React Native Skia / Flutter GLSL / SwiftUI `glassEffect`）
- **实现细节**：把「凸超椭圆边缘 + Snell 定律（空气 n=1.0 进玻璃 n=1.5）+ 有符号距离场」编译成**每个元素的位移贴图**，Web 端以 SVG `feDisplacementMap` 作为 `backdrop-filter` 应用。一个 JS 文件 + 两个 CSS 文件，无构建。
- **浏览器支持**：**作者自己明确承认「Web 端真折射目前只在 Chromium 渲染，Safari 和 Firefox 得到干净的磨砂回退」** ⚠️ —— 也就是说它**不满足**本次「跨浏览器折射」诉求，只在其它四个平台（RN/Flutter/SwiftUI）是真折射。
- **包体积**：npm `unpackedSize` = 857,438 B ✅（`license` 字段缺失）
- **star**：0 ✅（forks 0；created 2026-08-11）

### A12. yurkagon/react-liquid-glass-svg（npm `react-liquid-glass-svg`）

- **URL**：https://github.com/yurkagon/react-liquid-glass-svg ・ demo：https://yurkagon.github.io/react-liquid-glass-svg/
- **作者**：yurkagon
- **许可证**：MIT ✅
- **路线**：A（`feTurbulence` + `feDisplacementMap`，无 shader 无 canvas）
- **实现细节**：`feTurbulence`（有机噪声）→ `feDisplacementMap`（按噪声扭曲）→ `backdrop-filter: blur()` 软化。
- **包体积**：npm `unpackedSize` = 3,008,704 B ✅；README 自述 **~2 KB gzipped、零运行时依赖、`sideEffects:false`** ⚠️
- **浏览器支持**（README 矩阵 ⚠️）：Chrome 90+/Edge 90+/Opera 76+ 与 **Firefox 103+ 全折射**；**Safari 16+/iOS 16+ 走「噪声+模糊」简化回退（不做位移）**；更老浏览器退化纯模糊。
- **是否零依赖/零构建**：零依赖 ✅，Next.js/SSR 就绪（内置 `'use client'`）
- **star**：13 ✅（forks 0；created 2026-06-12）

### A13. rizroze(rizzytoday)/liquid-glass —— 单文件、无依赖

- **URL**：https://github.com/rizroze/liquid-glass（页面标题显示为 rizzytoday/liquid-glass）・ demo：https://rizzy.today/liquid-glass/
- **作者**：rizroze / rizzytoday
- **许可证**：MIT ✅
- **路线**：A（但通过 `backdrop-filter: url(#svg-filter)` 应用 → **Chromium only**）
- **实现细节**：Canvas 2D 生成位移贴图（红=横向渐变、蓝=纵向渐变，用 `globalCompositeOperation:'difference'` 混合，中心用模糊灰色矩形中和）；SVG `feDisplacementMap` 三次 pass（每通道不同 scale）+ `feColorMatrix` 分离 + `feBlend mode="screen"` 合成 → 边缘彩虹色散；再 `backdrop-filter: url(#svg-filter)` 应用到元素背后内容。
- **工程细节（很有价值）**：① **必须 `color-interpolation-filters="sRGB"`**，否则 SVG filter 默认 linearRGB 会重映射中性灰、给整块元素注入恒定幽灵位移；② 用 **Canvas 而非 SVG-in-SVG**：`feImage` 渲染 SVG data URI 时会忽略 `mix-blend-mode` 和 `filter: blur()`，中和区失效；③ 自动按 `scale` 扩展 filter region（否则大位移会采样到透明区导致扭曲消失）；④ filter id 必须唯一；⑤ **SVG 元素不能 `display:none`**，要用 `width:0;height:0`。
- **浏览器支持**：Chrome/Edge/Arc/Brave 全效果；**Safari/Firefox 自动回退 `backdrop-filter: blur(12px)`** ⚠️（作者明确写「`backdrop-filter: url()` 不是 webkit 的事，Safari 同样不支持」）。
- **是否零依赖/零构建**：**零依赖、复制一个文件即可** ✅
- **star**：20 ✅（forks 2；created 2026-04-13）

### A14. deepika-builds/liquid-glass —— 单文件、零依赖（Chromium only）

- **URL**：https://github.com/deepika-builds/liquid-glass
- **作者**：deepika-builds
- **许可证**：MIT ✅
- **路线**：A（`backdrop-filter: url(#id) …`）
- **实现细节**：位移贴图用 canvas → data URI：红通道做左右渐变编码 X 位移、蓝通道做上下渐变编码 Y 位移，用 `globalCompositeOperation:"difference"` 合成；再用一个模糊、内缩、50% 灰的圆角矩形把内部中和，使折射只发生在边缘带。SVG filter 用 `feImage` 载入贴图 + 三次不同 scale 的 `feDisplacementMap`（每次用 `feColorMatrix` 抽一个通道）+ `feBlend mode="screen"` 合成 → 边缘棱镜色散。
- **浏览器支持**：**Chromium（Chrome/Edge/Arc/Brave）真折射；Safari/Firefox 自动磨砂模糊回退**（`glass.supported === false`）⚠️
- **是否零依赖/零构建**：**零依赖、单文件** ✅（`liquidGlass(el, opts)`）
- **star**：268 ✅（forks 34；created 2026-07-06）

### A15. nikdelvin/liquid-glass

- **URL**：https://github.com/nikdelvin/liquid-glass ・ demo：https://liquid.by.nikdelv.in
- **作者**：nikdelvin
- **许可证**：MIT ✅
- **路线**：A（`feDisplacementMap` + `backdrop-filter`），Astro 组件（LiquidGlass / LiquidText / LiquidButton）
- **浏览器支持**（README 矩阵 ⚠️）：Chrome 76+ / Edge 79+ / **Firefox 103+ 全效果**；**Safari 15+ 部分：自动回退到 glassmorphism**（因为 `backdrop-filter: url()` 不可用）。
- **star**：110 ✅（forks 6；created 2025-12-22）

### A16. taehalim/liquid-glass（`@taehalim/liquid-glass`）

- **URL**：https://github.com/taehalim/liquid-glass ・ npm：https://www.npmjs.com/package/@taehalim/liquid-glass
- **作者**：taehalim
- **许可证**：MIT ✅
- **路线**：A（`backdrop-filter` + SVG 位移）
- **实现细节**：从 Inspira UI 的 Liquid Glass 组件抽出来，做成不依赖 Nuxt/Vue 的版本；用 `data-*` 属性配置（`radius/border/lightness/blend/xChannel/yChannel/alpha/blur/rOffset/gOffset/bOffset/scale/frost`）。
- **浏览器支持**：作者明确写「完整 SVG 位移背景效果在 Chromium 系最可靠；**Safari 与 Firefox 使用 CSS 回退**」⚠️
- **是否零依赖/零构建**：✅ 提供 CDN / no-build 用法（`esm.sh/@taehalim/liquid-glass/auto`）
- **star**：0 ✅（created 2026-05-19）

### A17. winaviation：liquid-glass-demo 与 liquid-web

- **URL**：https://github.com/winaviation/liquid-glass-demo（demo：https://winaviation.github.io/liquid-glass-demo/）・ https://github.com/winaviation/liquid-web
- **作者**：winaviation
- **许可证**：`liquid-web` = MIT ✅；`liquid-glass-demo` GitHub 未标注
- **路线**：A
  - `liquid-glass-demo`：把 kube 的 SVG Liquid Glass 示例移植成纯 HTML/CSS/JS，**用普通 `filter` 属性而不是 `backdrop-filter`**，因此 Firefox + Chrome 可用；作者在页面上直白写「**Safari 因为某些原因就是坏的**」⚠️，并提到透镜看起来是「缩小」而非「放大」（与 `backdrop-filter` 方向相反）。
  - `liquid-web`：把同一效果做成可分发 Web Component（`<liquid-glass>`），带 `blur / fallback-blur / refraction-scale / glass-thickness / specular-opacity / force-fallback / tint` 等属性。
- **浏览器支持**：`liquid-web` 明确「**非 Chromium 浏览器使用回退模糊；目前唯一支持在 `backdrop-filter` 里用 SVG 位移贴图的引擎是 Blink**」⚠️（作者还说明「用 `filter` 有个 hacky 的变通，但 GPU 开销大、复杂度高，我在 demo 里试过、这里暂不实现」）。
- **star**：`liquid-glass-demo` 31 ✅ / `liquid-web` 21 ✅

### A18. koirodev/liquid-web（npm `liquid-web`）

- **URL**：https://github.com/koirodev/liquid-web ・ demo：https://liquid.prismify.in
- **作者**：Vitaly Koiro
- **许可证**：MIT ✅
- **路线**：A
- **实现细节**：`new LiquidWeb('[data-liquid]', {...})`，选项 `scale/blur/saturation/aberration/mode`（`standard | polar | prominent | shader`），带事件系统与静态方法（`init/getInstance/__instances__`）。提供 Vue / React 入口。
- **包体积**：npm `unpackedSize` = **235,463 B** ✅；零依赖 ✅
- **浏览器支持**：未核实（README 未给矩阵；由 `mode` 选项与同类实现推断 Chromium 原生 + 其他回退，但**不做推断结论**）
- **star**：30 ✅（forks 3；created 2025-06-12）

### A19. lucasromerodb/liquid-glass-effect-macos —— 最早爆火的那份 demo

- **URL**：https://github.com/lucasromerodb/liquid-glass-effect-macos ・ CodeSandbox：https://codesandbox.io/p/sandbox/nn5q2y
- **作者**：lucasromerodb
- **许可证**：**GitHub 未标注 license 字段**（未核实）
- **路线**：A 混合用法 —— `.liquidGlass-effect { backdrop-filter: blur(3px); filter: url(#glass-distortion); }`，即**同时**用 `backdrop-filter` 做模糊、用普通 `filter` 引用 SVG 滤镜
- **实现细节**：SVG filter 用 `feTurbulence(fractalNoise)` → `feComponentTransfer`（gamma）→ `feGaussianBlur` → `feSpecularLighting` + `fePointLight` → `feComposite(arithmetic)` → `feDisplacementMap(scale 150)`。这是「噪声版」而非「SDF 透镜版」，物理精度不如 Aave 路线。
- **是否零依赖/零构建**：纯 HTML/CSS（JS 只做拖拽），直接开 `index.html` ✅
- **star**：827 ✅（forks 54；created 2025-06-09）
- **衍生**：alexerlandsson、lassiterda 等多个 CodePen 复刻（https://codepen.io/alexerlandsson/pen/GgJQEKE）

### A20. trusktr/html-liquid-glass —— `foreignObject` + `filter`（Safari 明确失效）

- **URL**：https://github.com/trusktr/html-liquid-glass ・ demo：https://trusktr.github.io/html-liquid-glass
- **作者**：Joe Pea（trusktr）
- **许可证**：GitHub 未标注（未核实）
- **路线**：**C→A 混合**：用 SVG `foreignObject` 装 HTML，对 `foreignObject` 内的 HTML 施加 SVG filter，以规避 `backdrop-filter` 的 Chromium 限制
- **浏览器支持**：作者原话「**目前 Chrome、Edge、Firefox 可用，Safari 不可用**」⚠️；已提交 [WebKit Bug 313914](https://bugs.webkit.org/show_bug.cgi?id=313914)（2026-05-02，Safari 26，Severity Blocker / Priority P2 / 状态 NEW / `rdar://176710209`）
- **是否零依赖/零构建**：单 HTML 文件 ✅
- **star**：4 ✅（created 2026-05-01）

### A21. Z1Code/glass-refraction（npm `glass-refraction`）

- **URL**：https://github.com/Z1Code/glass-refraction
- **作者**：Z1Code
- **许可证**：MIT ✅
- **路线**：A（设计系统形态：CSS 类 + React 组件 + 两个 SVG 折射 filter）
- **实现细节**：`<GlassFilters/>` 在根节点渲染隐藏 SVG，提供 `glass-refract`（scale 8）与 `glass-refract-strong`（scale 16）两个 `feTurbulence + feDisplacementMap` 滤镜；CSS 里 `filter: url(#glass-refract)`；三档 `.glass` / `.glass-card` / `.glass-pill`，带 shimmer 扫光、specular 呼吸高光、色散边缘。灵感来自 Apple Liquid Glass + **kube.io 的 SVG 折射研究**。
- **包体积**：npm `unpackedSize` = **64,639 B** ✅；零依赖 ✅（也可只用 CSS：`@import 'glass-refraction/css'`）
- **star**：38 ✅（created 2026-02-10）

### A22. exist08/liquid-glass-component（npm `liquid-glass-component`）

- **URL**：https://github.com/exist08/liquid-glass-component ・ playground：https://exist08.github.io/liquid-glass-component/
- **作者**：exist08
- **许可证**：MIT ✅（npm 页面）
- **路线**：A（SVG `feDisplacementMap` 折射，"not a blurred rectangle"）
- **实现细节**：噪声算法可选 `fbm | perlin | ridged | curl | value`，`textureSize` 默认 128，纹理每实例生成一次并复用；hover/wobble 用 CSS 或单条 rAF lerp。
- **包体积**：**~3 KB gzipped、零运行时依赖（除 React）**⚠️（npm：v1.1.4，MIT，周下载 31 ✅）
- **浏览器支持**：未核实
- **star**：1 ✅（created 2026-05-04）

### A23. Vue 生态三家（同属路线 A，但都走 `backdrop-filter` 路径）

| 项目 | URL | 许可证 | 实现要点 | 浏览器支持 | star |
| --- | --- | --- | --- | --- | --- |
| IVoyt/liqvued | https://github.com/IVoyt/liqvued | MIT ✅ | Canvas 实时生成位移贴图 → SVG `feDisplacementMap` → `backdrop-filter`；支持 **convex/concave/lip/bowl/bevel/saddle/ripple/noise/asymmetric 9 种表面剖面** + 中心放大 + glare 角度 | **Chrome/Edge/Opera 全效果；Safari/Firefox 模糊回退（`CSS.supports()` + UA 自动检测，回退时完全跳过 SVG 生成）** ⚠️ | 1 ✅ |
| YanAndFish/liquid-glass（`@yafh/liquid-glass`） | https://github.com/YanAndFish/liquid-glass | MIT ✅ | 动态位移贴图 + `feDisplacementMap`；**中心与边缘环参数分离**（模糊/饱和/位移/色散各自可调）+ 边缘高光角度/强度/颜色 + 内置 `GlassDebugPanel` 调试面板；CSS 内联进 JS | 未核实 | 1 ✅ |
| aslanon/liquid-glass-vue（`@aslanonur/liquid-glass-vue`） | https://github.com/aslanon/liquid-glass-vue | MIT ✅ | Vue 3 + Nuxt 3；props 与 `liquid-glass-react` 高度一致（`displacementScale/blurAmount/saturation/aberrationIntensity/elasticity/mode`），本质是 React 版的 Vue 移植 | 未核实 | 4 ✅ |
| Daisigu/vue-liquid-glass（`@daisigu/vue-liquid-glass`） | https://github.com/Daisigu/vue-liquid-glass | MIT ✅（README + npm） | Vue 3 组件 `<VGlass>` + 指令 `v-liquid-glass`；`feTurbulence + feDisplacementMap` + `backdrop-filter` 模糊 | 未核实（走 backdrop 路径，按同类规律应 Chromium 优先） | 3 ✅ |

### A24. Raya UI 的 liquid-glass（Vue/Nuxt 商业组件库中的一项）

- **URL**：https://www.raya-ui.com/docs/components/liquid-glass
- **作者**：Iman Mohamadi
- **许可证**：未核实（通过 `npx raya-ui@latest add liquid-glass` 分发源码）
- **路线**：A（backdrop 路径）但**实现写得非常清楚**：光线按 Snell 定律穿过曲面 bezel 折射，烘焙成 SVG 位移贴图，应用到 backdrop；入射光假设与背景正交，入射角就是表面切线的斜率（`thickness / bezelWidth` 缩放），横向位移 `height · tan(θ₁ − θ₂)`；位移大小只依赖到边框的距离，所以**只沿一条半径算 128 个采样再绕形状旋转**（8bit 通道本就表达不了更多），X 分量写进 R、Y 写进 G，128 为中性；最大幅值回填为 filter 的 `scale` 属性，因此 `refraction` 与 `aberration` 可以自由动画而不重建贴图。
- **浏览器支持**：作者明确 **Chromium only** —— 「把 SVG filter 当 `backdrop-filter` 用不属于 CSS 规范，只有 Chromium 实现；Safari 与 Firefox 下玻璃退化为霜面着色 + 边缘阴影，没有折射」⚠️

### A25. @ozcanyldzhn/liquid-glass-js（跨框架 Web Component）

- **URL**：https://www.npmjs.com/package/@ozcanyldzhn/liquid-glass-js
- **作者**：ozcanyldzhn
- **许可证**：MIT ✅
- **路线**：A + B（`engine="svg"` 位移贴图 / `engine="webgl"` 光线追踪）
- **实现细节**：原生 Web Component + Shadow DOM（每个实例生成唯一 SVG filter id，号称「同页无限个玻璃互不干扰」），属性 `width/height/radius/thickness/bezel/ior/tint-opacity/draggable/engine`；提供 Vue 3/Nuxt 3、React/Next.js、Svelte、Astro、Vanilla 包装。
- **包体积**：npm `unpackedSize` = **7,365,526 B** ✅（较大，因为它把 `three` 作为 dependency 打进去了：deps=1 `three`）
- **浏览器支持**：未核实
- **零构建**：✅（`unpkg` 引 CSS + module script 即可）

### A26. 其它路线 A 变体

- **`@hashintel/refractive`**（https://github.com/hashintel/hash，npm 包 0.0.4）：React HOC，用 SVG filter 喂 `backdrop-filter`；**官方明确「`backdrop-filter` + SVG filter 目前只有 Chrome 支持」** ⚠️，并建议给用户一个「完全折射 / 回退设计」的偏好开关。许可证 `(MIT OR Apache-2.0)` ✅，`unpackedSize` 87,647 B ✅，周下载约 4.9K ✅（npm 页面）。含 `filter.tsx`（整张位移图）与 `flexible-filter.tsx`（分块拼接，用于大面板）。
- **`refractive`**（https://github.com/Salnika/refractive，npm `refractive` 0.0.6）：基于 hashintel 版本重发，`renderMode: "auto"` 在 Chromium 用原生 `backdrop-filter: url(#filter)`，**Firefox/Safari 走 `fallbackMode`，默认 `"snapshot"`：把背景捕获进 canvas 再对图像施加同一套 SVG 位移/高光滤镜**（即路线 C 回退；也可选 `"simple"` 只做 CSS 模糊）。MIT ✅，`unpackedSize` 888,859 B ✅，`deps=1`。star 5 ✅。
- **`rdev/liquid-glass-react`**（https://github.com/rdev/liquid-glass-react，npm `liquid-glass-react` 1.1.1）：6.3k star 的「明星项目」，`mode` 可选 `standard | polar | prominent | shader`（`shader` 最精确但最不稳定）。star 6,375 ✅、forks 415 ✅、MIT ✅、npm 周下载 32,286 ✅、`unpackedSize` 180,339 B ✅。**注意：npm 最后更新 2025-06-11，已逾一年未发新版** ✅。README 未给浏览器矩阵（未核实），但由 `backdrop-filter` 路线推断为 Chromium 优先 —— 见 §6.4 待实测项。
- **`lucaperullo/simple-liquid-glass`**（https://github.com/lucaperullo/simple-liquid-glass，npm 5.4.0）：React 16.8–19 + Web Component；**iOS/iPadOS 自动切 WebGL 折射**（`LiquidGlassScene` 或 `backdropRef` 指向兄弟背景元素），Chromium 走 SVG 位移，桌面 Safari 走 CSS 边缘镜面放大，Firefox 走 DOM mirror。作者声称「唯一在 iPhone & Safari 上有真折射而非模糊回退的零依赖组件」⚠️。MIT ✅、零依赖 ✅、`unpackedSize` 4,261,797 B ✅、34 个版本、最后发布 2026-10-10 ✅。star 21 ✅。其 `refraction="lens"` 明确注明**改编自 `samasante/liquid-glass`**（MIT，第三方声明见 `THIRD_PARTY_NOTICES.md`）。
- **Outpace Studios「Liquid glass for the web」**（https://glass.outpacestudios.com/）：**文章+演示，未见开源库**。技术要点值得记录：用 Snell 定律 n=1.5 从曲面斜率算折射，累积成高度场，位移取该场的**梯度**（curl-free，因此不会在角上起皱或撕裂），R/G 存偏移、B 存边缘光；跨浏览器靠「**把 backdrop 再画一遍、反向定位 1:1 贴到透镜下、弯折副本**」；**关键 Safari 细节：位移贴图必须以 `blob:` URL 交给 filter，真 WebKit 会静默拒绝 `feImage` 里的 `data:` URI**；必须强制 `sRGB`；Safari 每次重建要换 filter id；折射副本必须先裁到透镜框再光栅化（否则全视口场景会让 filter 静默产出空白）；Safari 因为 filter 是软件光栅化，**只跑一遍位移**（去掉彩色边缘），Chromium 跑三遍+高光。
- **`de.aritro.xyz/glass`**（https://de.aritro.xyz/glass）：独立实现文章，记录了三个真实踩坑：① bezel 过宽导致整块玻璃都在位移（色散三遍 → 字形分裂成三个彩色副本）；② **8bit 里不存在真正的中性灰**（0.5 → 128/255 = 0.50196），三遍色散会让整个背景产生每通道错位的彩边；③ 用 alpha 遮罩 + `feComposite` 算术合成修补会在蒙版抗锯齿边缘出现清晰色环。结论：**原件绝不进 filter 管线，玻璃弯折的永远是一份被裁到透镜框内的副本（Aave 称之为 `refractionTarget`）**；文字可选中是因为副本 `pointer-events:none`。
- **Aave Labs《Building Glass for the Web》**（https://aave.com/design/building-glass-for-the-web）：**没有发布任何库**，但它是整条 A 路线的方法论权威出处。核心事实（多家库都引用）：`feDisplacementMap` + 运行时 PNG 位移贴图；**不从玻璃下面采样**，动的是内容自己的像素；Safari 按 filter id 缓存；**只算 1/4 贴图**（四重对称，镜像写入）；Safari 对 filter 源图有尺寸上限；specular pass 默认覆盖整个 filter region 导致成本按面积增长（Chromium 上限制到透镜大小会有亚像素闪烁，Safari 不会，所以他们在 Safari 只读透镜大小区域）；**`<video>` 是 Safari 唯一拒绝施加 SVG filter 的表面**（GPU 合成，像素从不进入 filter 管线）→ 视频播放器控件改用 WebGL；canvas 绘制的 QR 码同理交给 WebGL。

---

## 4. 路线 B 详述：WebGL / WebGPU / Three.js / GLSL 实时折射

### B1. naughtyduk/liquidGL（npm `liquid-gl`）

- **URL**：https://github.com/naughtyduk/liquidGL ・ 官网/演示：https://liquidgl.naughtyduk.com/
- **作者**：NaughtyDuk（主要贡献者 jrvanstone）
- **许可证**：**GitHub 标注 Other** ✅；npm registry `license: MIT` ✅；README 声明「非商业与商业用途均免费使用」⚠️ —— **条款原文未核实**，商用前务必读 LICENSE 文件。
- **路线**：B（WebGPU → WebGL2 → WebGL1 → CSS `backdrop-filter` 自动降级链）
- **实现细节**：把任意 fixed/sticky 元素变成折射玻璃面板；**用「离屏渲染」技术绕过 WebGL 不能读取实时屏幕像素的安全限制**（自带栅格化器，无运行时依赖）→ 因此能实时折射视频、文字动画；支持多层堆叠透镜（上层折射下层已折射的结果）、色散、冻结/液体交互（viscosity 粘滞位移）、染色、magnify、拖拽。
- **包体积**：npm `unpackedSize` = **350,933 B** ✅（5 个文件）；零依赖 ✅
- **浏览器支持**：作者称「桌面/平板/手机的**所有现代浏览器**」，WebGPU 可用时用 WebGPU，否则自动回退 WebGL2 → WebGL1 → CSS ⚠️；README 的支持表列 Chrome/Safari/Firefox/Edge 全部 Yes。
- **能力边界（官方表 ⚠️）**：实时折射静态内容 ✅ / 视频 ✅ / 文字动画 ✅ / **CSS 动画 ❌**。
- **是否零构建**：✅ 一个 CDN script（`npm install liquid-gl` 或浏览器脚本）
- **star**：921 ✅（forks 56；created 2025-06-21）；npm 周下载 1,923 ✅

### B2. AndrewPrifer/liquid-dom（`@liquid-dom/core|react|three|r3f|layout`）

- **URL**：https://github.com/AndrewPrifer/liquid-dom ・ 展示：https://liquid-dom-showcase.vercel.app
- **作者**：Andrew Prifer
- **许可证**：MIT ✅（仓库级）；**npm 上 `@liquid-dom/core|react|three|r3f` 的 `license` 字段为空** ✅，只有 `@liquid-dom/layout` 标 MIT ✅ —— 发版元数据有遗漏，使用时建议核对仓库 LICENSE。
- **路线**：B（WebGPU）+ C（HTML-in-Canvas 抓活 DOM）
- **实现细节**：monorepo 分层：`core`（命令式 DOM-backed scene graph + WebGPU 渲染器 + 可复用 glass core + 布局类）、`react`（React 19 绑定，`LiquidCanvas` 拥有 canvas）、`three`（把玻璃合成到 Three 的 **WebGPU** 渲染器之上）、`r3f`（React Three Fiber 桥）、`layout`（渲染器无关的 SwiftUI 风格布局引擎）。
- **浏览器支持**：渲染需要 `navigator.gpu`（WebGPU）；**DOM-backed `Html` 内容还需要实验性 HTML-in-Canvas API，目前只在 Chrome 的 `chrome://flags/#canvas-draw-element` 后面**；Three 集成需要 Three 的 **WebGPU 渲染器，而不是 WebGLRenderer** ⚠️。
- **包体积**：`@liquid-dom/core` `unpackedSize` 1,240,916 B / `react` 202,798 B / `three` 48,427 B / `r3f` 69,966 B / `layout` 421,161 B ✅（均 0.1.x/0.2.0，2026-05-29 最后发布）
- **star**：2,537 ✅（forks 122；created 2026-04-18）

### B3. iyinchao/liquid-glass-studio

- **URL**：https://github.com/iyinchao/liquid-glass-studio ・ demo：https://liquid-glass-studio.vercel.app/（国内镜像 https://liquid-glass.iyinchao.cn/）
- **作者**：iyinchao
- **许可证**：MIT ✅
- **路线**：B（WebGL2 / WebGPU 双后端，多 pass）
- **实现细节**：SDF 定义形状 + smooth merge（blob 融合）；多 pass 高斯模糊；折射、色散、Fresnel 反射、超椭圆形状、可调角度 glare、模糊遮罩、抗锯齿；背景支持图片与视频。
- **包体积**：未核实（未发布 npm）
- **浏览器支持**：需 WebGL2 或 WebGPU（未给版本矩阵）
- **是否零构建**：否（React + Vite 项目，需构建）
- **star**：533 ✅（forks 48；created 2025-06-20；最后 push 2026-06-26）

### B4. archisvaze/liquid-glass —— 双引擎示例（含你点名的 `webgl.html`）

- **URL**：https://github.com/archisvaze/liquid-glass ・ demo：https://liquid-glass-eta.vercel.app
- **作者**：archisvaze
- **许可证**：GitHub 未标注（未核实）
- **路线**：A（`index.html`）+ B（`webgl.html`）
- **实现细节**：
  | | `index.html`（SVG 版） | `webgl.html`（WebGL 版） |
  | --- | --- | --- |
  | 原理 | SVG `feDisplacementMap` + `backdrop-filter` | Three.js 全屏 shader |
  | 折射 | 基于物理的位移贴图 + 可调 IOR | 实时 GLSL 光线折射 |
  | 浏览器 | **Chrome/Chromium only** | **所有现代浏览器** |
  作者在 README 里直接给出矩阵：SVG 版 Chrome ✅ / Firefox ❌ / Safari ❌；WebGL 版三者全 ✅ ⚠️。作者致谢 chakachuk 的 CodePen 提供了最初的 glass-distortion filter 方案。
- **是否零构建**：✅ 克隆后直接打开 HTML
- **star**：797 ✅（forks 61；created 2025-06-11）

### B5. ybouane/liquidglass（`@ybouane/liquidglass`）

- **URL**：https://github.com/ybouane/liquidglass ・ demo：https://liquid-glass.ybouane.com/
- **作者**：ybouane
- **许可证**：MIT（npm registry ✅；GitHub 页面未标）
- **路线**：**B + C**：自己把 DOM 栅格化成纹理（**克隆子树 + 计算样式 + `foreignObject`**），再对每个玻璃元素裁出该位置场景 → 可选高斯模糊 → fragment shader 做折射、色散、Fresnel、多光源 Blinn-Phong 高光、内描边与投影。
- **实现细节**：注入一个子 `<canvas>` 显示 WebGL 输出；`LiquidGlass.init({root, glassElements, defaults})` 异步初始化，会先预取 webfont 并预捕获每个玻璃元素；`data-dynamic` 标记的内容每帧重捕获；参数含 `blurAmount/refraction/chromAberration/edgeHighlight/specular/fresnel/distortion/cornerRadius/...`。
- **包体积**：npm `unpackedSize` = **635,430 B** ✅；零运行时依赖 ✅
- **浏览器支持**：声明需要 **WebGL 1.0 + Canvas 2D + SVG `foreignObject`，实际覆盖所有常青浏览器（Chrome/Firefox/Safari/Edge）**，WebGL 上下文丢失会自动恢复 ⚠️
- **是否零构建**：✅ CDN：`https://cdn.jsdelivr.net/npm/@ybouane/liquidglass/dist/index.js`
- **star**：547 ✅（forks 40；created 2026-04-04）

### B6. Hla-aung/liquid-glass

- **URL**：https://github.com/Hla-aung/liquid-glass ・ demo：https://liquid-glass-five-ashy.vercel.app
- **作者**：Hla-aung
- **许可证**：MIT ✅
- **路线**：B + C（`html2canvas-pro` 实时采样 DOM 背景）
- **实现细节**：React/Next.js + Three.js + WebGL2 fragment shader；用 Snell 定律做 1D 折射光线追踪（128 采样）生成位移/高光贴图；**单个共享 WebGL2 上下文 + 统一渲染循环（`LiquidGlassProvider`）**驱动多个玻璃面板，避免上下文丢失与 GPU 抖动；6 种透镜剖面（convex squircle/circle、concave circle/squircle、lip circle/squircle）；hover/press 弹簧物理；Fresnel 与 specular 光照环；`snapshotScale` 可降采样（自动按 GPU 最大纹理尺寸与 **iOS Safari 限制**夹紧）。
- **包体积**：未核实（未发布 npm）
- **浏览器支持**：需 WebGL2（未给矩阵）
- **star**：0 ✅（created 2026-07-23）

### B7. Whynotmetoo/liquid-glass-canvas（npm `liquid-glass-canvas`）

- **URL**：https://github.com/Whynotmetoo/liquid-glass-canvas ・ demo：https://liquid-glass-canvas.carsonye.com
- **作者**：Whynotmetoo（Carson Ye）
- **许可证**：MIT ✅（npm registry）
- **路线**：B（**只折射 canvas/WebGL 源**）
- **实现细节**：把源 canvas 当 WebGL 纹理，用圆角矩形 SDF 透镜 + 边缘法线位移 + 色散 + tint + specular glint，在 GPU 上直接合成。两种模式：**Overlay 模式**（透明 WebGL canvas 覆盖在背景 canvas 上，自动跟踪 DOM 元素位置，适合常规 Web 应用）与 **Pass 模式**（`createLiquidGlassPass(gl, ...)` 直接在你的渲染管线里做折射，适合 Three.js/PixiJS 后处理）。低端设备/移动有低质量降级。
- **重要限制**：**它不折射 canvas 之外的任意 HTML DOM（文字、图片、div）** —— 这是作者写在 README 顶部的重要提示。
- **包体积**：npm `unpackedSize` = 44,704 B ✅；**依赖 `three`（deps=1）** ✅
- **star**：5 ✅（created 2026-06-29）

### B8. 其它 WebGL/WebGPU 实现（按用途分类）

| 项目 | URL | 许可证 | 实现细节 | 浏览器/备注 | star |
| --- | --- | --- | --- | --- | --- |
| Saqoosha/Spectral-Glass | https://github.com/Saqoosha/Spectral-Glass | Other ✅ | **WebGPU + WGSL 物理精确光谱色散**：按 Cauchy+Abbe 公式逐波长算 IOR（而不是常见的「R/G/B 三个 IOR」hack），用 CIE 1931 配色函数重建颜色；逐波长 Fresnel；形状含药丸/棱镜/立方体/波浪板/圆明亮式钻石（58 面 Tolkowsky 理想多面体，带 1–32 次 TIR 反弹链）；两遍渲染（廉价全屏背景 pass + 每个药丸一个 instanced 立方体代理网格） | 需 WebGPU（Chrome/Edge 120+、Safari 18+）；HTML-in-canvas 背景需 Chrome flag，否则只用 Picsum 图。**明确声明是技术 demo，不是库** | 6 ✅ |
| jeantimex/glass-effect-webgpu | https://github.com/jeantimex/glass-effect-webgpu | 未标注 | WebGPU + HIC；WGSL 管线渲染玻璃表面（折射/模糊/高光/阴影由共享 uniform buffer 控制）；按压拖拽的弹簧液体形变；预设 Circle/Rectangle/Switch/Slider/Split Menu/Player Controls；**有 HIC 时用 `copyElementImageToTexture()`，没有时回退 `html2canvas`**（后者在所有浏览器可用但不支持文字选中） | 需 WebGPU（Chrome 113+/Edge 113+，Firefox 需 flag）；HIC 需 Chrome Canary + `canvas-draw-element` | 65 ✅ |
| JohnDeved/hic-liquid-glass | https://github.com/JohnDeved/hic-liquid-glass | 未标注 | 同一组 Switch/Slider 各渲染两遍做像素级对比：**WebGL+GLSL（经 `three-html-render` polyfill 抓活 DOM）** vs `@hashintel/refractive`（CSS，仅 Chromium）。shader 是 hashintel bezel+refraction 数学的忠实移植 | WebGL 路径「所有现代浏览器」；CSS 路径仅 Chromium | 2 ✅ |
| StarKnightt/liquid-glass | https://github.com/StarKnightt/liquid-glass | MIT ✅ | **原生 WebGL2 手写 GLSL，单次全屏 pass、一次 draw call**；SDF 穹顶法线驱动折射/放大/色散/高光/Fresnel 边光/投影；CPU 弹簧模拟让透镜滞后、沿运动方向拉伸、停下时像水滴抖动；点击产生涟漪波包；空闲时沿 Lissajous 漂移 | 约 250 行 TS + 150 行 GLSL，全部 MIT；`npx shadcn@latest add` 或复制单文件；**需 WebGL2** | 15 ✅ |
| ektogamat/apple-liquid-glass | https://github.com/ektogamat/apple-liquid-glass | MIT（README 声明 ⚠️） | React Three Fiber 教学示例，用 mesh 实现 Apple Liquid Glass | 作者自己承认「用 mesh 做性能会下降」，计划改成单 draw call 的 UV 扭曲 shader；需 WebGL | 155 ✅ |
| rxing365/html-liquid-glass-effect-webgl | https://github.com/rxing365/html-liquid-glass-effect-webgl | 未标注 | WebGL + 自定义 shader；**实时用 JS+GPU 计算组件法线**以支持动态调整形状与折射参数；实时折射 + 边缘反射 + 磨砂模糊层 | 作者提示：若形状固定，可预计算法线贴图 + SVG filter，从而**完全不需要 WebGL 和 JS** | 31 ✅ |
| ShengzhiWu/liquid-glass | https://github.com/ShengzhiWu/liquid-glass | MIT ✅ | Three.js + 粒子系统 + **metaball 算法**形态 + 折射与色散，GPU 加速 | demo：https://shengzhiwu.github.io/liquid-glass | 20 ✅ |
| i4w7w4a/Liquid_Prnc_Glass | https://github.com/i4w7w4a/Liquid_Prnc_Glass | MIT ✅ | Three.js + GLSL 视频/图像边缘折射「光学实验室」；IOR、edgeThickness、dispersion、cornerRadius、shape 类型、flow 扰动等完整参数链；支持录制与 WebCodecs/Mediabunny 导出 MP4；可生成集成说明 Markdown | 明确声明只做 shader 光学，不做 CSS blur 替代 | 13 ✅ |
| @ozcanyldzhn/liquid-glass-js（`engine="webgl"`） | https://www.npmjs.com/package/@ozcanyldzhn/liquid-glass-js | MIT ✅ | 同一 Web Component 可切 SVG 或 WebGL「光线追踪」引擎 | 依赖 three | — |
| RuslanGabbasov/react-liquid-glass（`react-liquid-glass-hook`） | https://github.com/RuslanGabbasov/react-liquid-glass | MIT（npm ✅） | **WebGPU**：SDF 折射边缘（真实 2D 折射，不是位图遮罩）+ Fresnel 边光 + 边缘 RGB 分离 + 内部用 CSS `backdrop-filter: blur()`；全分支无 `if/for` 的 branchless shader | **明确「需 Chrome 113+ 或 Edge 113+ 且启用 WebGPU」**；npm 周下载 3、v1.0.0、2026-07-24 首发 | 0 ✅ |
| pmndrs/drei：`MeshTransmissionMaterial` | https://github.com/pmndrs/drei | MIT ✅ | three.js `MeshPhysicalMaterial` 的加强版：色散（`chromaticAberration` 默认 0.03）、噪声 roughness、各向异性模糊、扭曲/时间扭曲；**用 FBO 把场景从玻璃物体视角渲一遍**，每个透射物体一次额外 pass（成本高）；`transmissionSampler`/`buffer` 可共享纹理 | R3F 生态标准方案；**它是 3D 场景内的玻璃物体**，不是网页 UI 玻璃 | 9,958 ✅ |
| pmndrs/drei：`MeshRefractionMaterial` | 同上（drei 文档） | MIT ✅ | 用 envMap/CubeCamera 做玻璃/钻石折射，`bounces`（默认 2）、`ior`（默认 2.4）、`aberrationStrength`、`fastChroma` | 同上，需 envMap 或 CubeCamera | — |
| paper-design/shaders（`FlutedGlass`、`LiquidMetal`） | https://github.com/paper-design/shaders ・ https://shaders.paper.design/fluted-glass | **Apache-2.0** ✅ | 零依赖 canvas/WebGL shader 合集；`FlutedGlass` 对**图片**做条纹/棱纹折射（`shape: pattern/wave/lines/linesIrregular/zigzag`，`distortionShape: prism/lens/contour/cascade/flat`） | npm `@paper-design/shaders-react` 0.0.81 `unpackedSize` 430,987 B ✅、周下载量级较高；**是图像滤镜，不折射活 DOM** | 3,695 ✅ |
| mihailt/r3f-effects-3d-glass | https://github.com/mihailt/r3f-effects-3d-glass | 未标注 | R3F + Valtio 的 3D 玻璃环教学 demo（`MeshTransmissionMaterial`） | 教学示例 | 1 ✅ |

---

## 5. 路线 C 详述：快照（html2canvas / foreignObject / HIC）+ 位移贴图或着色器

> 路线 C 的本质：**GPU/着色器无法读取任意 DOM 像素（浏览器安全模型不允许）**，所以要么用 SVG `foreignObject` 让浏览器自己把 DOM 画成图，要么用 html2canvas 之类的 JS 光栅化器，要么用浏览器新给的 HTML-in-Canvas API。这也是 [W3C SVGWG issue #1142](https://github.com/w3c/svgwg/issues/1142) 里被点名的四条路径之一。

### C1. famence/aqualens（`@aqualens/core`）

- **URL**：https://github.com/famence/aqualens ・ demo：https://famence.github.io/aqualens/
- **作者**：famence
- **许可证**：MIT ✅
- **路线**：C + B（`html2canvas-pro` 快照 → WebGL2 渲染）
- **实现细节**：选定一个 snapshot root → 需要时捕获该区域 → **一个共享 WebGL 上下文**画出页面上所有玻璃元素（lens），保证一致的性能与单一捕获管线；CSS 的 `border-radius` 定义轮廓、半透明 `background-color` 推断 tint。参数 `refraction:{thickness, factor}`、`glare:{factor, range}`、`blurRadius`、`blurEdge`、`resolution`。内容/布局变化后要手动 `captureSnapshot()`。
- **依赖**：`html2canvas-pro` 是 peer dependency（**必须**自行安装）✅
- **包体积**：`@aqualens/core` npm `unpackedSize` = **322,656 B** ✅；11 个版本；最后发布 2026-05-01 ✅
- **star**：0 ✅（forks 0；created 2026-03-24）
- **Safari/iOS 提示**：需 WebGL2；快照路线的通用限制见 §6.3。

### C2. aliajafari/Liquid-Glass-with-WebGL

- **URL**：https://github.com/aliajafari/Liquid-Glass-with-WebGL ・ demo：https://aliajafari.github.io/Liquid-Glass-with-WebGL/
- **作者**：aliajafari
- **许可证**：**Other**（GitHub 标注 ✅，条款原文未核实）
- **路线**：C + B
- **实现细节**：① `html2canvas` 快照 `container`；② 裁出玻璃下方区域上传为 WebGL 纹理；③ `fragment.glsl` 渲染（圆角 SDF 裁剪 + 透镜扭曲 + 高斯模糊 + frost 噪声 + 边缘光 + 色散）；④ WebGL2 缺失或捕获失败 → 显示 CSS `fallback` 元素。用 `ResizeObserver` 同步尺寸；`performance.targetFps` 节流；`effect` 参数用 0–100 的 UI 友好区间由 `config.js` 映射到 shader uniform。
- **依赖**：**必须先引入 `html2canvas`（CDN 或打包）**；需要 WebGL2
- **已知限制（作者列出）**：跨域视频/iframe 受 html2canvas 能力限制；高 DPR + shader 模糊对弱设备较重；**大 DOM 的快照很贵，只在 resize 或玻璃移动时跑**；玻璃背后的内容变了要**手动调 `api.refresh()`**，不会自动更新。
- **star**：9 ✅（created 2026-06-01）

### C3. 6iedog/liquid-canvas（`@liquid-canvas/core`）

- **URL**：https://github.com/6iedog/liquid-canvas ・ 站点：https://github.6iedog.com/liquid-canvas
- **作者**：6iedog
- **许可证**：MIT（npm registry ✅；GitHub 未标注）
- **路线**：**C 三层渐进增强 + A**：`NativeAdapter`（HTML-in-Canvas）→ `HTML2CanvasAdapter`（html2canvas + WebGL）→ `CSSAdapter`（`backdrop-filter` + SVG）
- **实现细节**：插件式 GLSL shader 系统；内置 `liquid-glass`（折射+色散+Fresnel+高光）与 `frosted-glass`（模糊+着色+饱和）；**多张卡片共享同一份 html2canvas 快照缓存**（每个背景只付一次捕获成本）；`backgroundTarget` 可用另一个元素的 `background-image` 当玻璃纹理；强制 `adapter:"native"` 在不支持的浏览器会自动降级到 html2canvas；提供 React（`@liquid-canvas/react`）与 Vue（`@liquid-canvas/vue`）绑定。
- **浏览器支持矩阵（README ⚠️）**：
  | 浏览器 | Native (HIC) | html2canvas | CSS |
  | --- | --- | --- | --- |
  | Chrome 138+ 带 flag | ✅ | ✅ | ✅ |
  | Chrome 稳定版 | ❌（自动→html2canvas） | ✅ | ✅ |
  | Edge / Safari / Firefox | ❌（自动→html2canvas） | ✅ | ✅ |
- **包体积**：`@liquid-canvas/core` npm `unpackedSize` = 409,415 B ✅，零依赖 ✅，8 个版本，最后发布 2026-07-03 ✅
- **star**：0 ✅（created 2026-07-02）

### C4. repalash/three-html-render（HTML-in-Canvas polyfill —— 路线 C 的基础设施）

- **URL**：https://github.com/repalash/three-html-render ・ 文档：http://repalash.com/three-html-render/
- **作者**：repalash（threepipe / kite3d 作者）
- **许可证**：MIT ✅
- **路线**：C（把活 HTML 渲染成 WebGL/WebGPU/2D 纹理）
- **实现细节**：实现 [WICG HTML-in-Canvas](https://github.com/WICG/html-in-canvas) 提案的 polyfill：**有原生 `texElementImage2D` / `copyElementImageToTexture` 时走快路径，否则回退到 SVG `foreignObject` 光栅化**；还有 pseudo-clipping 等实用特性。
- **关键意义**：**它让「HIC 只有 Chrome flag 才有」这个限制被绕过** —— 项目声称在 Safari、Firefox、iOS、Android 都能工作（不是 Chrome Canary 专属）⚠️。
- **包体积**：npm `unpackedSize` = 292,214 B ✅；零依赖 ✅；最后发布 2026-04-13 ✅
- **star**：178 ✅（forks 10；created 2024-06-06；最后 push 2026-04-20）

### C5. 快照类工具与相关库

| 项目 | URL | 许可证 | 作用与要点 | 体积/依赖 | star 或下载 |
| --- | --- | --- | --- | --- | --- |
| html2canvas-pro | https://github.com/yorickshan/html2canvas-pro | MIT ✅ | html2canvas 的现代维护分支；支持 `color()`/`lab()`/`lch()`/`oklab()` 等现代颜色函数、`backdrop-filter` 等。**aqualens 与 Hla-aung 都选它而不是原版 html2canvas** | `unpackedSize` 5,137,821 B ✅，零依赖 ✅，最后发布 2026-10-07 ✅ | 未核实（未抓 star） |
| html2canvas（原版） | https://github.com/niklasvh/html2canvas | MIT ✅ | 经典 DOM 截图库；aliajafari 的库直接 CDN 引它 | `unpackedSize` 3,379,055 B ✅，2 个依赖，**最后发布 2025-11-13**（主线久未更新）✅ | 未核实（未抓 star） |
| trusktr/html-liquid-glass | https://github.com/trusktr/html-liquid-glass | 未标注 | 用 `foreignObject` 承载活 HTML 并被 SVG filter 折射（**Safari 失效**，见 A20 与 WebKit 313914） | 单 HTML ✅ | 4 ✅ |
| Salnika/refractive | https://github.com/Salnika/refractive | MIT ✅ | Chromium 用原生 `backdrop-filter: url()`；**Firefox/Safari 默认 `fallbackMode:"snapshot"`——把背景抓进 canvas，再对这张图施加同一套 SVG 位移/高光滤镜**（`snapshotMaxFps` 默认 30，`snapshotRoot` 默认 `document.body`） | `unpackedSize` 888,859 B ✅ | 5 ✅ |
| lucaperullo/simple-liquid-glass | https://github.com/lucaperullo/simple-liquid-glass | MIT ✅ | 「HTML 捕获」渲染器已内置于包中（无需额外安装），iOS 自动 WebGL；有打包体积预算与 Chromium/Firefox/WebKit 的浏览器集成测试 | `unpackedSize` 4,261,797 B ✅、零依赖 ✅ | 21 ✅ |
| JohnDeved/hic-liquid-glass | https://github.com/JohnDeved/hic-liquid-glass | 未标注 | 用 `three-html-render` polyfill 抓 DOM → 喂 GLSL；与 CSS 版并排对比 | 需构建 | 2 ✅ |
| jeantimex/glass-effect-webgpu | https://github.com/jeantimex/glass-effect-webgpu | 未标注 | HIC 优先、**`html2canvas` 兜底**；兜底模式在所有浏览器可用但**不支持文字选中** | 需构建 | 65 ✅ |
| naughtyduk/liquidGL | https://github.com/naughtyduk/liquidGL | Other / npm MIT | **自带栅格化器**（不是 html2canvas），因此零依赖且能实时折射视频与文字动画 | `unpackedSize` 350,933 B ✅ | 921 ✅ |
| ybouane/liquidglass | https://github.com/ybouane/liquidglass | MIT（npm） | 自带 DOM→纹理管线（克隆 + 计算样式 + `foreignObject`） | `unpackedSize` 635,430 B ✅ | 547 ✅ |

---

## 6. 跨路线专题

### 6.1 浏览器支持矩阵汇总（按「能否真的看到折射」归类）

| 方案类别 | Chromium | Safari / iOS | Firefox | 决定性原因 |
| --- | --- | --- | --- | --- |
| `backdrop-filter: url(#svg)`（最流行、也最坑） | ✅ 折射 | ❌ 只有模糊/什么都没有 | ❌ 只有模糊 | WebKit Bug 245510；Firefox 未实现该组合 |
| `filter: url(#svg)` 作用于**元素自身/副本** | ✅ | ✅（若 `feImage` 可用，见 §6.4） | ✅ | `filter: url()` 是三大引擎都实现的通用形式 |
| WebGL/WebGPU 纹理折射 | ✅ | ✅ | ✅（WebGPU 仍需 flag/较新版本） | 与 CSS 能力无关，但只能折射「能变成纹理的东西」 |
| 快照（html2canvas） + 着色器/位移 | ✅ | ✅ | ✅ | 与浏览器能力基本无关；受 CORS 图片、字体内联、性能限制 |
| `foreignObject` + SVG filter | ✅ | ❌（WebKit 313914，NEW） | ✅ | filter 不作用于 foreignObject 内的 HTML |
| HTML-in-Canvas（HIC）原生 | ⚠️ 仅 `chrome://flags/#canvas-draw-element` | ❌ | ❌ | 实验 API；用 `three-html-render` polyfill 可绕过 |
| `-moz-element()` | ❌ | ❌ | ✅ | Gecko 独有 |

### 6.2 「纯前端 / 可离线 / 无后端」评估

**结论：三大路线全部满足纯前端、可离线、无后端。** 没有任何一个方案需要服务器；所有位移贴图都是运行时用 canvas 算出来的，所有折射都在本地 GPU/CPU 完成。

需要单独注意的「离线」细节：

1. **`feImage` 的贴图来源必须可离线**：`data:` URI 天然离线；`blob:` 也离线（且据 Outpace Studios，`blob:` 在 WebKit 反而更可靠 ⚠️）；**不要引用远程 URL**，否则离线即失效。
2. **CDN 引入 = 非离线**：`unpkg` / `jsdelivr` / `liquidglass.dev/lib/*.js` 这类做法必须自托管才能在离线环境使用。好消息是绝大多数库都提供「复制文件」或 npm 自托管路径（`liquidglass.dev`、`rizroze`、`deepika-builds`、`StarKnightt`、`archisvaze`、`glasskit` 都可以直接拿到源文件）。
3. **快照路线的离线/安全限制**（`@surdeddd` 文档 ✅ 明确列出）：**没有 CORS 头的跨域图片、无法内联的 webfont 不会出现在折射纹理里**；`html2canvas` 也无法捕获部分 iframe/视频。
4. **字体**：`liquidglass.dev` / `openglass` 之类在初始化时会预取 webfont（`ybouane` 的库也是），离线环境要确保字体本地可用。
5. **WebGPU/HIC 的可用性而非网络**才是路线 B/C 的真实门槛。

**选型建议（针对「跨浏览器 + 纯前端 + 离线」）**：

| 需求 | 首选 | 理由 |
| --- | --- | --- |
| 要真折射、要文字可选中、要三端一致、面积不大（控件/卡片/导航） | `gentpan/liquidglass`（MIT、零依赖零构建、有 Safari/Firefox 实测声明）或 `samasante/liquid-glass`（WebKit 修正做得最细） | 唯一不依赖 flag、三端都有明确声明的架构 |
| 想「一套配置切引擎」、需要兜底 | `amnn-in/glasskit`（`svg-clone` / `webgl` 可切）或 `Surdeddd/liquidglassjs`（能力分级路由最系统） | 出错时能一行切到可用路径 |
| 背景是图片/视频、玻璃浮在上面 | `archisvaze` 的 `webgl.html` 思路 / `naughtyduk/liquidGL` / `ybouane/liquidglass` | 视频折射在 Safari 必须走 WebGL |
| 背景是 canvas / Three.js 场景 | `Whynotmetoo/liquid-glass-canvas`（Pass 模式可直接插进现有管线） | 专门为此设计 |
| 必须折射「任意活 DOM」且不介意快照 | `famence/aqualens`、`6iedog/liquid-canvas`、`Salnika/refractive` | 三端可用，代价是静态纹理/性能/可访问性 |
| 想自己实现（最灵活） | 读 Aave《Building Glass for the Web》+ 抄 `samasante/BROWSERS.md` 的 4 条 WebKit 修正 | 这两份是全部工程细节的浓缩 |

### 6.3 Safari / iOS 失效原因清单（带证据）

| # | 现象 | 原因 | 证据来源 |
| --- | --- | --- | --- |
| 1 | `backdrop-filter: url(#svg)` 什么都不画 | WebKit 未实现 SVG filter 作为 backdrop filter | WebKit Bug 245510（被 Amir、hashintel、simple-liquid-glass 等多家引用）✅ |
| 2 | `feImage` 加载失败 / 整个位移失效 | **`data:` URI 在真 WebKit 中被静默拒绝**（`blob:` 才可靠）；但也有实现者报告 Safari 26 下 `feImage` **任何源**都不渲染 🔴 | Outpace Studios 文章 ⚠️ vs `eamonliu/vitrio` README ⚠️ |
| 3 | 玻璃动一下就不动了 / 画面冻结 | WebKit **按 filter id 缓存输出**，同一 id 换了贴图仍返回旧帧 → 每次更新必须换新 id | Aave 文章 ✅、`samasante/BROWSERS.md` ✅、`openglass` ✅、`liquid-glass-js`（CodePen）✅ |
| 4 | 大块玻璃碎成块或整体消失 | WebKit 对 filter **源图尺寸有上限**（且随版本/平台变化）→ 折射副本必须先裁到透镜框 | Aave 文章 ✅、`liquidglass.dev` 文档 ✅、`samasante` ✅ |
| 5 | 折射结果整体错位一点点 | WebKit 的 `feGaussianBlur` 会把输出偏移约半径的一小部分 → **不要在 filter 内做模糊**，改为对源 DOM 做 CSS blur | `openglass` README ✅ |
| 6 | 位移与色散突然消失（只剩模糊） | 被 filter 的源里**嵌套了 CSS `filter`/`backdrop-filter`**，WebKit 会静默放弃外层位移 | `openglass` README ✅ |
| 7 | 加了 `transform: scale()` 后 filter 不生效 | Safari 不会对**被 transform 缩放的子树**施加 filter | `liquid-glass-js` CodePen 注释 ✅ |
| 8 | 视频折射完全没反应 | **Safari 不把播放中的 `<video>` 交给 SVG filter 管线**（GPU 合成，像素从不进入 filter） | Aave ✅、`samasante` ✅、`Amir-Abushanab` ✅、`liquidglass.dev` ✅、`PallavAg` ✅ |
| 9 | `foreignObject` 里的 HTML 折射失效 | WebKit 不支持对 `foreignObject` 内 HTML 应用 SVG filter | WebKit Bug 313914（NEW，Safari 26，`rdar://176710209`）✅ |
| 10 | 高分辨率下发虚 | WebKit **不做 filter 超级采样**，2× 源会撞上源图尺寸上限并静默丢弃色散/高光 pass → Safari 强制 1× | `samasante/BROWSERS.md` ✅ |
| 11 | iOS 上 `html2canvas` 快照纹理过大 | iOS Safari 有 GPU 最大纹理尺寸限制 | `Hla-aung` README（`snapshotScale` 自动夹紧到 GPU 与 iOS Safari 限制）✅ |
| 12 | 性能骤降 | WebKit 的 SVG filter 是 **CPU 光栅化**（Blink 走 GPU）→ 大玻璃、动态背景、多 pass 色散都吃不消，Safari 上通常要退到单 pass | `@surdeddd` 文档 ✅、Outpace Studios ⚠️ |

### 6.4 冲突声明与「必须实测」清单 🔴

调研中出现**互相矛盾**的声明，写进报告时必须并列，不能替任何一方下结论：

1. **`feImage` 在 Safari 到底能不能用？**
   - 说「不能用」：`eamonliu/vitrio` —— 「WebKit（Safari 及所有 iOS 浏览器）**完全不渲染 `feImage`**，对 Safari 26 实测：静态标记、动态 DOM、`data:`/`blob:`/`http:` 源全部得到空结果」。
   - 说「能用（但要 `blob:`）」：Outpace Studios —— 「真 WebKit 会静默拒绝 `feImage` 里的 `data:` URI，**`blob:` 到处都能加载**」。
   - 说「能用」：`gentpan/liquidglass`（声明在 Safari 27 上截图比对通过）、`samasante`（声明 WebKit 全项 ✅ 并有 WebKit 专用修正）、`openglass`、`tomagranate`、`Amir-Abushanab`（主路径就是 `filter: url()`）。
   - **待实测**：同一张位移贴图分别以 `data:` / `blob:` / 内联 `<image>` 三种方式喂 `feImage`，在 Safari 桌面 + iOS 上各跑一遍。
2. **`rdev/liquid-glass-react` 的真实浏览器支持**：6.3k star、下载量最大的项目，但 README 未给矩阵（未核实），且 npm 最后更新停在 2025-06-11 ✅。**待实测**：它到底是 Chromium-only 还是真跨浏览器。
3. **`Safari 版 `backdrop-filter` 是否「部分可用」**：`nikdelvin` 写 Safari 15+「部分支持（自动回退）」，`yurkagon` 写 Safari 16+「简化回退（噪声+模糊，无位移）」，而 Aave/Amir 明确说 Safari「能解析但什么都不画」。三者并不完全一致，实际观感可能因是否叠加了 CSS `blur()` 而不同。
4. **`feTurbulence` 型滤镜（lucasromerodb 血统）在 Safari 的表现**：这一支（CodePen 上流传最广的版本）多数没有跨浏览器声明，**待实测**。

### 6.5 「Chromium 独有增强」清单（跨浏览器方案应当把它们当作可选加分项，而不是依赖项）

- `backdrop-filter: url(#svg)`（折射任意活背景）；
- SVG filter 超级采样（`filterResolution > 1`）；
- HTML-in-Canvas（`drawElementImage2D` / `texElementImageToTexture` / `copyElementImageToTexture` / `requestPaint`）—— 需 `chrome://flags/#canvas-draw-element`；
- 原生 HTML-in-Canvas 的 `layoutsubtree` 属性（让 canvas 子元素参与布局与命中测试，从而保住文字选中）。

---

## 7. 未能核实的字段（诚实清单）

- `samasante/liquid-glass` 的 **star 数**：抓取的仓库页正文未展示 stars 区块 → 未核实。
- 以下仓库 **GitHub 页面未标注 license 字段**（npm 有则可交叉参考）：
  - `archisvaze/liquid-glass`、`lucasromerodb/liquid-glass-effect-macos`、`trusktr/html-liquid-glass`、`winaviation/liquid-glass-demo`、`Deepika` 之外的多家 → 使用前请自行确认；
  - `ybouane/liquidglass`、`huozhi/vaso`、`6iedog/liquid-canvas`、`RuslanGabbasov/react-liquid-glass`、`Daisigu/vue-liquid-glass`、`ektogamat/apple-liquid-glass`（README 声明 MIT ⚠️）→ GitHub 无字段，**npm registry 标 MIT** ✅；
  - `naughtyduk/liquidGL`、`aliajafari/Liquid-Glass-with-WebGL`、`Saqoosha/Spectral-Glass`、`DevBehindYou/LiquidLens`、`hashintel/hash` → GitHub 标 **Other**，**条款原文未核实**（我尝试直接抓 `raw.githubusercontent.com` 上的 LICENSE 文件时网络请求失败）；其中 `liquidGL` 的 npm 元数据写 MIT，与 GitHub 的 Other 不一致，商用前请务必读原文。
- `h2c`、`html2canvas`、`html2canvas-pro` 的 **star 数**未抓取（本次只取了 npm 元数据）。
- Vue 生态三家（`liqvued`、`@yafh/liquid-glass`、`@aslanonur/liquid-glass-vue`、`@daisigu/vue-liquid-glass`）、`exist08/liquid-glass-component`、`koirodev/liquid-web`、`@ozcanyldzhn/liquid-glass-js` 的**浏览器支持矩阵**：README 未给 → 未核实（**不做规律推断**）。
- Raya UI 组件的 **license**：未核实（通过 CLI 分发源码）。
- 所有「包体积」若写的是 npm `unpackedSize`，那是**解压后的总字节数**（含多格式产物、类型声明、有时含 Source Map），**不等于** min+gzip 体积；只有项目自述的 min/gzip 数字才标 ⚠️。

---

## 8. 方法论与参考出处（读这几篇等于读懂整条赛道）

1. **Aave Labs — Building Glass for the Web**：https://aave.com/design/building-glass-for-the-web
   路线 A 的权威出处（**未发布开源库**）。若只读一篇，读这篇：为什么 `backdrop-filter` 路线不可行、位移贴图怎么生成、Safari 的 4 个坑、为什么视频必须走 WebGL。
   第三方提要版：https://index.chele.bi/r/aave-building-glass-for-the-web/
2. **kube.io — Liquid Glass in the Browser: Refraction with CSS and SVG**（2025-10-04）：https://kube.io/blog/liquid-glass-css-svg/
   从 Snell–Descartes 定律推导到位移贴图的第一性原理教程；作者本人也标注「交互 demo 目前仅 Chrome 可用（因为 SVG filter 作 backdrop-filter）」。`winaviation/*` 与 `Z1Code/glass-refraction` 都源自它。
3. **Outpace Studios — Liquid glass for the web**：https://glass.outpacestudios.com/
   把「为什么必须折射副本而不是折射 backdrop」讲得最清楚的一篇，并给出 `blob:` vs `data:` 的 WebKit 差异与各引擎性能分级。
4. **aritro — design engineering / glass**：https://de.aritro.xyz/glass
   三个真实 bug 的复盘（bezel 过宽、8bit 没有真正的中性灰、`feComposite` 在抗锯齿边缘产生色环），以及「原件永不进 filter 管线」的架构结论。
5. **W3C SVGWG issue #1142**：https://github.com/w3c/svgwg/issues/1142
   标准层面的提案：为 filter effects 定义可互操作的 backdrop 输入；正文系统列出了现有四条路径（`backdrop-filter: url()` / 克隆 + `filter` / WebGL-WebGPU / 纯 blur）的优劣与安全模型。
6. **WebKit 相关 bug**：[245510](https://bugs.webkit.org/show_bug.cgi?id=245510)（`backdrop-filter: url()` 不支持 SVG filter）、[313914](https://bugs.webkit.org/show_bug.cgi?id=313914)（SVG filter 不作用于 `foreignObject` 内 HTML，NEW）。
7. **samasante/liquid-glass 的 `BROWSERS.md`**：https://github.com/samasante/liquid-glass/blob/main/BROWSERS.md
   一份可直接抄的「WebKit 专项修正清单」（1× filter、仅形状触发贴图重建、id 版本递增、specular 采样顺序）。**实证水平最高的细节来源。**
8. **Surdeddd/liquidglassjs 的 `docs/browser-support.md`**：https://github.com/Surdeddd/liquidglassjs/blob/main/docs/browser-support.md
   逐引擎的后端选择、特性探测而非版本门限、以及快照路线的 CORS/字体限制说明。

---

## 附录 C 在线 Demo / 生成器 / 权威文章 / Web 规范现状

# 仿 iOS 26 液态玻璃（Liquid Glass）Web 侧调研 · Part 3
## 在线 Demo / 生成器 / 权威文章 / 平台现状与坑

> 调研时间：2026-10-15（Asia/Hong_Kong）
> 调研范围：可直接打开体验的在线 Demo、可视化调参 / 代码生成器、权威技术文章与教程、`backdrop-filter: url()` 与 `feDisplacementMap` / `feImage` 的浏览器平台现状与已知坑。
> 约束遵守说明：**未调用 `api.github.com`**。所有 URL 均经实际抓取（见下方「抓取标记」）；抓不到的明确写「未能核实」，不编造链接与 bug 编号。

### 抓取标记（可信度图例）

| 标记 | 含义 |
| --- | --- |
| ✅ 直抓 | 用 `web_fetch` 直接 HTTP 抓取成功（HTTP 200），正文已读到 |
| 🔶 Exa 抓 | 用 `mcp__exa__web_fetch_exa` 或 `mcp__exa__web_search_exa`（外部爬虫侧）拿到页面正文 / 代码 |
| ⚠️ 403 | 目标站对直接抓取返回 403（Cloudflare 挑战），仅通过 Exa 侧拿到内容 |
| ❌ 未能核实 | 本次抓取失败，无法确认内容与可用性 |

> 说明：CodePen 对 `web_fetch` 与 `curl` 类直接访问统一返回 **HTTP 403 + Cloudflare 挑战页**（已实测 `codepen.io/chakachuk/`、`codepen.io/chakachuk/pen/QwbaYGO`、`codepen.io/daftplug/pen/QwbaYGO`）。这些 Pen 的**真实内容与代码**是通过 Exa 侧抓取确认的，链接本身有效，但请在浏览器中自行复验可访问性。

---

# 一、在线 Demo / Playground（可直接打开看到折射效果）

## 1.1 第一梯队：真正做了「边缘折射」而非只是磨砂

### 1) chakachuk — Pure CSS iOS 26 Liquid Glass Effect
- URL：https://codepen.io/chakachuk/pen/QwbaYGO ⚠️ 403（Exa 抓到同一 Pen 的完整编辑器结构与标题）
- 备用同 slug 路径：https://codepen.io/daftplug/pen/QwbaYGO ⚠️ 403（Exa 抓到，标题完全一致：`Pure CSS iOS 26 Liquid Glass Effect`）
- **效果描述**：一个玻璃按钮 / 容器的纯 CSS 折射，边缘有明显的位移扭曲 + 高光描边。这是社区里被引用最多的「原始玻璃扭曲 filter 配方」之一。
- **技术**：SVG `feTurbulence`（`fractalNoise`）产生噪声图 → `feDisplacementMap` 位移；CSS `backdrop-filter` + `filter: url(#...)` 双层叠加。
- **可复制代码**：✅ 可以。CodePen 公开 Pen，可直接 View Code / Fork。
- **归属提示**：archisvaze 的 README 原文致谢「Thanks to **chakachuk's CodePen demo** for the original glass-distortion filter setup that kicked this off」；DEV.to 上也有评论直接指向 `codepen.io/chakachuk/pen/QwbaYGO`。但同一 slug 在 `daftplug` 路径下也返回同名 Pen——**CodePen 的 `/pen/<slug>` 会解析到 Pen 本体而忽略用户名段**，因此请以 Pen slug `QwbaYGO` 为准，作者署名存在歧义。

### 2) archisvaze/liquid-glass — 交互式 iOS 26 玻璃 Demo（SVG + WebGL 双引擎）
- 在线 Demo：https://liquid-glass-eta.vercel.app/ 🔶 Exa 抓（标题 `Liquid Glass for the Web: iOS 26 Glass Effect in CSS and SVG`，作者 Archis Vaze）
- 源码仓库页面：https://github.com/archisvaze/liquid-glass 🔶 Exa 抓（README + `webgl.html` 完整源码）
- **效果描述**：左侧控制面板可实时拖拽一块玻璃板在背景图上移动，边缘按**物理折射**弯折背景；可切换 SVG 版 / WebGL 版。
- **技术**：
  - SVG 版（`index.html`）：`feDisplacementMap` + `backdrop-filter`，位移图由 **Snell 定律** 计算的折射剖面生成（`calculateRefractionProfile(glassThickness, bezelWidth, heightFn, ior, samples)`，支持配置 glass thickness / bezel width / **IOR**）。
  - WebGL 版（`webgl.html`）：Three.js 全屏 fragment shader，做实时 GLSL 光线折射 + 镜面高光 + 内阴影 + tint。
- **浏览器支持（作者自述）**：SVG 版 **Chrome / Chromium only**；WebGL 版 **所有现代浏览器**。
- **可复制代码**：✅ 可以，仓库为公开 HTML 单文件；Demo 页也标注「tune the refraction and copy the code into your own project」。

### 3) liquidglass.dev — 真实折射组件库 + 在线 Showcase + 调参区
- 首页（含全部实时 Showcase）：https://liquidglass.dev/ 🔶 Exa 抓
- 文档：https://liquidglass.dev/docs/ ✅ 直抓（含中英双语，本文件多处引用其结论）
- **效果描述**：页面上有 11 个自定义元素全部**实时可交互**：menu bar、dock（悬停放大镜）、toast、panel、switch、slider、segmented、navbar、button、lens（跟随指针的透镜，透镜外文字仍可选中）。首页还有「Shape the glass」调参区，可改光学参数并**复制 markup**。
- **技术**：不用 `backdrop-filter: url()`，而是把 SVG `feDisplacementMap` 通过**普通 CSS `filter`** 作用于元素自身像素；玻璃浮在照片上时折射一份对齐的副本。位移贴图运行时生成（R/G 存弯折量、B 存边缘高光），只算四分之一象限。
- **引擎适配**：WebKit 只渲染 bounding-box filter units，各引擎位移缩放比例不同，库会**测量并补偿**。
- **可复制代码**：✅ 可以（MIT）；两个零依赖 ES 模块 `liquid-glass.js` + `components.js`，约 30 KB gzip。
- **作者自测矩阵**（首页原文，Chrome 153 / Safari 27 / Firefox 156 三引擎全分辨率截图比对）：

| | Chrome · Edge | Safari · iOS | Firefox |
| --- | --- | --- | --- |
| Controls / lens / glass over images | Refraction | Refraction | Refraction |
| Glass over arbitrary page content | Refraction | Frosted blur | Frosted blur |
| `backdrop-filter: url()` demos | Refraction | Nothing | Nothing |

> 这是全部调研对象里**唯一给出明确三引擎对照表**的，也是判断「能不能跨引擎」的最佳参照物。

### 4) Outpace Studios — "Liquid glass for the web"（工程化 demo + 完整方法论）
- URL：https://glass.outpacestudios.com/ ✅ 直抓
- **效果描述**：顶部导航的下拉菜单本身是一块会移动、会变形的玻璃透镜，弯折背后的照片；**单个透镜**在 nav 项之间弹簧移动并改变尺寸，而不是每个菜单一块玻璃。
- **技术**：把镜头建模成 **convex squircle dome**，用 Snell 定律（IOR = 1.5）逐像素算 slope → refraction，累积成 height field 叠在形状的 distance field 上，位移取该场的 **gradient**（curl-free，所以拐角不会起皱 / 撕裂）。代码片段：

```js
const slope  = (1 - x) ** 3 / (1 - (1 - x) ** 4) ** 0.75
const thetaI = Math.atan(slope)
const thetaT = Math.asin(Math.sin(thetaI) / 1.5) // Snell's law
const bend   = Math.sin(thetaI - thetaT) // 0 centre, max at rim
phi[d] = phi[d - 1] + bend(d)
map.r  = 128 + dPhi.dx * gain
map.g  = 128 + dPhi.dy * gain
```
- **架构**：`GlassScene` 渲染一次背景并共享；`GlassLens` 在透镜盒里放一份**反向定位的副本**并弯折它——真实界面永不被过滤，保持完全可交互。明确注明该思路「credit belongs to Aave's write-up」。
- **可复制代码**：❌ 未发布库（文章给的是组件用法片段与完整原理，需要自己实现）。
- **无障碍**：`prefers-reduced-motion` → 透镜不再动画，直接跳到新位置；`prefers-reduced-transparency` → **完全去掉折射，换成不透明面板**。

### 5) liquidGL（NaughtyDuk）— WebGPU / WebGL 实时液态玻璃引擎
- Demo 与 API 文档：https://liquidgl.naughtyduk.com/demos/index.html ✅ 直抓
- 子 Demo（页面内链接）：`demos/menu-bar.html`、`demos/ai-search.html`、`demos/audio-player.html`、`demos/chromatic-aberration.html`、`demos/fluid-interaction.html`、`demos/frost-specular.html`
- **效果描述**：真折射 + 色散（chromatic aberration）+ 流体交互 + 堆叠透镜 + frost/specular；可拖拽透镜、可叠加多层「每层折射下一层的结果」。含音频响应 demo。
- **技术**：**WebGPU + WebGL** 双后端 GPU 合成，对页面做 snapshot 后按 lens 参数在 shader 里折射。
- **可复制代码**：✅ 可以，页面给出完整公开 API（27 个参数 + `destroy()`）：

```js
const lens = liquidGL({
  target: '.liquidGL', snapshot: 'body', resolution: 2.0, engine: 'auto',
  refraction: 0.01, aberration: 0, bevelDepth: 0.08, bevelWidth: 0.15,
  frost: 0, shadow: true, specular: true, reveal: 'fade',
  tilt: false, tiltFactor: 5, tiltEase: 400, draggable: false,
  interaction: 'none', interactionStrength: 0.5, interactionRadius: 0.35,
  interactionViscosity: 0.65, magnify: 1, tint: null, helper: false,
  on: { init: () => {} }
});
lens.destroy();
```

### 6) liquid-glass（samasante）— refract the live DOM, in every browser
- URL：https://glass.samasante.com/?view=examples ✅ 直抓（HTTP 200，页面为客户端渲染，抓到标题 `liquid-glass — refract the live DOM, in every browser`）
- **效果描述**（来自 Exa 抓取的完整文案）：磨砂玻璃面板真实折射壁纸而非平面 backdrop blur；含交互控件与视频播放器；每个都是**完整的、可访问的组件**。
- **可复制代码**：页面标注「copy it and own it」。

### 7) winaviation — Liquid Glass 纯 HTML/CSS/JS Demo（kube.io 思路的跨引擎移植）
- URL：https://winaviation.github.io/liquid-glass-demo/ ✅ 直抓
- **效果描述**：可拖拽胶囊透镜弯折页面；含 slider / switch 组件 demo；可切 **Convex Squircle / Convex Circle / Concave Lip** 三种表面类型，并实时显示 **Displacement Map** 与 **Specular Highlight** 两张生成图。
- **技术**：SVG filter 挂在**普通 `filter` 属性**（不是 `backdrop-filter`），另有 "Clone (Fallback)" 渲染模式。
- **作者自述**：Cross-browser compatible，Firefox + Chrome 可用；**Safari 坏掉**（"Pardon me, Safari is broken for whatever reasons"）。并指出一处已知偏差：该模式下透镜看起来像「缩小」而不是「放大」（与 `backdrop-filter` 相反）。
- **来源**：明确标注 "Ported from the kube.io Liquid Glass article"。
- **可复制代码**：✅ GitHub Pages 静态页，源码可读。

### 8) nachiket0310 — Liquid Glass with SVG Filters（交互式 build log）
- URL：https://nachiket0310.github.io/glass-ui/ 🔶 Exa 抓
- **效果描述**：一篇长文 + 内嵌 live demo；可在 **Portable / backdrop-filter** 两种模式间切换，在 Chromium 上能看到两者结果一致，在 Safari / Firefox 上只有 Portable 能渲染。
- **技术**：`feDisplacementMap` + canvas 生成的 lens map（rounded-rect **SDF**，`(1 − t)^curvature` 衰减）+ 三通道色散（`scale·(1+chroma)` / `scale` / `scale·(1−chroma)`，用 `feColorMatrix` 分通道后相加）；另给 WebGL 逃生路径处理 canvas / video。
- **重要细节**：明确强调必须写 `color-interpolation-filters="sRGB"`，否则浏览器在 linear light 里做位移运算，「位移会软弱且错误」。

## 1.2 CodePen / 单文件经典 Pen（按引用热度）

| # | 标题 | URL | 技术要点 | Exa 抓到 |
| --- | --- | --- | --- | --- |
| 1 | Liquid Glass（alexerlandsson） | https://codepen.io/alexerlandsson/embed/GgJQEKE/ | `feTurbulence` → `feComponentTransfer`(gamma) → `feGaussianBlur` → `feSpecularLighting` → `feDisplacementMap scale=200`；`::before` 上 `backdrop-filter: blur(3px)` + `filter: url(#glass-distortion)`；可拖拽 | 🔶 |
| 2 | Liquid Glass Menu（iamryanyu） | https://codepen.io/iamryanyu/embed/gbpzgqX/ | 菜单展开/拖拽；`.liquid-glass--bend` 层 `backdrop-filter: blur(3px)` + `filter: url(#glass-blur)` | 🔶 |
| 3 | SVG Liquid Glass – feDisplacementMap（mr-tipton） | https://codepen.io/mr-tipton/pen/YPqGgxa | **canvas 生成位移图 PNG** → `feImage` → `feDisplacementMap`；用 **CSS `filter`（非 `backdrop-filter`）** 作用于场景的克隆层；**每次更新重铸 filter id** 绕过 Safari 缓存；双 pass 色散（红 / 青，省 1/3 开销）；**明确致谢 Aave 文章** | 🔶 |
| 4 | SVG Backdrop Refraction — `backdrop-filter: url()` Glass（devyatov） | https://codepen.io/devyatov/pen/emgxvLm | Chromium-only 的 `backdrop-filter: url(#refract)`（`feTurbulence` + `feDisplacementMap` + `feGaussianBlur`）；**渐进增强**：先写 `blur() saturate()` 回退；`inset: -20px` overscan 防位移拉出透明边；**明确说 `@supports` 在 Safari 会撒谎**，只能用 UA 检测 | 🔶 |
| 5 | "liquid glass" — scroll, drag, configure [Chromium]（codeguyakash） | https://codepen.io/codeguyakash/pen/GgpGKYE | `feImage`（data URI 内联 SVG 位移图）+ **三通道色散**（R 强 / G 参考 / B 中，`feColorMatrix` 分离后 `feBlend mode="screen"`）；带 **debug 面板**可看位移图；注释直言 "only works in Chromium and not Gecko/Webkit" | 🔶 |
| 6 | Glass effect (Pure CSS) (Liquid Glass)（aldrie） | https://codepen.io/aldrie/pen/WNPPzWJ | `filterUnits="objectBoundingBox"` + `primitiveUnits="userSpaceOnUse"`，`feTurbulence baseFrequency="0.004 0.004" seed="92" stitchTiles="stitch"` → `feGaussianBlur stdDeviation="2 10"` → `feDisplacementMap scale="98"` | 🔶 |
| 7 | macOS Liquid Glass Effect（n-masayuki） | https://codepen.io/n-masayuki/pen/QwbQvNg | Dock + menu 双层玻璃；`.liquidGlass-effect { backdrop-filter: blur(3px); filter: url(#glass-distortion); }` | 🔶 |
| 8 | CSS Glass effects — w/ Mask, Noise Pattern, SVG Filter（bassohr） | https://codepen.io/bassohr/embed/XJXraQp/ | 8 种玻璃并列对比（Blurred / Frosted / Patterned / Vivid / Dark / Light / Liquid / Neon）；`.liquid-glass::after` 上 `backdrop-filter: blur(0px)` + `filter: url(#liquid-glass)`；注释里给出更接近 Apple 的参考 Pen 列表 | 🔶 |
| 9 | Simple Fake Liquid Glass（TigerYT） | https://codepen.io/TigerYT/pen/WbvKVGM | 最精简版本，滑杆直接改 `feTurbulence.baseFrequency` 与 `feDisplacementMap.scale` | 🔶 |
| 10 | Apple Liquid Glass（peterbenoit） | https://codepen.io/peterbenoit/pen/qEdYxyL | 黑白分屏背景 + `mix-blend-mode: difference` 做自适应反色文字，`backdrop-filter: blur(10px)`；拖拽 + jiggle 动画 | 🔶 |
| 11 | iOS Liquid Glass — Real Refraction with CSS + SVG（Sachin Kizhakkepurath） | https://codepen.io/Sachin-Kizhakkepurath/full/VYPpWvB | 全屏 view 版本 | 🔶（仅标题与 URL 确认） |
| 12 | CodePen Spark #453「Liquid and Glass」官方合集 | https://codepen.io/spark/453 | 编者按逐条点评：Florian Woelki（turbulence + `backdrop-filter`）、Mikhail Bespalov（frosted 扭曲，点图标触发）、Ksenia Kondrashova（流体，`cursorPower` 可调）、Johan Beronius（**"SVG filter and a displacement map generated on Canvas"** 的清晰透镜） | 🔶 |

> **`feImage` 外链坑的最直接例子**（见第四部分）：Mikhail Bespalov 的 Pen（https://codepen.io/Mikhail-Bespalov/embed/MYwrMNy ，🔶 Exa 抓）里，位移图被迫写成 **base64 PNG data URI**，而不是外部 URL——这正是 feImage 跨域 / 同源限制导致的通行做法。

## 1.3 其他可打开的效果页（真实性待复验）

| 名称 | URL | 状态 |
| --- | --- | --- |
| Liquid Glass Studio（WebGL2 / WebGPU 双后端，含 Leva 实时面板） | https://liquid-glass-studio.vercel.app/ | 🔶 Exa 抓到参数名（Refraction Factor / Dispersion Gain / Fresnel / Glare / SuperEllipse Factor）；`web_fetch` 直抓失败 ❌ |
| Prabin Pebam — Liquid Glass Demo | https://prabinpebam.github.io/liquid-glass/ | 🔶 Exa 抓到控件清单（Shape/Refraction/Effects/Shadow/Reflections、Chromatic Aberration、Border Thickness、Gradient Layout）；直抓失败 ❌ |
| UI Playground（piers.cc）— CSS custom filter 变体对比 | https://ui.piers.cc/liquid-glass/ | 🔶 Exa 抓到 `liquid-glass(2, 10)` / `soft-refraction` / `chromatic` 变体；直抓失败 ❌ |
| iOS 26 Liquid Glass Effect Demo [Chrome Only]（websim，注明改编自 Mike Despalov 的 CodePen） | https://websim.com/@monodeaf/ios-26-liquid-glass-demo | 🔶 Exa 抓到说明文案 |
| LiquidGlass JS Library Demos（WebGL 折射 + Fresnel） | https://www.cssscript.com/demo/webgl-liquid-glass/ | 🔶 Exa 抓到 demo 文案 |
| Liquid Glass – Pure HTML/CSS/JS Demo | https://winaviation.github.io/liquid-glass-demo/ | ✅ 直抓（同上 §1.1-7） |
| de.aritro.xyz — 拖拽透镜 + 完整踩坑复盘 | https://de.aritro.xyz/glass | 🔶 Exa 抓到全文（见第四部分「三个 bug」） |
| ashwin.co.in — Liquid Glass, a lab | https://ashwin.co.in/labs/liquid-glass | 🔶 Exa 抓到（见第四部分 backdrop root 坑） |
| sylvanyu.io — SVG displacement glass | https://sylvanyu.io/labs/liquid-glass/svg | 🔶 Exa 抓到（左：折射结果；右：驱动它的 map） |
| Liquid Glass Cards（CodePen，Ashish Ranjan） | https://codepen.io/editor/ash1198/pen/01a032c0-82a8-7966-b86c-a46729e90305 | 🔶 Exa 抓到 |

---

# 二、生成器 / 可视化调参工具（拖滑块 → 导出 CSS/HTML）

## 2.1 真·折射（`feDisplacementMap`）路线 — 能调出「边缘弯折」

### 1) Liquid Glass CSS Generator（CodeQuest）★ 推荐
- URL：https://codequest.work/generator/liquid-glass-css-generator/en/ ✅ 直抓
- 使用说明 / FAQ：https://codequest.work/generator/liquid-glass-css-generator/en/howto.html 🔶 Exa 抓
- **可调参数**：Shape（Button / Pill / Circle / Card）、Width / Height / Corner radius、**Distortion**、**Edge width**、Blur、Saturation、Tint color、Opacity、Edge highlight、Border、Label / Link URL / Text color。
- **导出**：**HTML + CSS，一键复制**（页面内两个 `Copy` 按钮）。
- **技术**：`backdrop-filter` + SVG `feDisplacementMap`，**会跟随滚动实时折射真实页面内容**（页面自述 "the backdrop moves and the distortion follows"）。
- **回退方案**：另有一个 WebGL 版生成器 https://codequest.work/generator/liquid-glass-generator/en/ （🔶 Exa 抓到 howto 与对比表），把背景图烘进 canvas 做真折射 + 真 RGB 色散，导出**自包含 WebGL snippet**；代价是**背景被固化**，不能跟随任意页面内容。
- **该工具自己给出的 CSS vs WebGL 对比**（howto 页原文）：

| Aspect | CSS approach (typical tools) | WebGL approach (this tool) |
| --- | --- | --- |
| Background refraction | No (flat blur only) | Yes (lens-like distortion) |
| Chromatic aberration | Faked | Real RGB shift |
| Follows page background | Yes | Bakes the background image |
| Output | CSS / HTML | Self-contained WebGL snippet |

### 2) liquidglass.dev — 首页 Playground（Shape the glass）
- URL：https://liquidglass.dev/ 🔶 Exa 抓（调参区）；https://liquidglass.dev/docs/ ✅ 直抓（属性表）
- **可调光学属性**（文档「Optics attributes」表，全部可在首页 playground 实时试）：

| Attribute | Range | 作用 |
| --- | --- | --- |
| `refraction` | 0–60 | 边缘弯折距离（px） |
| `bezel` | 0.1–1 | 弯折带宽度占半个短边的比例，1 = 整块穹顶 |
| `curvature` | 2–6 | 2 为圆弧，越大顶部越平、边缘越陡 |
| `ior` | 1.3–2 | 折射率，决定弯折向内衰减快慢 |
| `chroma` | 0–0.3 | 边缘色散彩边 |
| `blur` | 0–8 | 磨砂（px） |
| `specular` / `specular-width` | 0–1 / 1–4 | 边缘高光强度与宽度 |
| `light-angle` | -180–180 | 光照方向（度），-90 = 从上方 |

- **导出**：「Change the optics and watch the map redraw, **then copy the markup**」——可复制 markup（不是纯 CSS，是 custom element 用法）。
- **附带**：`renderLensMap(options, scale)` 直接返回位移贴图 canvas，可自用于自己的渲染管线。

### 3) kube.io 文章内嵌 Playground
- URL：https://kube.io/blog/liquid-glass-css-svg 🔶 Exa 抓
- **可调参数**：surface shape、bezel width、glass thickness、effect scale。
- **可视化**：实时同时显示 **折射向量场（颜色编码位移量，越长越紫）**、**生成的 displacement map**、**最终渲染结果**——这是唯一一个把「物理量 → 贴图 → 渲染」三段同时摊开的调参器。
- **导出**：❌ 无导出按钮，但文章给出完整 filter 代码与生成算法。

### 4) archisvaze Demo 的控制面板
- URL：https://liquid-glass-eta.vercel.app/ 🔶 Exa 抓
- **可调参数**：Glass（Width / Height / Radius）、Refraction（**Thickness / Bezel / IOR**）、Look（Blur / Specular / Tint / Shadow）、背景图（预设缩略图或粘贴自定义 URL）。
- **导出**：页面明确写 "tune the refraction and **copy the code** into your own project"。

## 2.2 仅 CSS 磨砂（无真折射）路线 — 免费但「假玻璃」

| 工具 | URL | 直抓 | 可调 | 导出 |
| --- | --- | --- | --- | --- |
| Aether CSS（Liquid Glass / Glassmorphism / Neumorphism 三合一） | https://aethercss.lovable.app/ | ✅ 200（正文极少，标题为 `Aether CSS — Liquid Glass & Glassmorphism Generator`） | 滑块 + 颜色，实时预览 | 未在抓到的正文中确认 |
| design.dev — Liquid Glass CSS Generator | https://design.dev/tools/liquid-glass-generator/ | ✅ 200 | 6 套 preset（Clear/Frosted/Crystal/Heavy/Tinted/Onyx）+ Blur、Saturation、Tint Color/Opacity、Border Radius、Top Highlight、Edge/Rim、Drop Shadow、Text Color、Specular Sheen；5 种背景 + 6 种组件预览（Card/Stat/Icon/Search/Toggle/Segmented/Button） | ✅ **CSS / CSS Vars / Tailwind 三格式** + Copy + **Share URL** |
| Glassmorphism CSS Generator（Adverve） | https://glassmorphism.adverve.in/ | ❌ 直抓失败 | blur 强度、refraction level、shadow depth、glass glow（据 Exa） | 导出 CSS（据 Exa） |
| Figma 插件 — Liquid Glass（Refraction / Optical Lens / CSS Export） | https://www.figma.com/community/plugin/1678395198391353890/liquid-glass-refraction-optical-lens-fluid-glass-ios-style-glass-ui-css-export | 🔶 Exa 抓 | 真折射（SVG displacement map）、per-channel RGB split、bezel depth、meniscus rim、fluid transparency、frost；6 套预设 | ✅ **一键导出 CSS + 可复用 SVG displacement filter** |

> **重要提醒**：Aether CSS 自己承认 "This feature is experimental and currently works **only on Chromium-based browsers and desktop devices. Firefox and Safari are not supported.**"——这是本类工具的普遍现实。design.dev 的生成器**不含 `feDisplacementMap`**（其 FAQ 只讲 `backdrop-filter: blur()`），属于"高端 glassmorphism"而非真折射。

## 2.3 未核实
- `https://www.liquid-glass.pro/generator.html`（Liquid Glass CSS Generator）、`https://liquidglassui.org`（Liquid Glass UI Framework）、`https://designfast.io/liquid-glass`——三个均由 CSS-Tricks 文章列出，但**本次未抓取，未能核实**。

---

# 三、权威技术文章 / 教程（附「它提供了什么别人没有的东西」）

## 3.1 第一梯队：必读，各自解决一个别人没解决的问题

### A1. Aave Labs — 《Building Glass for the Web》★ 最重要的一篇
- URL：https://aave.com/design/building-glass-for-the-web 🔶 Exa 抓
- **核心贡献（别人没有的）**：
  1. **唯一系统性给出「跨引擎」方案的文章**，并直接给出对照表：

     | Approach | Chromium | Safari | Firefox |
     | --- | --- | --- | --- |
     | SVG `backdrop-filter` | ✓ | ✕ | ✕ |
     | HTML-in-Canvas API | Behind flag | ✕ | ✕ |
     | **Our technique** | ✓ | ✓ | ✓ |
  2. **把问题反过来解**：不去过滤 backdrop（Chromium 独占），而是**弯折内容自己的像素**。只用一个 SVG primitive `feDisplacementMap`，输入是「已绘制的内容 + 自己生成的 map」。**不从下面采样任何东西**，所以「文字仍可选中、链接仍可点击」。
  3. **`refractionTarget` 架构**：给玻璃组件一份「轨道填充的副本」，放在自己的图层上被玻璃弯折——原内容根本不进 filter 管线。
  4. **Safari 缓存坑的权威解法**：`Safari caches SVG filter output by its filter ID`，改 map 而不改 ID 会导致玻璃「冻住」；解法是**每次更新重铸一个新 ID**。这条被社区广泛引用（mr-tipton、nachiket0310、liquidglass-js 的注释里都直接引用该文）。
  5. **性能工程细节**：位移图有**四重对称性**，只算左上四分之一象限再镜像写出（X 沿垂直轴取反、Y 沿水平轴取反），把逐像素成本压到 1/4；拖拽时**只移动 filter region，map 不动**，map 只在玻璃「变形」时重生成。
  6. **Safari 源图尺寸上限**：`Safari has a ceiling on the size of the source graphic a filter can process`，超限会碎成不匹配的块或整个丢弃，且限制随版本 / 平台变化——所以要保守控制被折射 DOM 的尺寸与复杂度。
  7. **specular 高光 pass 的开销与 Chromium 亚像素抖动**：默认高光 pass 覆盖整个 filter region，成本随面积线性增长；收窄到透镜区域更便宜，但**在 Chromium 上会在透镜边缘产生亚像素闪烁伪影**；因为 Safari 没有这个伪影，他们选择只读一个透镜大小的小区域。
  8. **Safari 不给 `<video>` 上滤镜**（GPU 合成，像素从不进 filter 管线）→ 视频播放器改用 WebGL：一个 renderer 把播放中的视频当纹理读入，每个控件的透镜各自用一张 map。canvas 绘制的二维码同理（无 live DOM 可弯折 → WebGL shader）。
- **代码 / 库**：❌ 未发布库，但给了 `Glass` 组件的 JSX 用法与 `refractionTarget` 示例。

### A2. kube.io — 《Liquid Glass in the Browser: Refraction with CSS and SVG》
- URL：https://kube.io/blog/liquid-glass-css-svg 🔶 Exa 抓
- **核心贡献**：
  1. **唯一从 Snell–Descartes 定律第一性原理推导的文章**：明确定义 glass surface function → 法线 → 入射角 → 折射角，并逐条列出**为了可解而做的简化假设**（ambient index = 1、单一折射事件、忽略出射折射、无透视、物体与背景无间隙、文章只处理圆形）。
  2. **把 displacement map 的 8-bit 量化约束讲清楚**：`Because each channel is 8 bits, the displacement is limited to a range of -128 to 127 pixels in each direction (256 values possible). 128 is the neutral value`——这是设计任何 displacement map 时最容易踩的硬约束。
  3. **向量 → RG 通道的换算公式**（可直接抄）：

     ```js
     const x = Math.cos(angle) * magnitude;
     const y = Math.sin(angle) * magnitude;
     const result = {
       r: 128 + x * 127, // Red 通道 = X 分量，重映射到 0-255
       g: 128 + y * 127, // Green 通道 = Y 分量
       b: 128,           // Blue 通道被忽略
       a: 255,
     };
     ```
  4. **`scale` 与像素位移的解耦**：向量已用「最大可能位移」归一化，所以可以直接把最大位移当作 filter 的 `scale`。
  5. **明确点出 `backdrop-filter: url()` 不在 CSS 规范内**："Chrome allows using SVG filters as `backdrop-filter`, **which isn't part of the CSS spec**."
  6. **filter 尺寸不自适应**："backdrop-filter dimensions does not adjust automatically to the element size, so you need to ensure that your filter images fit the size of your elements."
  7. 内嵌交互式可视化 + Slider / Switch / Capsule 组件 demo（**Chrome-only**）。

### A3. Apple WWDC25 Session 219 —《Meet Liquid Glass》
- 视频页（含完整 transcript + chapter 时间点）：https://developer.apple.com/videos/play/wwdc2025/219/ ✅ 直抓
- Chapters：`0:00 Introduction` / `1:29 Dynamics` / `6:00 Adaptivity` / `10:31 Principles` / `18:53 Next steps`
- **核心贡献（设计意图侧的唯一权威来源）**：
  - Liquid Glass 是 **"a new digital meta-material that dynamically bends and shapes light"**，不是物理材质的复刻。
  - **Lensing** 是它定义自身的主要方式：先前材质是**散射**光，这套材质是**实时弯折、塑形、汇聚**光。
  - 组件由多层构成：**highlights（光源在材质上的移动）/ shadows（动态不透明度提供与背景的分离）/ illumination**；交互时材质"从内部发光"并反射到其它玻璃元素上。
  - **只该用在 navigation layer**；不要放进 content layer；**不要玻璃叠玻璃**（避免层级混乱）。
  - 两个 variant：**Regular**（自适应、最常用）vs **Clear**（永久更透明，必须配 dimming layer，且只在三个条件同时满足时使用：元素在媒体丰富内容之上 / dimming 不会损害内容层 / 其上内容粗壮明亮）。**两者绝不可混用。**
  - Tinting 只用于强调主操作，不要给所有元素上色。
  - **无障碍（最重要的官方口径）**：Reduced Transparency 让玻璃更磨砂、更多遮挡背景内容；Increased Contrast 让元素以黑白为主并加对比描边；**Reduced Motion 降低某些效果强度并禁用材质的弹性属性**。三者都在系统级开关打开时**自动生效**，无需开发者额外接入。
- 关联资源（均在视频页 Resources 区列出）：
  - https://developer.apple.com/documentation/TechnologyOverviews/adopting-liquid-glass
  - https://developer.apple.com/design/human-interface-guidelines
  - https://developer.apple.com/design/human-interface-guidelines/materials ✅ 直抓（HTTP 200；**注意：该页为客户端渲染，抓到的正文为空**，只能确认 URL 与页面标题 `Materials | Apple Developer Documentation` —— Liquid Glass 章节位于此页内，**具体条目文字本次未能核实**）

### A4. Apple《Liquid Glass》技术总览 + HIG Materials（Liquid Glass 章节所在页）
- 总览：https://developer.apple.com/documentation/technologyoverviews/liquid-glass 🔶 Exa 抓（标题确认）
- 采用指南：https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass 🔶 Exa 抓（标题确认）
- HIG Materials：https://developer.apple.com/design/human-interface-guidelines/materials ✅ 直抓（正文空，客户端渲染）
- **抓取限制说明**：Apple Developer Documentation 全站为 JS 渲染，`web_fetch` 只能拿到导航壳。**HIG「Liquid Glass」小节的具体条文本次未能核实**，建议用浏览器人工阅读。

### A5. Apple Newsroom 新闻稿（2025-06-09）
- URL：https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/ ✅ 直抓
- **核心贡献**：官方定位与措辞的一手出处；也是 CSS-Tricks 等文章引用的原图来源。要点："This translucent material **reflects and refracts its surroundings**, while dynamically transforming"；"Liquid Glass uses **real-time rendering** and dynamically reacts to movement with **specular highlights**"；"Controls, toolbars, and navigation… now fit perfectly **concentric** with the rounded corners of modern hardware and app windows"；iPadOS / macOS 的 sidebar "**refract the content behind them** — while reflecting content and the user's wallpaper from around them"。
- 相关 WWDC25 sessions（均 🔶 Exa 抓到 transcript 摘要）：
  - 323《Build a SwiftUI app with the new design》https://developer.apple.com/videos/play/wwdc2025/323/ —— `glassEffect` modifier、`GlassEffectContainer`、`glassEffectID`、`interactive`；关键约束 **"glass cannot sample other glass"**（这正是为什么必须用 `GlassEffectContainer` 分组，且容器能共享采样区域、**减少一次 pass 从而提升性能**）。
  - 356《Get to know the new design system》https://developer.apple.com/videos/play/wwdc2025/356/ —— scroll edge effect（soft / hard 两种）；"It's essential to ensure that text and controls are layered above **to avoid distortion**"。
  - 310《Build an AppKit app with the new design》https://developer.apple.com/videos/play/wwdc2025/310/ —— `NSGlassEffectView` / `NSGlassEffectContainerView`；同样强调 "grouping is important for visual correctness"。

### A6. CSS-Tricks —《Getting Clarity on Apple's Liquid Glass》（Geoff Graham, 2025-07-17）
- URL：https://css-tricks.com/getting-clarity-on-apples-liquid-glass/ ✅ 直抓
- **核心贡献**：**目前最完整的中文世界以外的「液态玻璃资源索引 + 无障碍争议汇总」**。它提供了别人没有的两样东西：
  1. **无障碍批评的一手引语合集**（不是二手转述），逐条链接到原文：
     - 「When you have translucent elements letting background colors bleed through, you're creating **variable contrast ratios** that might work well over one background, but fail over a bright photo of the sunset.」（idreezus.com）
     - 「People with dyslexia… now deal with an interface where **visual noise is baked into the design language**.」（同上）
     - 「Yet even in **Apple's press release**… there are multiple screenshots where key interface components are, at best, very difficult to read.」（reverttosaved.com）
     - 「user interface controls are **not meant to be seen**—they are meant to be operated.」（hvpandya.com）
  2. **指向 iOS 26 beta 迭代证据**：iOS 26 Developer Beta 2 → Beta 3 之间「the opacity between glass and content has been bumped up in several key areas」（并附 beta2/beta3 底栏对比图）——说明 Apple 自己也在往"更磨砂、更可读"方向回退。
- 另含：**Tutorials / Generators / Frameworks 清单**、**Experiments 清单**、macOS Golden Gate / iOS 27 的后续调整方向（新增 glass transparency 滑块、sidebar 不再浮动、图标 squircle 保留但可加更多玻璃层、窗口圆角更一致）。

### A7. Smashing Magazine —《A Deep Dive Into The Wonderful World Of SVG Displacement Filtering》（Dirk Weber, 2021-09-01）
- URL：https://www.smashingmagazine.com/2021/09/deep-dive-wonderful-world-svg-displacement-filtering/ ✅ 直抓
- **核心贡献（做 Liquid Glass 前必读的前置知识）**：
  1. **把 `feDisplacementMap` 的规范公式逐项拆解并验算**，给出可直接手算的例子：
     > `P'(x,y) ← P( x + scale * (XC(x,y) - .5), y + scale * (YC(x,y) - .5))`
     > 例：map 为 `rgb(51,51,51)`、`scale=100`、源像素 `(100,100)` → `X: 100 - 100*(51/255 - .5) = 130`
  2. **`xChannelSelector` / `yChannelSelector` 的默认值陷阱**：两者**默认取 map 的 alpha 通道**；如果 map 没有 alpha 而你省略这两个属性，**你只会看到源图沿对角线整体平移**。
  3. **`feImage` 引用 SVG 的三种方式及各自可用性**（这是本调研最重要的兼容性结论之一，原文措辞）：
     1. 外部资源 `<feImage href="external.svg#id">`——**"a method that doesn't work in Webkit/Safari (who would have guessed?)"**
     2. SVG fragment `<feImage href="#elementId">`——**"a method that doesn't work anywhere except Safari (you didn't see that coming, did you?)"**
     3. **data URL——"the only reliable cross-browser method"**
  4. **动画 map 的双路径 hack**：CSS/SMIL 动画在 URL-encoded SVG 里不会跑；WebKit 可以直接引用 fragment 让其动画，而 Blink / Firefox 必须**每帧把整个 fragment 重新序列化并写回 `feImage` 的 `href`**。
  5. **性能警告**（原文加粗）："**SVG Filters can hurt the performance of your site drastically.**"

### A8. CSS-Tricks —《Making a Realistic Glass Effect with SVG》（David Fitzgibbon, 2019-08-01）
- URL：https://css-tricks.com/making-a-realistic-glass-effect-with-svg/ ✅ 直抓
- **核心贡献**：**唯一用 10 步、每步一个可运行 CodePen 的「玻璃质感积木教学」**——`feTurbulence` + `feDisplacementMap` 做扭曲，`feMorphology`(dilate) + `feOffset` + `feFlood` + `feComposite operator="in"` 造暗边，镜像一套负 offset 造亮边，`feMerge` 合并后用 `feComposite operator="out"` 挖掉 SourceGraphic 本体，最后 `feGaussianBlur` + `feSpecularLighting` + `feDistantLight` 做斜面高光。
- **顺带记录的兼容性事实**：作者本想直接对 `<text>` 用 `in="BackgroundImage"` 来弯折背景，但"has **poor browser support**"，所以改用多份 `<image>` 叠加的笨办法。

## 3.2 第二梯队：Web 复刻实现向

### B1. LogRocket —《How to create Liquid Glass effects with CSS and SVG》（Rahul Chhodde, 2025-12-08）
- URL：https://blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/ ✅ 直抓（正文抓取被截断，标题与目录结构已确认）
- **核心贡献**：**唯一一篇把「位移图 + 高光图」当作 Figma 设计资产来生产、再落进 React 组件**的端到端教程。技术栈：React + TypeScript + Tailwind v4 `@theme` token + SVG filter。
- 过滤器链（原文结构）：`feGaussianBlur`(SourceGraphic, stdDeviation=1) → `feImage`(displacement-map.png) → `feDisplacementMap`(in=blurred, in2=map, scale=55, R/G) → `feColorMatrix type="saturate"` → `feImage`(specular.png) → `feGaussianBlur` 软化 → `feComposite` 用高光图当遮罩 → `feBlend` 合并。
- Tailwind 侧接线：`--liquid-glass-filters: url(#liquid-glass-button) brightness(150%)`，元素上 `backdrop-filter-[--liquid-glass-filters]`。
- 目录含 "Performance and browser support" 与 "Accessibility considerations" 两节。

### B2. LogRocket —《Adopting Apple's Liquid Glass: Examples and best practices》（Neel Dozome, 2025-06-30）
- URL：https://blog.logrocket.com/ux-design/adopting-liquid-glass-examples-best-practices/ 🔶 Exa 抓
- **核心贡献**：**设计/UX 视角**。明确前置声明："the Liquid Glass effect **can't be perfectly recreated outside of Apple's dev tools** using Figma or CSS. The methods we'll discuss are approximations, workarounds, and hacks."；给出 Figma 侧用 Effects panel + 自定义 style 近似 lensing 的做法，以及 CSS 侧的 `rgba()` / `backdrop-filter` / `inset box-shadow` / border 四件套变量化方案；并指出"without incorporating JavaScript libraries, it's difficult to duplicate Apple's signature lensing style animations through just HTML and CSS"。

### B3. Josh W. Comeau —《Next-level frosted glass with `backdrop-filter`》
- URL：https://www.joshwcomeau.com/css/backdrop-filter/ ✅ 直抓（2024-12-02 发布，页面显示 **Last updated: 2026-10-13**）
- **核心贡献**：**讲透 `backdrop-filter` 的「近邻像素」问题及工程解**，这是任何磨砂玻璃方案都绕不开的基础坑：
  1. `backdrop-filter` 算法**只考虑元素正后方的像素**，不包含旁边的内容——所以红球在 header 旁边而不是后面时，玻璃里不会出现红光。
  2. 解法：把 `backdrop-filter` 挪到**子元素**上，让子元素高度为父元素的 200%（`height: 200%`），再用 `overflow: hidden` 裁掉多余部分。
  3. **关键时效信息**：`overflow: hidden` 这个解法 "**was fixed in Chrome 142, released in October 2025**. This means that `overflow: hidden` is now a viable solution to this problem."；需要支持旧版 Chrome 时改用子元素上的 `mask-image: linear-gradient(...)`。
  4. **视口外内容永远不参与 blur**：即使元素延伸到顶部之外，"elements outside the viewport are never considered by `backdrop-filter()`" → 滚动时颜色会突变闪烁；作者的解法是在 backdrop 上加一层从实心背景色到透明的 gradient 把闪烁盖住。
  5. **"Glassy edge" 技巧**：用第二个独立 DOM 节点（`translateY(100%)` + `mask-image`）配更小的 blur 与 `brightness(120%)` 造出 3D 玻璃底边。
  6. 圆角问题：`mask-image` 会连底部隐藏边一起切圆角 → 改用 **SVG `<mask>` 定义圆角矩形，再用 `mask-image: url(#frostyGlassMask)` 引用**。
  7. 文中给出 caniuse 数据：`backdrop-filter` 支持率 "above **97%** support as I write this in **October 2026**"。
- **注意**：本文讲的是 `blur()`，**不涉及 `feDisplacementMap` 折射**（作者自述"pretty much only use `backdrop-filter` for one use case: blurring"）。

### B4. Atlas Pup Labs —《Liquid Glass, but in CSS》（Pup Atlas, 2025-06-19）
- URL：https://atlaspuplabs.com/blog/liquid-glass-but-in-css 🔶 Exa 抓（HN 讨论：https://news.ycombinator.com/item?id=44265285 ）
- **核心贡献**：**「identity map → 渐变 ramp 塑形」的教学路径**；从「生成一张 0→1 的红/蓝渐变身份图」出发，用 SVG 形状与 blend mode 把 XY 值改成"中心缓慢上升、边缘急剧上升"，从而"把 30% 的垂直与水平画面压进边缘 5% 的空间里"。另外给了 filter 区域比目标元素**大 40px 并偏移 -20px** 的 overhang 配方（给扭曲留出余量，避免在形状边缘被裁切），以及三份图像 + 分通道 + 不同 offset + 重新 blend 的色散做法。
- **性能与支持结论（原文）**："a non-insignificant amount of **GPU brunt**, and more than one or two glass elements can quickly slow the tab down—especially if they animate in any way. Glass elements are (currently) [best] for hero/feature elements, rather than a full UI."；"This effect is dependant on CSS SVG filter support, and **will not function properly in browsers other than Chrome**."
- **溯源**：作者自述方法"built directly overtop of the methods described in the excellent Smashing Magazine article 'A Deep Dive Into The Wonderful World Of SVG Displacement Filtering'"，并推荐 Apple 的 Liquid Glass 文档。

### B5. Chris Coyier（Master.dev）—《Liquid Glass on the Web》（2025-07-28）
- URL：https://blog.master.dev/liquid-glass-on-the-web/ 🔶 Exa 抓
- **核心贡献**：**策展 + 可读性风险的具体例子**。逐类点评 Jhey Tompkins（完全清晰、零磨砂，只折射）、`backdrop-filter: url()` + `feDisplacementMap` + `feGaussianBlur` 的「另一种磨砂」、Max Rovensky 的 Liquid Glass React（`displacementScale` / `blurAmount` / `saturation` / `aberrationIntensity` / `elasticity` / `cornerRadius` props）、Pup Atlas 教程。
- **独有价值**：反复用具体 demo 指出**可读性会在滚动中动态恶化**（如某例里 "Artist" 下方的 "Nao" 在滚动的某些时刻变得难以阅读），并开门见山提醒 "the liquid glass look has been **rightfully criticized for text contrast accessibility**"。

### B6. Specy（Enrico Menichelli）—《Liquid Glass in the Browser》（2025-06-16）
- URL：https://specy.app/blog/posts/liquid-glass-in-the-web 🔶 Exa 抓
- **核心贡献**：**唯一走「截图 paint layer + Three.js 真 3D 折射」路线的文章**。用 `html2canvas` 把整页截成图片当 paint layer，在 `position: fixed` 的 3D 场景底部放一个 Three.js 场景，把玻璃元素放进场景、截图放在它下面，通过滚动量反向位移截图来让"透明"成立——从而获得**完整 3D 材质系统**（反射/折射/棱镜色散都能用 shader 做）。同时它也清楚说明了纯 SVG 路线的天花板："We don't have access to the paint layer, nor in CSS or in JS, we cannot write a shader to make this properly."

### B7. WebTricks —《Liquid glass in CSS — frost, rim, sheen and real refraction》（2026-06-18）
- URL：https://webtricks.dev/blog/liquid-glass-css ✅ 直抓
- 配套 snippet：https://webtricks.dev/snippets/liquid-glass-card 🔶 Exa 抓（可交互调参、可复制 HTML+CSS）
- **核心贡献**：**把效果明确切成「跨浏览器核心」与「Chromium-only 增强」两层**并给出可直接落地的 `@supports` 门控写法，是工程上最省事的组织方式：

```css
/* 跨浏览器核心 */
.liquid-glass {
  background: rgba(255,255,255,0.10);
  backdrop-filter: blur(8px) saturate(180%) brightness(1.1);
  -webkit-backdrop-filter: blur(8px) saturate(180%) brightness(1.1);
  border: 1px solid rgba(255,255,255,0.18);
  box-shadow:
    0 8px 32px rgba(0,0,0,0.25),
    inset 0 1px 1px rgba(255,255,255,0.55),
    inset 0 -1px 1px rgba(255,255,255,0.30),
    inset 1px 0 1px rgba(255,255,255,0.20),
    inset -1px 0 1px rgba(255,255,255,0.20);
}
.liquid-glass::after { /* 斜向 sheen */ mix-blend-mode: screen; }

/* Chromium-only 真折射 */
@supports (backdrop-filter: url(#liquid)) {
  .liquid-glass { backdrop-filter: blur(2px) url(#liquid); }
}
```
- **两条实用规则**：元素需要 `position: relative` + `isolation: isolate`，否则 `z-index: -1` 的伪元素会跑出自身 stacking context；玻璃**只在繁忙、多彩的背景上才看得出来**，纯色背景上 blur 没东西可采样。
- **性能**："Heavy filters also cost FPS on low-end devices — **keep them off large scrolling surfaces**."

### B8. That HTML Blog —《Clever Backdrop Filtering for Eye-catching Glass Effects》（Jared White, 2025-07-18）
- URL：https://thathtml.blog/2025/07/clever-backdrop-filtering-for-eyecatching-glass-effects/ 🔶 Exa 抓
- **核心贡献**：短评性质，但有一句重要的立场建议——"**I don't recommend trying to recreate Apple's Liquid Glass effects verbatim**, we can use Liquid Glass as a point of inspiration for designing our own uniquely delightful interfaces."；并记录作者自己在实验 `backdrop-filter` 里加 contrast 降 / saturation 升时，遇到的正是 Apple 早期 beta 也遇到的「大幅明暗跳变」问题。

### B9. developer.chrome.com —《CSS prefers-reduced-transparency》（Adam Argyle）
- URL：https://developer.chrome.com/blog/css-prefers-reduced-transparency 🔶 Exa 抓（直抓两次失败）
- **核心贡献**：`prefers-reduced-transparency`（Media Queries 5）在 **Chrome 118** 起的可用性公告与用法；并提出一个关键的**方法论**：不要用「减法」思维（检测到 `reduce` 就砍掉效果），而应用**加法思维**——把动效与透明度**默认关闭**，只在用户表达 "no-preference" 时才加上：
  > "Developers and designers often 'fallback' the user experience based on these preferences, in a subtractive mentality… The example shows an additive mentality, where motion and transparency are added if the user is ok with it. **Key point: The additive strategy is best when there is good browser support.**"
- 也提到可用 Chrome DevTools 的 Rendering 面板模拟该偏好。

---

# 四、平台现状与坑（关键，全部带出处）

## 4.1 `backdrop-filter: url()` 各引擎支持现状

### 4.1.1 结论速查表

| 引擎 | `backdrop-filter`（blur 等 CSS filter function） | `backdrop-filter: url(#svgFilter)`（引用 SVG filter） |
| --- | --- | --- |
| Chromium (Blink) | ✅ 支持 | ✅ **支持（唯一）** |
| WebKit / Safari | ✅ 支持 | ❌ **不渲染**（解析成功但绘制为空） |
| Gecko / Firefox | ✅ 支持 | ❌ 不支持（只支持能转成 CSS filter function 的等价链） |

出处：caniuse + WebKit Bugzilla 245510 + Firefox Bugzilla 1808785 + Aave 对照表 + liquidglass.dev 三引擎实测表（多源交叉一致）。

### 4.1.2 `backdrop-filter` 本体：caniuse 数据（直抓 2026-10-15）
- URL：https://caniuse.com/css-backdrop-filter ✅ 直抓
- **Global usage: 97.08%**
- Chrome：`47–75: Disabled by default` → **`76+` Supported**（数据抓到 155–157）
- Edge：17–18 Supported → 79+ Supported
- Safari：9–17.6 Supported → 18.0–26.6 → **27 / 27.1–TP Supported**
- **Firefox：`2–69: Not supported` → `70–102: Disabled by default` → `103+ Supported`**（数据抓到 158–161）
- Opera：64+；Samsung Internet：12.0+；iOS Safari：9+；Opera Mini：全部不支持
- caniuse 页面上给出的关联资源包含 WebKit bug（unprefix `-webkit-backdrop-filter`）：https://bugs.webkit.org/show_bug.cgi?id=224899

### 4.1.3 MDN 口径（直抓）
- URL：https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter ✅ 直抓
- **Baseline 2024 / Newly available**："Since **September 2024**, this feature works across the latest devices and browser versions."
- **语法里明确包含 `url()`**：`backdrop-filter: url("common-filters.svg#filter");` 与 `backdrop-filter: url("filters.svg#filter") blur(4px) saturate(150%);`
  → **注意**：MDN 的 Baseline 徽章只覆盖 `backdrop-filter` 这个属性**本身**，**不覆盖 `url()` 引用 SVG filter 这条路径**。这是一个容易误导人的地方。
- **Backdrop root（必须知道的隐式边界）**——MDN 列出的 backdrop root 元素：
  - 根元素 `<html>`
  - `filter` 值非 `none` 的元素
  - `opacity` < 1 的元素
  - `mask` / `mask-image` / `mask-border` / `clip-path` 值非 `none` 的元素
  - `backdrop-filter` 值非 `none` 的元素
  - `mix-blend-mode` 值非 `normal` 的元素
  - `will-change` 命中上述任一属性的元素
  > 含义：**一旦祖先里有这些，`backdrop-filter` 采样的"backdrop"就被截断在那个祖先上**，而不是整页。

### 4.1.4 WebKit 立场与 bug 编号（全部直抓 bugs.webkit.org 核实）

| Bug | 标题 | 状态 | 优先级 | 备注 |
| --- | --- | --- | --- | --- |
| [245510](https://bugs.webkit.org/show_bug.cgi?id=245510) | `backdrop-filter: url(#some-svg-filter)` doesn't work with SVG filters like feDisplacementMap | **NEW**（2022-09-21 报告，2026-09-05 仍在更新） | **P2** | 主 bug。已确认 Safari 16 / STP 154 复现，Chrome Canary 108 正常 |
| [297770](https://bugs.webkit.org/show_bug.cgi?id=297770) | `filter: url()` ignored when backdrop-filter applied | **REOPENED** | **P2** | 曾被误标为 245510 的 duplicate 后 **reopen**——因为 Gecko 虽同样不支持 SVG-in-backdrop-filter，但**允许 `filter: url(#…)` 与 `backdrop-filter` 共存**，Safari 不允许 |
| [317059](https://bugs.webkit.org/show_bug.cgi?id=317059) | [WPT][backdrop-filter] Add tests for url() reference cases on backdrop-filter | NEW（245510 的依赖项） | — | 新增 6 个 WPT ref test；其中 3 个「currently fail (bug 245510: reference backdrop-filters are dropped)」，标记为 `ImageOnlyFailure` |
| [322588](https://bugs.webkit.org/show_bug.cgi?id=322588) | SVG filters are not applied on `video` elements | NEW | — | 对应 Aave 文中「Safari 不给 `<video>` 上滤镜」的坑 |
| [297732](https://bugs.webkit.org/show_bug.cgi?id=297732) | backdropFilter does not allow url() filters | RESOLVED DUPLICATE → 297770 | — | — |

**245510 的技术根因（WebKit 工程师 Simon Fraser 原话，出现在 297770 c1）**：
> "**Accelerated filters (including backdrop-filter) can't use SVG filters, sadly.**"

**更详细的架构解释（WebKit WebKit PR 68614 描述）**：
> "`RenderLayerBacking::updateBackdropFilters()` cannot hand a reference filter to Core Animation, and **unlike `filter: url()` there is no software fallback**, so the filter is dropped."

**Interop 2025 侧的处理（重要，说明 WebKit 短期不会修）**：
- 议题：https://github.com/web-platform-tests/interop/issues/946 《Remove all tests using SVG filters with backdrop-filter from Interop 2025》
- WebKit 侧（Matt Woodrow 经 nt1m 转述）的原话：
  > "Our UI side rendering of filters (**CoreAnimation**) doesn't support SVG filter references (or any kind of SVG filters), and our **WebProcess side doesn't support backdrop-filter** (we have no code to capture a backdrop). We'd have to **write an implementation of backdrop-filter from scratch**, and it'd suffer from the same extremely slow rendering issues as we already have for `filter` + SVG reference… We think our time would be better spent focusing on the other backdrop-filter tests, rather than writing a brand new implementation of backdrop-filter just for SVG filter references."
- 另有评论指出 WebKit 要修这个 "requires **LBSE** in WebKit at least… which is a multi-year project"。

**最新进展（2026-07 起，有 PR，但尚未合入）**：
- https://github.com/WebKit/WebKit/pull/68614 🔶 Exa 抓 —— 标题即 `backdrop-filter: url() SVG reference filters are not rendered`。实现方式：在 `RenderLayer::paintReferenceBackdropFilter()`（由 `paintLayerContents()` 调用）里加**软件回退**——把 view root 重绘进 `GraphicsContextSwitcher` 的 source buffer（带 `FlattenCompositingLayers` 与 `Snapshotting`），跑 `CSSFilterRenderer`，结果按元素圆角边框盒裁切绘制；元素自身被排除在捕获之外。附带 6 个 WPT ref test。**已知限制（原文）**：subframe 内容不被捕获；旋转或缩放的元素采样的是轴对齐区域；被加速动画移动的 backdrop 只在元素重绘时更新。
- https://github.com/WebKit/WebKit/pull/68613 —— 前置修复（`FilterImage::create()` 对 CoreImage-backed 输入返回 null source）。
- ⚠️ **严重 bug（bug 245510 c13，2026-09-05）**：
  > "On trunk, the testcase linked from this bug doesn't just render unfiltered. **It crashes the GPU process, repeatedly, for as long as the page is open.** PR 68613 fixes that crash on its own."
- https://github.com/WebKit/WebKit/pull/69566 🔶 Exa 抓 —— 补 WPT 边界用例：链式引用（`url(#invert) url(#desaturate)`）、filter function 与 identity reference filter 混链、`url()` 指向非 filter 元素（按 Filter Effects 应忽略整条链）、`filterUnits=userSpaceOnUse` 带显式 primitive subregion（子区域外应显示未过滤的 backdrop）。

**结论**：截至本次调研（2026-10-15），**Safari 仍未支持 `backdrop-filter: url()`**；修复代码存在于 PR 但未合入，且主干上该测试用例会导致 GPU 进程反复崩溃。千万不要在生产环境假设 Safari 可用。

### 4.1.5 Firefox 立场（bugzilla.mozilla.org 直抓核实）

| Bug | 标题 | 状态 | 备注 |
| --- | --- | --- | --- |
| [1787623](https://bugzilla.mozilla.org/show_bug.cgi?id=1787623) | `backdrop-filter: url(#svg-filter)` causes the element to not render | **RESOLVED FIXED**，Target Milestone **Firefox 106** | 曾经是回归：`nsDisplayBackdropFilters::CanCreateWebRenderCommands()` 被误写成检查 `mFilters` 而非 `mBackdropFilters`。修复分两个 patch：「Do not create nsDisplayBackdropFilters display item if we cannot create WebRender commands for it」+「**Make invalid and unsupported filters paint the unfiltered frame**」。即现在**不再渲染成空白，而是画未过滤的帧** |
| [1808785](https://bugzilla.mozilla.org/show_bug.cgi?id=1808785) | feTurbulence/feDisplacement don't work with SVG backdrop-filters | **RESOLVED INVALID**（闭合于 2025-02） | 见下方原文 |
| [1736914](https://bugzilla.mozilla.org/show_bug.cgi?id=1736914) | Implement prefers-reduced-transparency media query | 已实现，**长期 flag 关闭** | `layout.css.prefers-reduced-transparency.enabled`，off by default |
| [1178765](https://bugzilla.mozilla.org/show_bug.cgi?id=1178765) | Implement backdrop-filter from Filter Effects Module Level 2 | 历史 meta bug | 记录了 `backdrop-filter` 从 prefs 到 WebRender-only 再到默认开启的全过程 |

**Firefox 的核心技术立场（Glenn Watson [:gw] 在 1808785 c3 的原话）**：
> "We **don't currently support SVG filter graphs on backdrop-filter**. We have some work planned for H1 2023 that will add more native SVG filter support to webrender, we can build off this SVG filters in backdrop-filter."

**Firefox 的实际能力边界（Stack Overflow 上 Mozilla 开发者回答被引用，问答页：https://stackoverflow.com/questions/75024292/svg-defined-backdrop-filter-doesn-t-render-on-safari-chrome）**：
> "In Firefox `backdrop-filter` is only supported in the graphics path called **webrender**. Unfortunately **webrender currently only supports CSS filters** but if we can define an SVG filter chain in terms of CSS filters (together with some other clipping restrictions) then we can do backdrop-filtering with SVG. **If we can't then we give up.** So the presence of a filter element such as `feComponentTransfer` that has no CSS filter equivalent **causes the whole backdrop-filter to fail**. But a filter such as `feGaussianBlur` that we can convert to `blur()` is OK."
> → 实践含义：**`feDisplacementMap` / `feTurbulence` / `feComponentTransfer` 这类没有 CSS 等价物的 primitive，会让 Firefox 整条 `backdrop-filter` 失效**；只有 `feGaussianBlur` → `blur()` 这种能被翻译的才行。

**1808785 被标记 INVALID 的理由（Robert Longson [:longsonr] c4，2025-02-13）**：
> "This has an `feDisplacementMap` with a **SourceGraphic input**. That's **not supposed to do anything** per https://www.w3.org/TR/filter-effects-1/#fedisplacemnentmap-restrictions"

⚠️ **但这条被社区质疑为误判**。在 MDN BCD 议题 https://github.com/mdn/browser-compat-data/issues/24110 里，有人指出：
> "According to https://www.w3.org/TR/filter-effects-1/#fedisplacemnentmap-restrictions, the restriction **only applies when the tainted filter primitive is used as the displacement map** (i.e. in the `in2` attribute). In the example, the `feTurbulence`, **not** the `SourceGraphic`, is used as the displacement map. **I believe the example is valid, and the Firefox bug was closed incorrectly.**"

**MDN Browser Compat Data 的处置**：该议题被 **closed as won't fix**，理由是 "not actionable enough"——BCD 无法精确建模"`backdrop-filter` 支持但 `url()` 路径不支持"这种部分支持。→ **意味着 MDN 的兼容表至今不会告诉你这个坑**，只能靠 bug 编号与实测。

## 4.2 `feDisplacementMap` / `feImage` 的兼容性坑

### 坑 1：`feImage` 引用外部资源在多种情况下不可用
- **三种引用方式的实际可用性**（Smashing Magazine 原文，见 §A7）：
  1. 外部资源 URL → **WebKit / Safari 不工作**
  2. same-document fragment `#id` → **除 Safari 外都不工作**
  3. **data URL → 唯一可靠的跨浏览器方式**
- **官方规范层面的限制（Tainted Filter Primitives）**：https://www.w3.org/TR/filter-effects-1/#fedisplacemnentmap-restrictions
  - `feImage` 的结果在两种情况下是 **tainted**：`href` 指向**同文档的 SVG 元素**（`#id` 形式，无条件 tainted）；或图像资源以 **no-CORS 模式** fetched。
  - **tainted 的结果被用作 `feDisplacementMap` 的 `in2` 时，整个位移变成直通（pass-through）：`in` 原样返回，且不报任何错。** 这是一个极其难 debug 的静默失败。
  - 想用外部图片做位移图，必须设 `crossorigin="anonymous"` **且服务端返回匹配的 CORS 头**，让 fetch 走 CORS 模式。
- **`crossorigin` 属性在浏览器里实际不被支持**（Stack Overflow 高赞回答，问题页：https://stackoverflow.com/questions/75503804/can-i-use-an-animated-gif-in-a-fedisplacementmap-filter）：
  > "The gotcha in these browsers is that the image resource fetched from `<feImage>` **must be served from the same origin**. Note that the `crossorigin` attribute **should have been able to help here, but currently no browser supports it on `<feImage>`**, and while Chrome does support it on `<image>` and does support references to local elements in `<feImage>`, **it will still block the filter when reaching the `<feDisplacementMap>` node.**"
  - 该回答给出的可用绕法：**先 `fetch()` 拿 blob，再用 `URL.createObjectURL(blob)` 写回 `href`**。另一篇（https://stackoverflow.com/questions/49224044/svg-filter-animation-issue）也提到同源限制的原因是 **timing attacks**，并说 "Chrome occasionally misses this and lets a cross origin go through — but it is incorrect behavior"。
- **实践印证**：Bespalov 的 CodePen 直接把位移图写成 **base64 PNG data URI**（见 §1.2）；kube.io 与 codeguyakash 都用 **data URI 内联 SVG**；archisvaze / mr-tipton 都用 **`canvas.toDataURL('image/png')`**。这些都是被这条限制逼出来的统一做法。
- ⚠️ **一个互相矛盾的说法（需要实测）**：Outpace Studios 的工程文章（https://glass.outpacestudios.com/ ，✅ 直抓）声称：
  > "The displacement map has to reach the filter as a **`blob:` URL**. Every guide tells you to inline it as a `data:` URI; **real WebKit silently refuses to load a `data:` URI inside `feImage`**, the map never arrives, and the glass collapses to flat frost. Blobs load everywhere."
  - 但 Aave 与多个 CodePen 的实现在 Safari 上是**用 data URL 工作的**。两者直接冲突，**本次未能通过一手测试裁决**。工程上建议：**同时支持 data URL 与 blob URL 两条路径并做能力探测**。
- **`feImage` 的 MDN 口径**（✅ 直抓 https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feImage）：Baseline **Widely available**（"available across browsers since **July 2015**"），但明确带星号：**"Some parts of this feature may have varying levels of support."** 属性列表包含 `crossorigin`、`fetchpriority`、`preserveAspectRatio`、`href`、`xlink:href`、`x`/`y`/`width`/`height`/`result`。

### 坑 2：8-bit 色深把位移量硬限制在 ±127px
- 出处：kube.io —— "Because each channel is 8 bits, the displacement is limited to a range of **-128 to 127 pixels in each direction** (256 values possible). **128 is the neutral value**."
- **引申出的更隐蔽的坑（de.aritro.xyz 的实测复盘，https://de.aritro.xyz/glass ，🔶 Exa 抓）**——这是全网对这个问题讲得最清楚的一段：
  > "**Neutral gray doesn't exist in 8 bits.** The original architecture filtered the entire card and trusted the map's neutral value to leave the background alone. But **true neutral is 0.5, and the closest a PNG can store is 128/255 = 0.50196**. One pass, that's an invisible 0.1px shift. **Three chroma passes at three different scales shift the red, green, and blue channels of the whole background by three different amounts** — per-channel misregistration on every edge of the page. **The background was visibly fringing with the lens nowhere near it.**"
  - 该文作者的最终解法（三条 bug 复盘的第 3 条）：用算术 `feComposite` 做重组会在 premultiplied 空间里求和并 clamp alpha，在遮罩抗锯齿边缘画出一圈彩色硬边——**「补丁打在错误架构上只会把伪影换个地方」**。正解是回到 Aave 的 `refractionTarget` 架构：**只弯折一份被 `clip-path` 裁到透镜形状的副本，原内容根本不进 filter 管线**，于是背景不可能出现色边。
- **另一条相关坑（nachiket0310，见 §1.1-8）**：必须显式写 **`color-interpolation-filters="sRGB"`**，否则浏览器在 linearRGB 里做位移运算，"位移会软弱且错误"。Outpace 也独立提到同一点："Filters also run in **linearRGB by default**, which quietly changes how far a given grey value displaces, so we force sRGB and the map means what it says."

### 坑 3：Safari 按 filter `id` 缓存输出 → 玻璃"冻住"
- **出处（权威）**：Aave —— "**Safari caches SVG filter output by its filter ID.** When we change the displacement map but keep the same ID, Safari keeps serving the old output and the glass freezes mid-motion. To fix this, we give the filter a **fresh ID on every update**, forcing Safari to read the new map."
- **独立复现与实现**：
  - mr-tipton 的 Pen 注释：「Give the filter a fresh id every update to bypass Safari's filter-caching issue. **Learned about this id synch workaround via Aave team.**」，代码 `const id = \`lens-v${++version}\`;`
  - nachiket0310：「The Safari gotcha: Safari caches SVG filter output by the filter's `id`. Regenerate the map but keep the id, and the glass freezes mid-motion.」
  - liquidglass-js 的 `glass-lens.ts` 源码（https://github.com/Amir-Abushanab/liquid-glass-js/blob/main/packages/core/src/glass-lens.ts ，🔶 Exa 抓）把这条写成了核心设计：
    > "Which params the MAP is built from. Everything else — strength, chroma, blur — only ever lands on a filter attribute, so it can be driven per frame without re-encoding a PNG."
    > 并且指出**属性写入在 Safari 上也是不可见的，必须重新指向 filter**：
    > "Safari paints the output it cached when the id was minted, so the writes above are invisible there until the filter is re-pointed."
  - 同一源码还记录了一个**次生 bug**（非常典型的"修复引入新 bug"）：id 计数器 `n` 同时被 `setPos` / `applyAttrs` 递增，导致一个**新一代**的 map 在解码期间被误判为"已被取代"而被丢弃，`lensW/lensH` 已经是新尺寸所以下一次 `setSize` 变成 no-op → 「the filter stayed at the OLD size for good」，表现为「a stale-width specular rim sitting beside the pill」。解法是把 **map 重建代数（`mapGen`）与 id 计数器（`n`）彻底分开**。
  - 同一源码的另一个 Safari 专属坑：`userSpaceOnUse` 在 Safari 上**以页面原点解析**，除非被过滤的元素自己拥有坐标系 —— "without that the lens refracts wherever the target happens to sit in the document instead of under the pointer."（对应文件 `filter-origin.ts`）
  - 还有：**`feImage` 未解码时会退化为 neutral flood**，导致 WebKit 上每次 `setSize` / 改 map 都会「flash FLAT」；解法是先用 `new Image(); img.src = map; await img.decode()` 预热，解码完成后再换 id。

### 坑 4：Safari 对 filter 源图尺寸有上限
- **Aave 原文**："Safari has a **ceiling on the size of the source graphic a filter can process**, which is the input itself for the SVG filter. Past that size, **Safari breaks the effect into mismatched blocks or drops it entirely**, both on desktop and mobile. **This limit varies between browser versions and platforms**, so we stay conservative with the size and complexity of the DOM we refract."
- **liquidglass.dev 文档独立确认**（✅ 直抓）：
  > "Keep filtered areas reasonably small. **WebKit caps the size of a filter's input, and very large glass can break into tiles.**"
- **Outpace 的工程处置**："it caps how large a source graphic a filter will process, so the refraction copy is **clipped to the lens box before it rasterises**. **Hand it a full-viewport scene and the filter silently produces nothing.**"
- 实践结论：**永远只让 filter 处理透镜大小的区域，不要让它吃整页 DOM。**

### 坑 5：filter 元素自身是 backdrop root → 同一元素无法"既折射又磨砂"
- 出处：ashwin.co.in 的 lab 说明（https://ashwin.co.in/labs/liquid-glass ，🔶 Exa 抓）：
  > "an element carrying a filter is a **backdrop root**, so its own `backdrop-filter` samples the filtered copy instead of the page, and **no single layer both refracts and frosts**. So the refracting layer is a **clipped duplicate of the ground, moved by the negative of the panel's offset**, and the frost is its sibling."
- 与 MDN 的 backdrop root 列表（§4.1.3）完全一致，是规范层面的必然结果而非 bug。
- 同一页面还指出经典方案的致命细节：
  > "the canonical build puts the map straight on the backdrop, which only chromium does, and **safari parses the declaration, reports support and paints nothing**."
- **`@supports` 在 Safari 上会撒谎**——这一点被多个来源独立确认：
  - devyatov 的 Pen 注释：「**No `@supports` test works here**: Safari parses `backdrop-filter: url(#f)` happily and then renders nothing, so **feature queries report success and lie**. Engine detection is the honest option.」
  - 工程上的替代方案就是 UA 检测：`const refracts = /Chrome|Chromium|Edg\//.test(ua) && !/Firefox/.test(ua);`

### 坑 6：CSS `filter` 只弯折自身子树 → 必须克隆背景
- 因为跨引擎方案把位移挂在**普通 `filter`** 上，而 `filter` 只作用于元素自己的 subtree，所以想折射"背后"的内容就必须**放一份背景的副本**：
  - mr-tipton 的 Pen：「A CSS `filter` only warps an element's OWN subtree, so the lens layer holds a **CLONE of the scene**. The real `#scene` stays interactive behind it; the clone is a non-interactive copy that gets refracted.」
  - liquidglass.dev 文档：「Glass that floats over a photo refracts an **aligned copy** of that photo」；并且提醒「The copy follows scroll and resize. Glass that moves with a CSS `transform: translate()` stays aligned; **avoid scaling glass with `transform: scale()`**。」
  - liquidglass.dev 还给出更细的分层矩阵：

    | Backdrop | Chrome · Edge | Safari · Firefox |
    | --- | --- | --- |
    | Image or CSS background (marked) | Refraction | Refraction |
    | Anything else (arbitrary DOM) | Refraction via `backdrop-filter` | Frosted blur (`--lg-fallback`) |

- 另一个具体坑（mr-tipton 注释）：**在 WebKit 上，带 `filter`/`blend` 的子元素会逃出父元素的 `border-radius` + `overflow` 裁切**，留下方角 → 需要一个额外的 `.lens-clip` 包裹层来裁剪。

### 坑 7：位移方向不对 / 方向反转
- winaviation 的 demo 页面明确记录："it looks like the lens appears to **zoom out instead of zoom in** with this mode (**opposite of `backdrop-filter`**). So if anyone knows how to get around this, PR please."
- de.aritro.xyz 给出的 map 生成伪码（可直接对照）：
  ```
  for each pixel inside the lens:
    s = roundedRectSDF(p)          // distance to the rim
    t = min(-s / bezel, 1)         // 0 at rim, 1 interior
    k = (1 - smoothstep(t)) ** 1.6 // bend: strong rim, flat center
    bend = sdfGradient(p) * k      // sample outward = magnify
  R = 128 + bend.x, G = 128 + bend.y
  ```

### 坑 8：`BackdropImage` / `BackgroundImage` 输入支持极差
- CSS-Tricks 2019 原文：作者本想直接用 `in="BackgroundImage"` 让 `feDisplacementMap` 弯折文字背后的东西，但 "this has **poor browser support**"，只能改用多份 `<image>` 叠加。
- 顺带：这也是很多人误以为"`filter` 能直接拿 backdrop"的源头。

## 4.3 性能注意事项（有出处的数字与结论）

| 结论 | 出处 |
| --- | --- |
| **只看色散通道数**：mr-tipton 把三 pass 色散简化为两 pass（红 / 青，`feColorMatrix` + `feComposite operator="arithmetic"` 相加），注释说 "**~1/3 off the heavy part**, and visually ~indistinguishable at these chroma values" | https://codepen.io/mr-tipton/pen/YPqGgxa 🔶 |
| **只算 1/4 象限**：位移图是圆角矩形的四重对称，只算左上象限再镜像写出（X 沿垂直轴取反、Y 沿水平轴取反），"That cuts the per-pixel work to a quarter, which is what keeps map generation inside the frame budget." | Aave 🔶 |
| **移动比重建便宜**：拖拽时只移动 filter region，map 不变；"The map is regenerated only when the glass changes shape, never when it simply changes place." | Aave 🔶 / liquidglass.dev ✅ / liquidglass-js 源码 🔶 |
| **specular pass 的作用域**：默认覆盖整个 filter region，成本随面积增长；收窄到透镜区域更便宜，但**在 Chromium 上会产生亚像素闪烁** | Aave 🔶 |
| **Safari 走软件路径，每帧重栅格化**：Chromium 上 SVG filter 走 GPU，"essentially free"；Safari 软件渲染，背景持续平移时 filter 每帧重栅格化，**多一个色散 pass 就超预算 → Safari 只跑一个 pass** | Outpace 🔶 |
| **元素数量红线**：">more than one or two glass elements can quickly slow the tab down—especially if they animate in any way. Glass elements are (currently) [best] for hero/feature elements, rather than a full UI." | Atlas Pup Labs 🔶 |
| **不要在大的滚动表面上用重 filter**："Heavy filters also cost FPS on low-end devices — keep them off large scrolling surfaces." | WebTricks ✅ |
| **SVG filter 可严重拖慢站点**（作者加粗警告） | Smashing Magazine ✅ |
| **分组能省 pass**：多个玻璃形状放同一容器可共享采样区域，**整个组只需一次采样 pass** | WWDC25 Session 310 / 323 🔶 |
| **filter 输入尺寸上限（WebKit）** | Aave 🔶 / liquidglass.dev ✅ / Outpace 🔶 |

## 4.4 无障碍（a11y）注意事项

### 4.4.1 `prefers-reduced-transparency`
- **规范**：Media Queries Level 5，https://drafts.csswg.org/mediaqueries-5/#prefers-reduced-transparency
- **MDN**（✅ 直抓 https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-transparency）：
  - 状态：**Limited availability**——"This feature is **not Baseline** because it does not work in some of the most widely-used browsers."，并标注 **Experimental**。
  - 取值：`no-preference`（在布尔上下文中为 false）/ `reduce`。
  - 系统设置位置：Windows 10/11 `Settings > Personalization > Colors > Transparency effects`；macOS `System Settings > Accessibility > Display > Reduce transparency`；iOS `Settings > Accessibility > Display & Text Size > Reduce Transparency`。
  - 官方示例：
    ```css
    .translucent { opacity: 0.4; }
    @media (prefers-reduced-transparency) { .translucent { opacity: 0.8; } }
    ```
- **caniuse 实测数据**（✅ 直抓 https://caniuse.com/mdn-css_at-rules_media_prefers-reduced-transparency），**Global usage: 74.16%**：

| 引擎 | 支持情况 |
| --- | --- |
| Chrome | `4–117: Not supported` → **`118+` Supported** |
| Edge | `12–117: Not supported` → **`118+` Supported** |
| Opera | `10–103: Not supported` → **`104+` Supported** |
| Samsung Internet | `4–24: Not supported` → **`25+` Supported** |
| **Firefox** | **`113+` Disabled by default（直到抓到的 159–161 仍 Disabled）** |
| **Safari / Safari iOS** | **全部 Not supported**（直到抓到的 27 / 27.1–27.2） |
| IE / Opera Mini / KaiOS | 不支持 |

- **Firefox 的状态**：Bug 1736914 已实现该 media query（Windows / Mac 用系统设置，Android 与 Linux/GTK 上跟随 `prefers-reduced-motion`），但**锁在 `layout.css.prefers-reduced-transparency.enabled` 后面，默认永远关闭**；后续开启工作追踪于 Bug 1822176。https://bugzilla.mozilla.org/show_bug.cgi?id=1736914
- **Chrome 侧公告与用法**：https://developer.chrome.com/blog/css-prefers-reduced-transparency （Adam Argyle），提出**加法思维**（默认关闭动效与透明，只在 `no-preference` 时才加），而不是减法思维。
- **相关但更广的 API**：
  - `navigator.preferences.reducedTransparency`（`PreferenceManager`，**Experimental**，需 secure context，返回 `reduce` / `no-preference`）：https://developer.mozilla.org/en-US/docs/Web/API/PreferenceManager/reducedTransparency
  - HTTP client hint `Sec-CH-Prefers-Reduced-Transparency`：https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-CH-Prefers-Reduced-Transparency

### 4.4.2 `prefers-reduced-motion`
- MDN 指南（✅ 相关页抓取）：https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Using_for_accessibility
  - 关键提醒：值只有 `reduce`，**不是 "none"**；用户期待的是**移除非必要的动效**，而**由交互触发且对功能/信息必要的动画应当保留**（对应 WCAG "Animation from Interactions"）。
- **Apple 官方口径**（WWDC25 219）：**Reduced Motion 会降低某些效果强度，并禁用材质的弹性属性（elastic properties）**；与 Reduced Transparency、Increased Contrast 一样**自动生效**。
- **实现范例**：
  - liquidglass.dev 文档：「`prefers-reduced-motion` turns springs into instant changes, and `prefers-reduced-transparency` switches glass to an **opaque tint**.」
  - Outpace：「With `prefers-reduced-motion` the lens stops animating; it cuts to its new position instead of springing. With `prefers-reduced-transparency`… the effect **drops the refraction entirely for an opaque panel**, so labels sit on a solid surface at full contrast. **The glass is an enhancement; the interface underneath it works without it.**」

### 4.4.3 对比度 / 视觉噪声（玻璃类效果的结构性风险）
- 核心问题（CSS-Tricks 汇总的引语，见 §A6）：半透明表面会让**对比度随背景内容动态变化**——"variable contrast ratios that might work well over one background, but fail over a bright photo of the sunset"。
- design.dev 生成器 FAQ 给出的可操作建议（✅ 直抓）：**对着背景最"忙"的区域测对比度**；把 tint 不透明度调到满足 **WCAG 2.2 AA（正文 4.5:1）**；加可见的 `:focus-visible` 描边；**避免把玻璃用在主 CTA 或用户看不清背后内容的地方**。
- liquidglass.dev 文档的建议：「Check text contrast on your own images; use a darker `--lg-tint` behind white text on bright photos.」
- Apple 自己的处理（WWDC25 219）：小元素 / 符号 / 字形会**在明暗之间翻转**以最大化对比；大元素（菜单、侧边栏）会适配但不翻转；**Clear 变体必须配 dimming layer**，否则可读性明显变差。
- **官方承认的历史问题**：CSS-Tricks 记录了 iOS 26 Developer Beta 2 → Beta 3 之间「glass 与内容之间的不透明度在多个关键区域被调高」（并附对比图），说明 Apple 自己也在回退加强可读性。

### 4.4.4 可交互性 / 可访问性实现要点
- **Aave 路线的天然优势**：因为弯折的是内容自己的像素而不是截图，"**text under the lens stays selectable and links stay clickable**"，"stays selectable, scrollable, and clickable **on the same compositor as the rest of the page**"。
- **lens 类组件的通用做法**（liquidglass.dev / liquidglass-js / tomagranate）：
  - 真实控件（`<input type="checkbox">` / `<input type="range">` / radio group）**留在下面**，玻璃只是 `aria-hidden` + `pointer-events: none` 的**装饰副本**；
  - 焦点环画在**可见的拇指**上；
  - 菜单 / 分段控件遵循常规键盘模式（方向键 / Enter / Escape）；
  - toast 通过 **polite live region** 播报。
- **反面案例（截图 / canvas 方案）**：Outpace 指出 WebGL 截图路线 "gives real optics but **freezes the page into a stale, unselectable texture**"；以及 Houdini paint worklet "**barred from reading existing pixels**"。

## 4.5 其它值得记录的现状事实
- **`backdrop-filter: url()` 不在 CSS 规范内**：kube.io 原文 "Chrome allows using SVG filters as `backdrop-filter`, **which isn't part of the CSS spec**."（虽然 Filter Effects Level 1/2 定义了 `<filter-value-list>` 里含 `url()`，但 `backdrop-filter` 的参考实现路径与规范并未对齐——社区普遍把它当作**事实上 out-of-spec 的 Chromium 扩展**）。相关规范链接：https://drafts.fxtf.org/filter-effects-1/#typedef-filter-url 、https://drafts.fxtf.org/filter-effects-2/#BackdropFilterProp
- **Interop 2025 已移除相关测试**：https://github.com/web-platform-tests/interop/issues/946 —— "Remove all tests using SVG filters with backdrop-filter from Interop 2025"。移除的测试文件包括 `backdrop-filter-reference-filter-mutated.html`、`reference-filter.html`、`backdrop-filter-svg-background-image-blur.html`、`backdrop-filter-svg-foreignObject.html`、`backdrop-filter-svg.html`。其中 `backdrop-filter-svg-background-image-blur.html` 之所以"通过"，是因为它是与空白对比的 mismatch test，"passes regardless of whether the filter is applied or not"。
- **HTML-in-Canvas API**：Aave 把它列为"behind flag / ✕ / ✕"的备选方案（Chromium 实验性、需 flag），不是生产路径。
- **iOS 上所有浏览器都是 WebKit**（liquidglass.dev 文档原话：「Safari on macOS and iOS (**every iOS browser is WebKit**)」）——所以 Safari 的支持缺口等于整个 iOS 的支持缺口。

---

# 五、给后续实现者的 8 条硬结论（自上而下可执行）

1. **`backdrop-filter: url(#svgFilter)` 今天只能在 Chromium 里跑**（WebKit bug 245510 仍 NEW/P2，Firefox 明确只支持可转成 CSS filter function 的链）。**不要把它当生产路径**，最多当作渐进增强的顶层。
2. **想要跨引擎，必须换架构：弯折内容自己的像素，而不是 backdrop。** 用一个 `feDisplacementMap` + 一张自己生成的位移图，通过**普通 CSS `filter`** 挂在背景的**对齐副本**上（Aave 的 `refractionTarget` 思路）；原内容不进 filter 管线，可保持可选中 / 可点击。
3. **Safari 的 filter `id` 缓存是必踩的坑**：每次 map 更新都要**重铸新的 filter id**；只写属性不改 id 在 Safari 上不可见。同时把**「map 重建代数」与「id 计数器」分开维护**，否则会踩到"新 map 被误判为过期而丢弃"的次生 bug。
4. **只让 filter 处理透镜大小的区域**。WebKit 对 filter 输入尺寸有上限（超限碎块或整个丢弃），且限制随版本/平台漂移。整页 DOM 交给 filter = 静默失败。
5. **位移图必须控制好两件事**：（a）8-bit 只有 ±127px 且中立值是 128/255 = 0.50196，**色散多 pass 会让整页边缘出现通道错位彩边**；（b）必须显式写 `color-interpolation-filters="sRGB"`，否则在 linearRGB 里算位移会"软弱且错误"。
6. **`feImage` 的图源要走 data URL 或 blob URL，不要用外链**；外链在 WebKit 不工作、fragment 只在 Safari 工作、跨域会被 tainted（用作 `in2` 时**静默变成直通**，不报错）；`crossorigin` 属性目前无浏览器支持。data URL 与 blob URL 在 WebKit 上的可靠性存在**互相矛盾的社区报告**，建议两条都留、做能力探测。
7. **`@supports (backdrop-filter: url(#f))` 在 Safari 上会返回 true 却什么也不画**——不能用作能力检测，只能做引擎判定或特性探测渲染结果。
8. **无障碍不是可选项**：`prefers-reduced-transparency` 目前 **caniuse 74.16%**（Chrome/Edge 118+、Opera 104+、Samsung 25+ 可用；**Firefox 113+ 至今默认关闭，Safari 完全不支持**），所以它必须**配合**常规对比度设计与足够不透明的 fallback。同时用 `prefers-reduced-motion` 把弹簧动画降级为瞬变；把玻璃做成"装饰层 + 真实原生控件"的结构（`aria-hidden` + `pointer-events: none`），别让玻璃承担语义与交互。

---

# 附录 A：本文件引用但本次未能核实的链接

以下链接来自已抓取文章的引用，**本次未直接抓取**，使用前请自行复验：

- https://www.liquid-glass.pro/generator.html （Liquid Glass CSS Generator，CSS-Tricks 列出）
- https://liquidglassui.org （Liquid Glass UI Framework，CSS-Tricks 列出）
- https://designfast.io/liquid-glass （CSS Liquid Glass Effects，CSS-Tricks 列出）
- https://habr.com/ru/articles/974058/ （WebTricks 推荐）
- https://www.figma.com/community/file/1514237154489556536/ios-26-liquid-glass （Liquid Glass Figma File，CSS-Tricks 列出）
- https://www.wired.com/story/designers-react-to-apple-liquid-glass/ （CSS-Tricks 引用）
- https://hvpandya.com/liquid-glass 、https://reverttosaved.com/2025/06/10/liquid-glass-apple-vs-accessibility/ 、https://www.idreezus.com/learn/apples-liquid-glass-and-what-it-means-for-accessibility （无障碍批评原文，CSS-Tricks 引用）
- https://github.com/gentpan/liquidglass （liquidglass.dev 的 GitHub 仓库，文档中链接；本次未抓取）

# 附录 B：本次实际抓取成功的目标清单（按首字母）

**✅ `web_fetch` 直抓 HTTP 200**
`aethercss.lovable.app` · `blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/` · `bugs.webkit.org/show_bug.cgi?id=245510` · `bugs.webkit.org/show_bug.cgi?id=297770` · `bugzilla.mozilla.org/show_bug.cgi?id=1808785` · `caniuse.com/css-backdrop-filter` · `caniuse.com/mdn-css_at-rules_media_prefers-reduced-transparency` · `codequest.work/generator/liquid-glass-css-generator/en/` · `css-tricks.com/getting-clarity-on-apples-liquid-glass/` · `css-tricks.com/making-a-realistic-glass-effect-with-svg/` · `design.dev/tools/liquid-glass-generator/` · `developer.apple.com/design/human-interface-guidelines/materials` · `developer.apple.com/videos/play/wwdc2025/219/` · `developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-transparency` · `developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter` · `developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feImage` · `glass.outpacestudios.com/` · `glass.samasante.com/?view=examples` · `liquidgl.naughtyduk.com/demos/index.html` · `liquidglass.dev/docs/` · `www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/` · `www.joshwcomeau.com/css/backdrop-filter/` · `www.smashingmagazine.com/2021/09/deep-dive-wonderful-world-svg-displacement-filtering/` · `webtricks.dev/blog/liquid-glass-css` · `winaviation.github.io/liquid-glass-demo/`

**🔶 Exa 侧抓取成功（正文/代码已读到）**
`aave.com/design/building-glass-for-the-web` · `kube.io/blog/liquid-glass-css-svg` · `liquidglass.dev/` · `liquid-glass-eta.vercel.app/` · `codepen.io/chakachuk/pen/QwbaYGO` · `codepen.io/daftplug/pen/QwbaYGO` · `codepen.io/alexerlandsson/embed/GgJQEKE/` · `codepen.io/iamryanyu/embed/gbpzgqX/` · `codepen.io/mr-tipton/pen/YPqGgxa` · `codepen.io/devyatov/pen/emgxvLm` · `codepen.io/codeguyakash/pen/GgpGKYE` · `codepen.io/aldrie/pen/WNPPzWJ` · `codepen.io/n-masayuki/pen/QwbQvNg` · `codepen.io/bassohr/embed/XJXraQp/` · `codepen.io/TigerYT/pen/WbvKVGM` · `codepen.io/spark/453` · `atlaspuplabs.com/blog/liquid-glass-but-in-css` · `blog.master.dev/liquid-glass-on-the-web/` · `blog.logrocket.com/ux-design/adopting-liquid-glass-examples-best-practices/` · `specy.app/blog/posts/liquid-glass-in-the-web` · `nachiket0310.github.io/glass-ui/` · `de.aritro.xyz/glass` · `ashwin.co.in/labs/liquid-glass` · `sylvanyu.io/labs/liquid-glass/svg` · `developer.chrome.com/blog/css-prefers-reduced-transparency` · `bugzilla.mozilla.org/show_bug.cgi?id=1787623` · `bugzilla.mozilla.org/show_bug.cgi?id=1736914` · `github.com/mdn/browser-compat-data/issues/24110` · `github.com/web-platform-tests/interop/issues/946` · `github.com/WebKit/WebKit/pull/68614` · `github.com/WebKit/WebKit/pull/69566` · `github.com/Amir-Abushanab/liquid-glass-js/blob/main/packages/core/src/glass-lens.ts` · `stackoverflow.com/questions/75503804/...` · `stackoverflow.com/questions/49224044/...` · `stackoverflow.com/questions/75024292/...` · `garden.bradwoods.io/notes/svg/filters/fedisplacementmap` · `thathtml.blog/2025/07/clever-backdrop-filtering-for-eyecatching-glass-effects/` · `developer.apple.com/videos/play/wwdc2025/323|356|310` · `developer.apple.com/documentation/technologyoverviews/liquid-glass` · `developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass` · `docs.rs/svg-dom/.../image.rs.html` · `www.w3.org/TR/SVG11/filters.html`

---

## 附录 D 组件生态 / 纯 CSS glassmorphism / 原生·跨端参照

# Part 4 · 液态玻璃 / 玻璃拟态：前端生态与跨端生态现成实现调研

> 调研时间：2026-10-15（Asia/Hong_Kong）
> 抓取方式：`mcp__exa__web_search_exa` / `mcp__exa__web_fetch_exa`、`curl https://raw.githubusercontent.com/...`（README / 示例源码）、`curl https://registry.npmjs.org` + `curl https://api.npmjs.org/downloads`（npm 元数据）。
> **未使用 `api.github.com`**。`github.com` 的 HTML 页面在本机直连超时（`curl: (28)`），因此 **star / fork 数一律标"未核实"**；仓库说明与源码通过 `raw.githubusercontent.com` 抓取。
> npm 下载量为 `api.npmjs.org` 的 last-week 口径，窗口 **2026-10-06 ~ 2026-10-12**。

---

## 0. 分类标准：真折射 vs 假玻璃（本调研最重要的维度）

本文件对每个实现都打上以下三类标签之一，判定只看**证据**（README/官方文档/registry 元数据/源码），不看好坏：

| 标签 | 判定依据 | 典型技术痕迹 |
| --- | --- | --- |
| 🟢 **真折射 edge refraction** | 存在**位移贴图 / 光学模型**，边缘像素被真正弯折；中心通常保持不动 | `feDisplacementMap` + 生成的位移贴图（PNG/Canvas，R=X 位移、G=Y 位移、128 为中性）、Skia `ImageFilter.MakeDisplacementMap`、SkSL/GLSL/AGSL/Metal fragment shader、WebGL、原生 `lens()`/`UIGlassEffect` |
| 🟡 **位移但非光学 noise/demo displacement** | 有位移，但位移来源是**噪声或纯经验函数**，不是 SDF/法线/折射定律 | `feTurbulence` → `feDisplacementMap`、手写 warp 常量、shadertoy 移植的视觉效果 |
| 🔴 **假玻璃 frosted glass / glassmorphism** | 只有**模糊 + 半透明 + 描边 + 高光/内阴影**，边缘**不弯折**背景 | `backdrop-filter: blur() saturate()`、`rgba()` 底、`border: 1px solid rgba(255,255,255,.x)`、`box-shadow: inset ...` |

两个必须点名的陷阱：

1. **glassmorphism.com 的 "Refraction" 滑块不是折射。** 实测其生成器产出（抓取页面正文，见 §2.2）里只有 `backdrop-filter: blur(20px)`、`background: rgba(255,255,255,0.15)`、多层 `inset` box-shadow 和 `::before/::after` 渐变边缘高光线，**没有任何 SVG filter / 位移贴图**。滑块名叫 Refraction，产出的是内发光高光。
2. **"看名字买库"会踩坑。** `liquidglass-tailwind`、`liquid-glass-component-kit`、`glassgradients` 等的描述里出现 "refraction / liquid"，但其类清单是 `backdrop-filter` + specular，**未检出位移贴图**。反之 `tw-glass` 名字朴素，却是真位移。

---

## 1. 前端组件生态

### 1.1 shadcn registry 生态（可直接 `shadcn add` 的"液态玻璃"）

| 名称 | URL（已抓取） | 组件形态 | 折射判定 | 安装方式 |
| --- | --- | --- | --- | --- |
| **liquidglassjs**（`@liquidglassjs/core` / `-react`） | https://github.com/Amir-Abushanab/liquid-glass-js · registry README: https://raw.githubusercontent.com/Amir-Abushanab/liquid-glass-js/main/apps/registry/README.md | `glass-surface`（基座）、`glass-card`、`glass-dialog`（Base UI Dialog）、morphing button、dropdown | 🟢 **真折射**：SVG `feDisplacementMap` 作用在**活的 DOM 自身**（`filter: url()`，不是 `backdrop-filter`），因此 Chrome/Safari/Firefox 都能弯；`<canvas>`/`<video>` 走 WebGL 兜底；`mode: svg \| webgl \| frost` | registry：`npx shadcn@latest add https://<your-host>/r/glass-card.json`（README 明说"once this registry is deployed"，托管地址未核实）；npm：`pnpm add @liquidglassjs/core` |
| **Ein UI** | https://ui.eindev.ir/docs/registry · registry JSON: https://ui.eindev.ir/r/registry.json（HTTP 200，实测 **46 个 item**） · repo README: https://raw.githubusercontent.com/einui/einui/main/README.md | `glass-card` `glass-button` `glass-input` `glass-switch` `glass-slider` `glass-tabs` `glass-dialog` `glass-tooltip` `glass-badge` `glass-avatar` `glass-progress` `glass-select/textarea/checkbox/radio/table/sheet/popover` + `liquid-glass-menu` + `admin-panel` block + 各类 widget | 🔴 **假玻璃**：registry 元数据自述 "frosted glass morphism"、"with backdrop blur"、"glow"，未出现位移贴图/SVG filter（仅依据元数据，未逐文件审阅源码） | `components.json` 加 `"registries": { "@einui": "/api/r/{name}" }`，然后 `npx shadcn@latest add @ein/glass-card`（原文如此，`@ein` 与 `@einui` 命名不一致，照抄官方页）；或 `npx shadcn@latest add /api/r/glass-card` |
| **shadcn-glass-ui** | https://github.com/artyhoo/shadcn-glass-ui-library · registry: https://raw.githubusercontent.com/artyhoo/shadcn-glass-ui-library/main/public/r/registry.json（HTTP 200，19008 bytes） · Demo: https://artyhoo.github.io/shadcn-glass-ui-library/ | **59 个组件**：ButtonGlass / InputGlass / CheckboxGlass / ToggleGlass（开关）/ SliderGlass / ModalGlass / TabsGlass / DropdownGlass / TooltipGlass / AlertGlass / NotificationGlass / BadgeGlass / AvatarGlass / GlassCard / ProgressGlass / CircularProgressGlass / SkeletonGlass / ComboBoxGlass / PopoverGlass / SidebarGlass / HeaderNavGlass（导航栏）/ MetricCardGlass … | 🔴 **假玻璃**：README 自述 "Native blur, glow, transparency"，token 为 `backdrop-filter: blur(24px)` 级；未出现位移 | 二选一：`npm install shadcn-glass-ui` + `import 'shadcn-glass-ui/styles.css'`；或 registry 命名空间 + `npx shadcn@latest add @shadcn-glass-ui/button-glass` |
| **@crenspire/glass-ui** | registry: https://glass-ui.crenspire.com/r/registry.json（HTTP 200，63458 bytes，实测 **50 个 item**，manifest name `crenspire/glass-ui`） · shadcn 目录收录 issue: https://github.com/shadcn-ui/ui/issues/8788 | button / card / input / textarea / badge / avatar / dialog / alert-dialog / switch（开关）/ checkbox / tabs / tooltip / popover / dropdown-menu / select / radio-group / skeleton / alert / accordion / breadcrumb / calendar / chart … | 🔴 **假玻璃**：issue 自述 "40+ glassmorphic React/TypeScript components … enhanced visual effects (glow, shimmer, ripple)" | 按 shadcn 命名空间方式接入（`components.json` 的 `registries` 指向上述 URL）；**具体 add 命令未核实** |
| **Raya UI**（Vue / Nuxt） | https://www.raya-ui.com/docs/components/liquid-glass（直连 429 限流，内容由 exa 抓取） | `LiquidGlass` 单组件（卡片/面板形态，可承载任意内容） | 🟢 **真折射，且是光学正确度最高的 Web 实现之一**：文档明确"**Bezel 高度函数 → 法线 → Snell 定律（n₁·sinθ₁ = n₂·sinθ₂）→ 横向位移 h·tan(θ₁−θ₂)**"，圆角矩形 **SDF** 提供距离与法线，128 采样烘焙成 canvas 位移贴图（R/G，128 中性），第二张图烘焙 **specular 边缘光**；`surface` 可选 `convexSquircle`（超椭圆，Apple 偏好）/`convexCircle`/`concave`/`lip`。**Chromium only** | `npx raya-ui@latest add liquid-glass` |
| **SmoothUI Glass Card** | https://smoothui.dev/docs/components/glass-card（直连 curl 000，内容由 exa 抓取） | Glass Card（可拖拽/展开的玻璃面板） | 🟡 **位移但非光学**：`feTurbulence` + `feDisplacementMap` 跑在**边缘环带**的 `backdrop-filter` 里（`mask-composite` 裁成 ring），边缘确实弯折背景，但位移由湍流噪声驱动而非 SDF/Snell；`refraction={0}` 可关掉弯折只留边缘与高光。Chromium only | shadcn CLI 安装（**具体命令未核实**） |
| **websiteglass.com** | https://websiteglass.com/docs/components/glass（直连 curl 000，内容由 exa 抓取） | 导出三件套：`Glass`（圆角盒，折射内部内容）、`GlassLens`（可拖拽镜片）、`GlassSurface`（**无位移**，纯磨砂面板，给 popover/dialog 用） | 🟢 **真折射**：`<canvas>` 生成位移贴图 PNG（R/G = X/Y 位移，中部平坦、边缘陡增，`dome` 项做中心放大）→ `feDisplacementMap` → 作为 `backdrop-filter`。Chromium only，Safari/FF 自动降级磨砂 | 安装产出 `components/ui/glass.tsx` + `components/ui/glass-motion.ts`（命令原文未抓到完整行，**未核实**） |

### 1.2 知名 UI 组件库 / 模板市场

| 名称 | URL（已抓取） | 提供的玻璃形态 | 折射判定 | 安装方式 |
| --- | --- | --- | --- | --- |
| **MagicUI** | https://magicui.design/docs/components · 组件清单页 | `Lens`（跟随鼠标的放大镜）、`Magic Card`、`Shimmer Button`、`Glare Hover`、`Shine Border`、`Progressive Blur`、`Dock` 等；列表里**没有** liquid glass 组件 | 🔴 **假玻璃**：`Lens` 文档只暴露 `zoomFactor/lensSize/isStatic`（是**缩放放大**，不是边缘折射）；`Shimmer Button` 是 perimeter 流光；`Magic Card` 是 hover 聚光+边框高光。另有社区 PR 提过 `GlassmorphismButton`（https://github.com/magicuidesign/magicui/pull/649），**是否合入未核实** | registry 命名空间：`pnpm dlx shadcn@latest add @magicui/lens`（Lens 页原文）/ `@magicui/shimmer-button` |
| **Aceternity UI** | https://ui.aceternity.com/docs/cli · 组件页：https://ui.aceternity.com/components/glare-card · https://ui.aceternity.com/components/3d-card-effect · https://ui.aceternity.com/components/comet-card · https://ui.aceternity.com/components/lens · blocks 清单 https://ui.aceternity.com/llms.txt | `Glare Card`（hover 炫光）、`3D Card Effect`、`Comet Card`（透视倾斜）、`Lens`（放大镜）、`Cards`、blocks 里的 "**glassmorphism cards**"（Stats With Gradient，页内自述） | 🔴 **假玻璃 / 纯高光**：全部为 hover 高光、3D 倾斜与缩放，未出现位移贴图 | `npx shadcn@latest add @aceternity/<component>`；`components.json` 配 `"@aceternity": "https://ui.aceternity.com/registry/{name}.json"` |
| **HeroUI（React）** | https://heroui.com/ · 玻璃主题（Pro）：https://heroui.pro/docs/react/getting-started/theming · 旧文档同页：https://docs.heroui.pro/docs/react/getting-started/theming · Modal backdrop: https://heroui.com/en/docs/react/components/modal | **Glass 主题**（`data-theme="glass-light" / "glass-dark"`）覆盖 cards / popovers / modals / dropdowns / fields 等所有用阴影的组件；`--glass-blur` 调模糊；Modal 有 `backdrop="blur"` 变体 | 🔴 **假玻璃**：主题原文 "A glassmorphism theme with **backdrop blur**, semi-transparent surfaces, and soft overlay shadows… overrides shadow-using components with `backdrop-filter: blur(...)`"。**付费（HeroUI Pro）** | `@import "@heroui-pro/react/themes/glass";`（在 `tailwindcss`、`@heroui/styles`、`@heroui-pro/react/css` 之后）；装 Pro 包 |
| **HeroUI Native Pro（React Native）** | https://heroui.pro/docs/native/themes/glass · 发布说明 https://heroui.pro/docs/native/releases/beta-8 | **Glass 主题**：`GlassView`、`Dialog.ContentBackground`、`Popover.ContentBackground`、`Input.Background`、`Widget.Background`、`Surface.Background`、`NumberPad.KeyBackground`、`FAB.Overlay variant="blur"`、`BottomSheet/Dialog` blur 遮罩 | 🔴 **假玻璃（原生真实模糊，但无折射）**：走 `expo-blur` 挂**原生模糊层**，文档明确"Real backdrop blur only exists on iOS"，Android/web/缺 `expo-blur` 时退回**不透明** `fallbackColor`。**付费（Pro）** | 装 `expo-blur`，在 `global.css` 里 `heroui-native-pro/themes/glass`（必须在 base styles 之后） |
| **Once UI** | https://once-ui.com/ · https://docs.once-ui.com/components/flex · 主题配置 https://docs.once-ui.com/once-ui/contexts/themeProvider · Background 组件 https://docs.once-ui.com/once-ui/components/background | **没有玻璃组件**；只在 `Flex`/`Grid` 上提供 `backdropBlur` 类属性（档位 xs 0.25rem / s 0.5rem / m 1rem / l 2rem / xl 3rem）+ `blur`，主题里 `surface: "translucent"`；`Background` 组件只做渐变/点阵/网格/线条/遮罩 | 🔴 **假玻璃（且只是工具属性）**：`backdropBlur` 即 `backdrop-filter`，无折射 | `npm i @once-ui-system/core`（README 提及 `@once-ui-system/core`） |
| **Nuxt UI** | https://ui.nuxt.com/ · 组件总表 https://ui.nuxt.com/docs/components · 组件清单 https://ui3.nuxt.com/components | **没有任何 glass / liquid glass 组件或主题**（125+ 组件为 Reka UI + Tailwind 常规件） | 🔴 **需自建**：只能自己写 Tailwind `backdrop-blur-*` 工具类 | — |
| **Vuetify** | https://vuetifyjs.com/en/features/theme/ · 更新日志 https://vuetifyjs.com/en/blog/september-2025-update/ | **未发现** liquid glass / glassmorphism 特性；主题系统是 Material Design 3 的 colors + options（light/dark/system） | 🔴 **需自建** | — |
| **Konsta UI** | https://konstaui.com/vue/glass · https://konstaui.com/react/glass（均 HTTP 200） | `Glass` 组件（Vue 与 React 均有），并被 Navbar / Toolbar / Tabbar / Popover 内部复用；`highlight` 属性做指针跟随高光 | 🔴 **假玻璃**：文档自述"translucent, frosted surface with a **backdrop blur** and subtle inner highlights"；且**仅 iOS 主题生效**，Material 主题下退化为普通元素 | npm 装 `konsta`（**包名/命令未核实**） |
| **ui-layouts** | https://github.com/ui-layouts/uilayouts/blob/main/apps/ui-layout/content/components/liquid-glass.mdx | `LiquidGlass` 卡片：`draggable`、`expandable`、`blurIntensity`（sm/md/lg/xl）、`glowIntensity`、`shadowIntensity`、`borderRadius` | 🔴 **假玻璃**：props 全部是 backdrop blur + glow + shadow | registry JSON（`@ui-layouts` 命名空间，**命令未核实**） |
| **21st.dev** | https://21st.dev/community/components/magicui/shimmer-button | 社区组件聚合站（收录 MagicUI 等） | 取决于收录来源（多为 🔴） | 站内复制 / CLI |

### 1.3 Tailwind 插件生态（v4 为主）

| 包 | URL | 形态 | 折射判定 | 安装 |
| --- | --- | --- | --- | --- |
| **tw-glass** | https://www.npmjs.com/package/tw-glass · 仓库 https://github.com/assistant-ui/assistant-ui | Tailwind **v4** 插件；`glass`（折射）+ `glass-surface`（磨砂面板）+ `glass-blur-{n}` / `glass-saturation-{n}` / `glass-brightness-{n}` | 🟢 **真折射**：npm 描述 "glass refraction effects via SVG displacement maps"，用内联 SVG 位移贴图 + `filterUnits="objectBoundingBox"` 让折射随元素尺寸自动缩放；纯 CSS 无 JS | `npm install tw-glass` + `@import "tw-glass";` |
| **liquidglass-tailwind** | https://www.npmjs.com/package/liquidglass-tailwind | `glass-card` / `glass-shine` / `glass-surface(-sm/-lg/-xl)` / `bg-glass-*` / `border-glass-border` / `rounded-glass*` / `shadow-glass*`；附 Claude Code skill | 🔴 **偏假玻璃**（描述写了 "refraction, specular highlights"，但类清单只有 `backdrop-filter` + saturate + specular 覆盖层，**未检出位移贴图**） | `npm install liquidglass-tailwind` + `@plugin "liquidglass-tailwind";` |
| **@casoon/tailwindcss-glass** | https://www.npmjs.com/package/@casoon/tailwindcss-glass · repo https://github.com/casoon/tailwindcss-effects | `cs-glass` / `cs-glass-light` / `cs-glass-blur` / `cs-glass-dark` / `cs-glass-card` / `cs-glass-modal` / `cs-glass-backdrop` + CSS 变量主题（`--cs-glass-*`）；`prefers-contrast` 降级 | 🔴 **假玻璃**：自述 "Pure glassmorphism effects … backdrop-filter utilities" | `npm install @casoon/tailwindcss-glass` + `@import "@casoon/tailwindcss-glass";` |
| **@bebeal/tailwind-glass** | https://github.com/bebeal/tailwind-glass | `glass-{spacing}` 单类磨砂 | 🔴 **假玻璃**："glass-like frosted transparency effect" | `npm install @bebeal/tailwind-glass --save-dev`；v4 用 `@plugin '@bebeal/tailwind-glass';` |
| **tailwindcss-glassmorphism** | https://github.com/gkemp94/tailwindcss-glassmorphism | `glass-sm` / `glass` / `glass-md` / `glass-lg` / `glass-xl` / `glass-2xl` / `glass-none` | 🔴 **假玻璃** | `npm install tailwindcss-glassmorphism --save` + plugins 数组 |
| **Tailwind 官方工具类** | https://tailwindcss.com/docs/backdrop-filter-blur | `backdrop-blur-xs/sm/md/lg/xl/2xl/3xl`、`backdrop-blur-[…]`、`backdrop-blur-(…)`、`--blur-*` 主题变量 | 🔴 **假玻璃（原语）**：纯 `backdrop-filter: blur()`，无折射 | 内置 |

### 1.4 React / Vue / Svelte / Web Components 独立库（按"是否真折射"分组）

**🟢 真折射组（Web，SVG/WebGL 位移）**

| 包 / 项目 | URL | 关键参数与光学模型 | npm 事实（已抓取） | 浏览器现实 |
| --- | --- | --- | --- | --- |
| `liquid-glass-react` | https://www.npmjs.com/package/liquid-glass-react | `displacementScale`(70) / `aberrationIntensity`(2) / `elasticity` / `mode: standard\|polar\|prominent\|shader`；自述 "Proper edgy bending and refraction"、"Edges and highlights take on the underlying light" | v1.1.1，MIT，最后发布 2025-06-11，**周下载 32,552**（生态里最主流） | ⚠️ README 明示 **Safari / Firefox 仅部分支持，位移不可见** |
| `liquid-glass-component` | https://www.npmjs.com/package/liquid-glass-component · https://exist08.github.io/liquid-glass-component/ | `feDisplacementMap`；`noiseType: fbm\|perlin\|ridged\|curl\|value`（**噪声位移**）、`frequency/octaves/seed`；`blur:0` = 纯位移 | v1.1.4，MIT，发布于 2026-05-21，周下载 25 | `backdrop-filter: url(#svg-filter)`，老浏览器退化为带色矩形（无 warp） |
| `liquid-glass-web-react` | https://www.npmjs.com/package/liquid-glass-web-react | 运行时**生成位移贴图 PNG**（R/G = 位移、B = 烘焙高光、alpha = 镜片形状裁剪）+ `feDisplacementMap` **作用于内容自身**；三档位移做色散；四重对称只算 1/4；~5 kB | v0.1.1，MIT，发布于 2026-06-10，周下载 **3,910** | 自述 Chrome/Safari/Firefox 均可用（不走 `backdrop-filter`）；Safari 对源图尺寸有上限 |
| `simple-liquid-glass` | https://www.npmjs.com/package/simple-liquid-glass · https://glass.lucaperullo.it/ | 多引擎自动切换：Chromium→SVG 位移、iOS→**WebGL**（`LiquidGlassScene`/`backdropRef`）、桌面 Safari→边缘镜像、Firefox→DOM mirror；`lensProfile: player\|loupe\|material`；色散/像差/渐变边框 | v5.4.0，MIT，**更新至 2026-10-10**，周下载 **2,132**；React 16.8–19 + **Web Component**（Vue/Svelte/Astro/纯 HTML 可用） | README 给出逐引擎表格；WebKit bug 245510 是根因 |
| `react-glassy` | https://www.npmjs.com/package/react-glassy · 文档 https://react-glassy-docs.vercel.app | `LensGlass`（"physics-based lens refraction with geometry-aware displacement maps"）、`EdgeGlass`（**只折射边缘、中心不扭曲**，尺寸无关 filter）；`preset="frost"` 等 | v0.6.0，MIT，发布于 2026-08-09，周下载 27 | 未在 README 声明浏览器差异（未核实） |
| `@khoivudev/liquid-glass-react` | https://www.npmjs.com/package/@khoivudev/liquid-glass-react | 明确 **Snell 定律**：`refractiveIndex`(1.5，水 1.33)、`glassThickness`(50)、`bezelWidth`(15)、`specularSaturation`；Canvas 生成位移贴图 → SVG `feDisplacementMap` → CSS `backdrop-filter` | v1.0.13，MIT，发布于 2025-12-23，周下载 8；**依赖 `canvas` + `motion`**（体积/原生编译风险） | 依赖 `backdrop-filter: url()`，即 Chromium only（README 未明写） |
| `react-liquid-glass-svg` | https://github.com/yurkagon/react-liquid-glass-svg · https://www.npmjs.com/package/react-liquid-glass-svg | `feTurbulence` → `feDisplacementMap` → `backdrop-filter: blur()`；~2 KB；`glassBorder` 做 iOS 式内高光 | v1.0.5，MIT，发布于 2026-06-19，周下载 373 | 自述 Chrome 90+/Edge 90+/Opera 76+/**Firefox 103+** 全效果；Safari 16+ 只做 noise+blur |
| `@aslanonur/liquid-glass-vue` | https://www.npmjs.com/package/@aslanonur/liquid-glass-vue · https://github.com/aslanon/liquid-glass-vue | Vue3/Nuxt3 版 `liquid-glass-react`：`displacementScale`/`aberrationIntensity`/`elasticity`/`mode: standard\|polar` | v1.1.3，MIT，发布于 2025-06-11，周下载 67 | 同上（Chromium only） |
| `@lollipopkit/liquid-glass`（`-react` / `-vue` / `-svelte` / `-vite`） | https://github.com/lollipopkit/liquid-glass | 核心算法 + 框架组件；`mode: auto\|static\|runtime` 控制位移资源在构建期还是运行期生成 | core v0.2.1，MIT，发布于 2026-04-13，周下载 16 | 未核实 |
| `liquid-glass-js`（eamonliu） | https://www.npmjs.com/package/liquid-glass-js | "Cross-browser liquid-glass refraction (Chrome / Safari / Firefox). Real optical displacement with magnification, chromatic…" | v0.1.0，MIT，发布于 2026-06-10，周下载 196 | 自述跨浏览器（未核实实现细节） |
| **glass-lens**（courtsimas） | https://courtsimas.github.io/glass-lens/ | 单张 canvas 生成位移贴图（R/G，128 中性）+ `feDisplacementMap`，**关键技巧：所有几何值用 `objectBoundingBox` 分数**，绕过 WebKit 无法解析 `userSpaceOnUse` 的限制；filter 每次更新换新 ID 防 Safari 缓存；"glass 弯曲的是页面自身像素"，文字仍可选中/点链接 | 无 npm 包（**未核实**） | **跨浏览器（含 Safari/Firefox）**，不走 `backdrop-filter` |
| **liquid-svelte**（quentin-r37） | https://github.com/quentin-r37/liquid-svelte | Svelte 5；自述"element 轮廓的 **SDF** + 完整**向量 Snell 折射**穿过可配置 bezel + 每实例 SVG 位移 filter 经 `backdrop-filter: url(#…)`"；`cornerShape: round\|continuous\|squircle\|superellipse K`、`profile: convex-squircle\|convex-circle\|concave\|lip`、`variant: regular\|clear`、`chromaticAberration`；**13 个组件**：LiquidGlass / LiquidButton / LiquidSwitch（开关）/ LiquidSlider / LiquidTabs / LiquidMenu / LiquidSearchField / LiquidToolbar / LiquidNavBar（导航栏）/ LiquidScrollEdge / LiquidCard / LiquidPopover / LiquidDialog / LiquidLens | `npm view liquid-svelte` → **Not found**（仅 GitHub 分发，npm 包名未核实） | 三档：`full`（Chromium 才有折射）/ `degraded`（blur，SSR 档）/ `flat`；`mode` 可强制 |
| **rukkiecodes/liquid-glass** | https://github.com/rukkiecodes/liquid-glass · demo https://rukkiecodes.github.io/liquid-glass/ | 四步逐像素：**圆角矩形 SDF → 高度场求法线（lens 四分之一圆 / smoothstep）→ Snell 折射穿板（`ior` 1.45）→ Blinn–Phong 出边缘高光**；`bezelWidth`/`depth`/`profile`/`specular`；同一套数学 CPU 出 SVG 位移贴图（Web）+ GPU 出 **SKSL**（RN Skia），函数名 1:1 | MIT（README 尾部），无 npm 包 | Chromium 得真折射；Safari/FF 降级 blur+saturate（但仍画边缘高光） |

**🔴 假玻璃组（打"liquid glass"旗号但无折射）**

| 包 / 项目 | URL | 说明 | npm 事实 |
| --- | --- | --- | --- |
| `glassgradients` | https://github.com/Brennoleon/glassgradients · https://www.npmjs.com/package/glassgradients | 玻璃面板**系统**：`frost`/`surface`/`gradient` 三模式、`.glass` DSL 编译静态 CSS、32 个官方原语（GlassPanel/Card/Button/Navbar/Sidebar/Modal/Toolbar/Table/CommandPalette/Inspector/Terminal/Dock…）、12 个适配器（React/Preact/Vue/Svelte/Solid/Astro/Nuxt/UnoCSS/**Tailwind v4**/**shadcn spec**）；有 `caustic`/`liquid`/`iridescent` 等"效果名"，但实现是磨砂 + 渐变 + 动态模糊场 | v1.2.2，MIT，发布于 2026-05-12，周下载 3 |
| `liquid-glass-component-kit` | https://www.npmjs.com/package/liquid-glass-component-kit · https://h0rhay.github.io/liquid-glass-component-kit/ | 零依赖 vanilla + React hooks；`@supports (backdrop-filter: url(#test))` 才追加 SVG 畸变（渐进增强），基座是 blur+saturate+contrast | v1.0.3，MIT，发布于 2025-08-23，周下载 24 |
| `glass-ui-vue` | https://www.npmjs.com/package/glass-ui-vue · https://github.com/suraj-bharti/glass-ui | Vue 3 玻璃拟态套件：Panel / Stack / Button / Alert / Badge / Input / Grid / Toaster | v1.3.18，MIT，发布于 2025-08-09，周下载 1 |
| **liquidcn**（gstohl） | https://github.com/gstohl/liquidcn | SvelteKit + bits-ui + Tailwind v4，**46 个组件**（Button…Calendar/Combobox/DatePicker）；token：`.glass { background: oklch(0.98 0 0 / 0.12); backdrop-filter: blur(24px); }`、`--shadow-glass` 含 `inset 0 1px 0` 高光 | `npx @gstohl/liquidcn add button` |
| **GlassLikeUI**（DeveloperBeau） | https://github.com/DeveloperBeau/GlassLikeUI | Svelte 5；自述 "**Pseudo-element lensing**"（伪元素模拟边缘），组件齐全：Glass / GlassCard / GlassEffectContainer / GlassDimLayer / GlassMorph / LensFilters / Sheet / NavigationBar / TabView / Button / Badge / Text / List… | GPLv3（**注意传染性**） |
| **Tozaburo/liquid-glass-svelte** | https://github.com/Tozaburo/liquid-glass-svelte | 纯 CSS 分层：`mainBlur` / `edgeBlur` / `edgeGradientWidth` / `sheenBlur` / `sheenWidth` —— 无位移 | — |
| **danilofiumi/liquid-glass-svelte** | https://github.com/danilofiumi/liquid-glass-svelte | Svelte 编译为 **Web Component** `<sv-liquid-glass>`（React/Vue/Angular/纯 HTML 均可用）；自述 "true liquid distortion"（**实现方式未核实**） | — |
| **ui-layouts LiquidGlass** | 见 §1.2 | 拖拽/展开玻璃卡 | — |
| **HeroUI / Konsta / Once UI / Nuxt UI / Vuetify** | 见 §1.2 | 主题或工具属性级 | — |

---

## 2. 纯 CSS「玻璃拟态」现成方案与生成器

> ⚠️ **本节全部条目均无边缘折射**。它们只做四件事：① `backdrop-filter: blur()` 模糊背景；② `rgba()` 半透明填充；③ 1px 半透明描边；④ `inset` 高光 / 渐变伪元素"假装"受光边缘。
> **与真液态玻璃的本质区别**：真液态玻璃会**弯曲**背景像素（边缘处出现位移、放大、色散），因此背景里的直线在玻璃边缘会弯折、中心文字仍然清晰；玻璃拟态只是**把背景糊掉**，几何关系完全不变——直线穿过玻璃边缘还是直线。
> 另一条判据：**真折射必须有一张随形状生成的位移贴图**（PNG/Canvas/SVG 内联），或者在 shader 里逐像素求折射。只写 CSS 属性达不到。

### 2.1 生成器（复制即用的 CSS）

| 生成器 | URL | 可调参数 | 产出 | 折射 |
| --- | --- | --- | --- | --- |
| **css.glass** | https://css.glass/（HTTP 200） · 源码 https://github.com/miketromba/css.glass | Transparency / Blur / Color / Outline 四个滑块 + 可拖动预览 | 典型产出：`background: rgba(255,255,255,0.2); border-radius:16px; box-shadow: 0 4px 30px rgba(0,0,0,0.1); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); border: 1px solid rgba(255,255,255,0.3);` | 🔴 无 |
| **glassmorphism.com**（Hype4 / Michal Malewicz，"命名者本人"） | https://glassmorphism.com/（直连 curl 429 限流；页面正文由 exa 抓取） | 恰好三个滑块：**Blur 20 / Refraction 0.15 / Depth 10** | 实测产出 CSS **只有**：`background: rgba(255,255,255,0.15)`、`backdrop-filter: blur(20px)`、`border-radius:20px`、`border:1px solid rgba(255,255,255,0.3)`、多层 `box-shadow: … inset 0 1px 0 rgba(255,255,255,.5), inset 0 -1px 0 …, inset 0 0 20px 10px rgba(255,255,255,1)`，外加 `::before`/`::after` 两条渐变边缘高光线。**无 SVG filter、无位移贴图** | 🔴 **无（命名陷阱）**：滑块名 "Refraction" 对应的是内发光高光，不是边缘折射 |
| **Hype4 Academy 生成器** | https://hype4.academy/tools/glassmorphism-generator | 原版生成器，同一学派 | 同上风格 | 🔴 无 |
| **W3Schools 生成器** | https://www.w3schools.com/tools/tool_css_glassmorphism.php | Blur / Transparency / Saturation / Border Opacity / Border Radius / Tint Color | 页面自述"relies on the CSS `backdrop-filter` property combined with a semi-transparent background color" | 🔴 无 |
| **uitweak** | https://uitweak.com/glass-generator | 10 个预设（Frosted 16px / Crystal 4px / Ice 24px…）、噪点纹理、多层深度、动画边框；导出 **CSS / Tailwind / React / SCSS** 四种格式 | `background: rgba(255,255,255,0.2); backdrop-filter: blur(15px) saturate(1) brightness(1); …` | 🔴 无 |
| **r3dhulk Playground** | https://r3dhulk.github.io/glassmorphism-generator/ | 参数化 + SCSS mixin | 给出 `@mixin glassmorphism($bg-opacity,$blur,…)` | 🔴 无 |

### 2.2 CSS 变量主题包 / 工具类

- **Tailwind 官方**：`backdrop-blur-*`（https://tailwindcss.com/docs/backdrop-filter-blur）——玻璃拟态的最小原语。
- **@casoon/tailwindcss-glass**：`--cs-glass-white/black/blue/…`、`--cs-glass-bg-light/medium/strong`、`--cs-glass-border-*`、`--cs-glass-shadow-*`、`--cs-glass-blur-sm/base/lg/xl` 全套变量 + `cs-glass-*` 组件类；带 `@media (prefers-contrast: high)` 降级。
- **liquidglass-tailwind**：`colors.glass.*`、`colors.glass-border.*`、`borderRadius.glass*`、`boxShadow.glass*` 四组主题 token + `glass-shine` 高光层；支持 `prefers-reduced-transparency` / `prefers-reduced-motion`。
- **liquidcn**：`.glass` / `.glass-heavy` / `.glass-light` + `--shadow-glass`（含 `inset 0 1px 0` specular）+ `--color-glass-border`，Tailwind v4 `@theme`。
- **HeroUI Pro Glass 主题**：`--glass-blur` 单一旋钮（见 §1.2）。
- **glassgradients**：`theme/tokens` + `createGlassThemeScript` / `createGlassTokens` SSR 防闪烁（见 §1.4）。

### 2.3 工程化提醒（纯 CSS 路线的通病）

抓取到的 2025 年实践文章（https://pixcode.io/en/blog/css-glassmorphism-2025/）总结：模糊半径生产环境建议 **8–16px**（>20px 在中低端 Android 掉帧）；**不要动画 `backdrop-filter`**（动 `opacity`/`transform`）；必须配 `@supports (backdrop-filter: blur(1px))` 的**不透明兜底**（否则 4% 环境显示为破版），并给 `prefers-reduced-motion` / `prefers-reduced-transparency` 降级；对比度无法在设计期保证（WCAG 2.1 AA 正文 4.5:1），需 text-shadow 或给文字加深色底。

---

## 3. 原生 / 跨端参照实现（光学正确性的参照物）

### 3.1 Apple（iOS 26 / macOS Tahoe）：SwiftUI `.glassEffect`

| 内容 | URL |
| --- | --- |
| `glassEffect(_:in:)` | https://developer.apple.com/documentation/swiftui/view/glasseffect(_:in:) |
| `Glass`（material 类型，`.regular` / `.clear`、`.tint()`、`.interactive()`） | https://developer.apple.com/documentation/swiftui/glass |
| `GlassEffectContainer`（多块玻璃合并渲染 + 形态互变） | https://developer.apple.com/documentation/swiftui/glasseffectcontainer |
| Applying Liquid Glass to custom views | https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views |
| Adopting Liquid Glass（含 `.md` 纯文本版可抓全） | https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass |
| Landmarks 示例（自定义玻璃徽章 + morph） | https://developer.apple.com/documentation/SwiftUI/Landmarks-Building-an-app-with-Liquid-Glass |
| WWDC25 · Meet Liquid Glass（219） | https://developer.apple.com/videos/play/wwdc2025/219/ |
| WWDC25 · Build a SwiftUI app with the new design（323，含 `.glassEffect()` / `.buttonStyle(.glass)` / `GlassEffectContainer` / `glassEffectID` 代码） | https://developer.apple.com/videos/play/wwdc2025/323/ |
| WWDC25 · Build an AppKit app with the new design（310，`NSGlassEffectView` / `NSGlassEffectContainerView` / scroll edge effect） | https://developer.apple.com/videos/play/wwdc2025/310/ |

**光学模型（按 Apple 公开材料的原话）**：

- 核心机制叫 **Lensing（透镜效应）**："previous materials **scattered** light, this new set of materials dynamically **bends, shapes, and concentrates** light in real time"；玻璃"materialize / dematerialize"是通过**逐渐调制光弯折量**完成的，而不是淡入淡出（WWDC25-219）。
- 分层系统：highlight 层（光源随几何与设备运动移动）、shadow 层（**感知背后内容**，压在文字上时加深、压在浅色实底上时变淡）、tint 层（按背后亮度生成色调）、adaptive dynamic range。
- **尺寸相关**：玻璃 flex/morph 变大时，"more pronounced **lensing and refraction** effects, deeper shadows, softer scattering"——即折射强度随形状尺寸变化。
- **玻璃不能采样玻璃**："glass can't directly sample other glass"，采样区域大于自身，所以多块玻璃必须放进 `GlassEffectContainer` 共享采样区（否则视觉不一致），同时这也是性能优化（整个 group 只做一次采样）。
- 两个变体：**Regular**（自适应）与 **Clear**（永久透明，需 dimming 层保证可读），二者不可混用。
- `glassEffect(_:in:)` 默认形状是 **Capsule**，可用 `in: .rect(cornerRadius: 16)` 换成圆角矩形；`.interactive()` 让玻璃在交互时 scale/bounce/shimmer。

> ⚠️ **诚实标注**：Apple **没有公开** Liquid Glass 的光学公式（无 Snell 系数、无 SDF/高度场、无位移贴图规范、无公开 shader）。上面这些是公开文档/WWDC 中可核实的行为描述。任何声称"完全复刻 Apple 光学参数"的第三方实现，其参数都是**自行拟合**的。

### 3.2 Android / Compose Multiplatform：Kyant0/AndroidLiquidGlass（现名 "Liquid Glass (Backdrop)"）

| 内容 | URL |
| --- | --- |
| 仓库（README 已抓取） | https://github.com/Kyant0/AndroidLiquidGlass · https://raw.githubusercontent.com/Kyant0/AndroidLiquidGlass/master/README.md |
| 文档 | https://kyant.gitbook.io/backdrop |
| Effects API（`lens(...)` 等） | https://kyant.gitbook.io/backdrop/api/backdrop-effects |
| 2.0.0 发布说明（转为 Compose Multiplatform） | https://github.com/Kyant0/AndroidLiquidGlass/releases/tag/2.0.0 |
| 示例组件源码（LiquidSlider，真实调用面） | https://github.com/Kyant0/AndroidLiquidGlass/blob/kmp/app/src/commonMain/kotlin/com/kyant/backdrop/catalog/components/LiquidSlider.kt |

- **定位**："A customizable Liquid Glass effect library for **Compose Multiplatform**"；README 明说**不含高层组件**，需要自己拼；仓库自带示例：`LiquidButton`、`LiquidToggle`（开关）、`LiquidSlider`、`LiquidBottomTabs`（底部导航），以及 catalog APK。
- **光学模型（可核实到 API 签名）**：库把背景绘制成一份 **backdrop 副本**到前景，然后叠加 `RenderEffect`：
  - `lens(refractionHeight: Float, refractionAmount: Float = height, depthEffect: Boolean = false, chromaticAberration: Boolean = false)` —— 文档原话 "Simulates a glass lens effect with **refraction** and optional depth or chromatic aberration"；**使用 lens 时 `shape` 必须是 `CornerBasedShape`**（圆角/超椭圆族），否则无法求法线。
  - `blur(radius, edgeTreatment = TileMode.…)`、`colorControls(saturation)`、`runtimeShaderEffect(key, shaderString, uniformShaderName) { … }`（可写 **AGSL** 自定义 shader）、`highlight`（`Highlight.Ambient` / `Highlight.Default`）、`shadow`、`innerShadow`。
  - 平台门槛：**effect 需 Android 12+；涉及 `RuntimeShader` 的效果需 Android 13+**。
  - 示例里的组合是 `blur(8dp*(1-progress)) + lens(10dp*progress, 14dp*progress, chromaticAberration = true)`，即**按压缩放时把模糊换成折射**——这正是 Apple "材质变厚"思路的第三方实现。
- 安装：Gradle `implementation("io.github.kyant0:backdrop:<version>")`（Maven Central，版本号见 README badge）。

### 3.3 Flutter：`liquid_glass_renderer`

| 内容 | URL |
| --- | --- |
| pub.dev 页面（README 已抓取） | https://pub.dev/packages/liquid_glass_renderer |

- 版本 **0.2.0-dev.4**，发布者 `whynotmake.it`；页面标注 **EXPERIMENTAL / 谨慎上生产**。
- **光学模型**："takes the pixels of the content behind the glass widget and **distorts** them"；形状用 **`LiquidRoundedSuperellipse(borderRadius:)`**（即 **squircle 超椭圆**，不是普通圆角矩形）；可调 thickness / tint / lighting。
- 组件：`LiquidGlassLayer`（必需父层，共享设置与纹理）、`LiquidGlass`、`LiquidGlassBlendGroup`（多块玻璃**液态融合**，**上限 16 个 shape**）、**`FakeGlass`（明确"无折射"的廉价替代）**、`GlassGlow`（触摸发光）、`LiquidStretch`（挤压拉伸）、`Glassify`（实验，把玻璃效果套到任意 widget 上）。
- 硬限制：**仅 Impeller**（Web / Windows / Linux **完全不支持**，Skia 不支持）；shape 动画期间因 Flutter 纹理释放 bug 有内存尖峰；blur 与融合同时用时出 artifact。

### 3.4 React Native

| 实现 | URL | 后端 / 光学模型 | npm 事实 |
| --- | --- | --- | --- |
| **React Native Skia 官方示例** | 目录 https://github.com/Shopify/react-native-skia/tree/main/apps/example/src/Examples/LiquidGlass · 入口源码 https://raw.githubusercontent.com/Shopify/react-native-skia/main/apps/example/src/Examples/LiquidGlass/index.tsx（HTTP 200） · 位移示例 https://raw.githubusercontent.com/Shopify/react-native-skia/main/apps/example/src/Examples/LiquidGlass/DisplacementMap1.tsx · 玻璃拟态对照示例 https://raw.githubusercontent.com/Shopify/react-native-skia/main/apps/example/src/Examples/Glassmorphism/Glassmorphism.tsx | 官方 Liquid Glass 示例分 6 个路由：`List` / `LiquidShape` / `DisplacementMap1` / `DisplacementMap2` / `Shader1` / `Shader2`。**DisplacementMap1 实测源码**：`Skia.ImageFilter.MakeDisplacementMap(ColorChannel.R, ColorChannel.G, 40, shader)` + `MakeCompose` + `MakeBlur(2,2,TileMode.Clamp,…)` —— **R/G 通道位移 + 模糊**，即官方的"折射"教学路径；对照用的 `Glassmorphism` 示例则只有 `BackdropFilter filter={<Blur blur={10} />}`（**这就是 🔴 与 🟢 的官方分界**） | 无独立包（示例代码） |
| **rukkiecodes/liquid-glass** | https://github.com/rukkiecodes/liquid-glass · demo https://rukkiecodes.github.io/liquid-glass/ | **同一套物理模型双后端**：CPU 光栅化 → SVG 位移贴图（Web）；`@shopify/react-native-skia` 的 **SKSL runtime shader**（原生 GPU 逐像素，含 R/G/B 分通道的色散）。模型 = 圆角盒 **SDF** → 高度场法线（`lens` 四分之一圆 / `smooth` smoothstep）→ **Snell 折射**（`ior` 1.45，穿板 `depth`）→ Blinn–Phong 边缘高光；平坦台面不弯折，所以**中心保持可读** | MIT，无 npm 包 |
| **alexandrius/liquid-glass-rn-skia** | https://github.com/alexandrius/liquid-glass-rn-skia | 单个 **SkSL fragment shader**（`Skia.RuntimeEffect.Make()`），实为 **Dominaants 的 GLSL "Liquid Glass" shader 的 SkSL 移植**（原始来源 https://www.shadertoy.com/view/3cdXDX）；Reanimated `useDerivedValue` 直接把手势坐标喂 uniform，绕开 bridge；效果 = 实时 blur + distortion + lighting（🟡 视觉效果导向，非 SDF/Snell 光学） | — |
| **@uginy/react-native-liquid-glass** | https://github.com/uginy/react-native-liquid-glass | Android：**AGSL `RuntimeShader`（API 33+）**；iOS：**Metal shader + 共享 backdrop 纹理（iOS 15+）**。props 暴露 `refractionStrength`(0.03)、`chromaticAberration`(0.05)、`edgeGlowIntensity`(Fresnel)、`glareIntensity`、`iridescence`、`noiseIntensity`；预设 `LIQUID_GLASS_DEFAULTS/FROSTED/CRYSTAL/WARM/IRIDESCENT` | v1.2.6，MIT，发布于 2026-02-18，周下载 67；**Expo Go 不支持**，需 dev build，New Architecture |
| **react-native-liquid-glassmorphism** | https://himanshu-lal4.github.io/react-native-liquid-glassmorphism/ · https://github.com/himanshu-lal4/react-native-liquid-glassmorphism | iOS 26：**Apple 原生 `UIGlassEffect` / `UIGlassContainerEffect`**（真·系统材质）；Android 13+：**AGSL 折射 shader** 复刻同一光学（边缘折射 + **色散** + 边缘镜像反射 + Fresnel rim + 倾斜/触摸高光），并用 **smooth-min 逐像素融合**实现"两块玻璃靠近合并"；形状支持 `circle` / `squircle` / `polygon` / 任意（含凹形）SVG path | v1.2.1，MIT，发布于 2026-08-20，**周下载 2,845**；Expo config plugin，新旧架构都支持 |
| **liquidglass-rn**（Junaed93） | https://github.com/Junaed93/liquidglass-rn | 默认 `expo-blur`（🔴）；`experimentalSkia` 打开后走 **Skia AGSL 折射 shader**（"wave distortion, lens pinch, specular highlight, edge glow"）；另有 `LIQUID_FUSION_COLOR_MATRIX`（20 值颜色矩阵把模糊的 Skia 圆阈值化成 metaball 有机形） | v1.0.3，MIT，发布于 2026-06-08，周下载 2；需 Expo dev client |
| **HeroUI Native Pro Glass 主题** | https://heroui.pro/docs/native/themes/glass | `expo-blur` 原生模糊层 + 半透明 token（🔴 无折射）；iOS 才有真实模糊，Android/web 走不透明 fallback | 付费 |

---

## 4. 光学模型 × 平台 汇总对照表

| 实现 | 平台 | 光学模型（可核实表述） | 折射 | 依据 |
| --- | --- | --- | --- | --- |
| SwiftUI `.glassEffect` | iOS 26+ / macOS Tahoe | Apple 私有：公开只称 **Lensing**（动态弯折/汇聚光）+ 分层 highlights/shadows/tint + 尺寸相关折射强度；**无公开公式** | 🟢 | WWDC25-219 / 323 / 310、HIG |
| NSGlassEffectView | macOS | 同上（+ `NSGlassEffectContainerView` 共享采样） | 🟢 | WWDC25-310 |
| Kyant0 Backdrop | Compose Multiplatform（Android 12/13+） | `lens(refractionHeight, refractionAmount, depthEffect, chromaticAberration)`，`CornerBasedShape` 必需；`blur` / `highlight` / `shadow` / `innerShadow`；可插 AGSL `RuntimeShader` | 🟢 | gitbook API + LiquidSlider 源码 |
| liquid_glass_renderer | Flutter（仅 Impeller） | 背景像素 distort + **squircle 超椭圆**形状；`FakeGlass` = 无折射降级 | 🟢 | pub.dev README |
| RN Skia（官方示例） | React Native | `MakeDisplacementMap(R, G, scale)` + Blur（教学路径） | 🟢 | 示例源码 |
| rukkiecodes/liquid-glass | Web + RN Skia | **圆角盒 SDF → 高度场法线 → Snell（ior 1.45）→ Blinn–Phong** | 🟢 | README |
| Raya UI | Vue / Nuxt | **高度函数导数 = 入射角 → Snell → h·tan(θ₁−θ₂)**；圆角矩形 SDF；4 种截面（convexSquircle/convexCircle/concave/lip）；128 采样位移贴图 + specular 图 | 🟢 | 文档 |
| liquid-svelte | Svelte 5 | **轮廓 SDF + 向量 Snell 折射** + 每实例 SVG 位移 filter；`squircle`/superellipse K | 🟢 | README |
| websiteglass | React | Canvas 位移贴图（R/G = XY，128 中性）+ `feDisplacementMap` + 可选 `dome` 球面放大 | 🟢 | 文档 |
| glass-lens | 任意（Web Component 式） | SDF/位移贴图 + `objectBoundingBox` 分数化几何（跨浏览器关键） | 🟢 | 站点 |
| @khoivudev/liquid-glass-react | React | **Snell 定律**（IOR 1.5）+ bezel 几何 → Canvas 位移贴图 | 🟢 | npm README |
| liquid-glass-backdrop-react | React | 物理模型：`glassThickness`(150) / `refractiveIndex`(1.5) / `bezelRatio` / `surface: convex_squircle` | 🟢 | npm README |
| liquid-glass-web-react / liquidglassjs | React / vanilla | 位移贴图 + `feDisplacementMap`（作用于**内容自身**，非 backdrop） | 🟢 | npm / repo README |
| simple-liquid-glass | React + Web Component | SVG / **WebGL** / 镜像多引擎；`lensProfile: player\|loupe\|material` | 🟢 | npm README |
| SmoothUI / react-liquid-glass-svg / liquid-glass-component | React | **噪声驱动位移** | 🟡 | 文档 / npm README |
| react-native-liquid-glassmorphism | RN | iOS 原生 `UIGlassEffect`；Android AGSL 折射 + 色散 + 边缘镜像 + Fresnel | 🟢 | 站点 |
| @uginy/react-native-liquid-glass | RN | AGSL / Metal，`refractionStrength` + 色散 + Fresnel edge | 🟢 | README |
| glassmorphism.com / css.glass / W3Schools / uitweak / r3dhulk | Web | 模糊 + 半透明 + 描边 + inset 高光 | 🔴 | 生成器产出 CSS |
| HeroUI Pro Glass / HeroUI Native Pro Glass / Konsta UI Glass / Once UI `backdropBlur` / MagicUI / Aceternity | Web / RN | `backdrop-filter: blur()` / `expo-blur` | 🔴 | 各自文档 |
| shadcn registries：Ein UI / shadcn-glass-ui / @crenspire/glass-ui | Web | 磨砂 + glow + 描边 | 🔴 | registry 元数据 |

---

## 5. 结论与选型建议

1. **真折射在 Web 上有两条互斥路线，务必分清：**
   - **`backdrop-filter: url(#filter)` 路线**：写法直观（位移贴图当 backdrop 用），但**只有 Chromium 实现**（WebKit bug 245510；Firefox 解析但不绘制）。代表：Raya UI、liquid-svelte、websiteglass、SmoothUI、`liquid-glass-react`、`liquid-glass-backdrop-react`、`@khoivudev/liquid-glass-react`。
   - **弯曲内容自身路线（Aave 方案）**：把 `feDisplacementMap` 作用在**元素自己的像素**上（`filter: url()`），或对内容做一份副本再弯。**Chrome / Safari / Firefox 都能跑**，文字仍可选中、链接仍可点。代表：`liquidglassjs`、`liquid-glass-web-react`、`glass-lens`。技术原典：https://aave.com/design/building-glass-for-the-web （作者 Lochie Axon，**未发布 npm 包**，需自行实现）。
   - 任何要"上生产且要跨浏览器"的需求，只有第二条路线（或像 `simple-liquid-glass` 那样按引擎切 SVG/WebGL/镜像）。
2. **组件生态现状：真折射仍是"单组件库"，不是"整站 UI 套件"。** 带完整组件面（卡片/导航栏/按钮/开关/滑杆/对话框/标签页）又带真折射的只有：**liquid-svelte**（Svelte 5，13 组件）、**Raya UI**（Vue，单组件）、**liquidglassjs**（React，surface/card/dialog）、以及 RN 侧的 **react-native-liquid-glassmorphism**。反过来，组件面最全的（Ein UI 46 项、shadcn-glass-ui 59 项、@crenspire/glass-ui 50 项、liquidcn 46 项）**全是假玻璃**。
3. **命名不可信，看三样东西**：① 是否出现 `feDisplacementMap` / `MakeDisplacementMap` / SkSL/AGSL/Metal shader；② 是否有"生成位移贴图"的代码路径；③ 是否自己承认 Chromium only。三条都不满足的"liquid glass"，一定是磨砂玻璃。
4. **光学正确性的参照物优先看**：Raya UI / liquid-svelte / rukkiecodes（**SDF + Snell + Bezel 高度场**，公式写在文档里，可抄参数）> Kyant0（`lens(refractionHeight, refractionAmount, depthEffect, chromaticAberration)`，工程化最好）> RN 侧 Apple 原生 `UIGlassEffect`（唯一"真·Apple 材质"入口）。**不要指望找到 Apple 的官方光学参数——它没公开。**
5. **无障碍与性能是硬门槛，不是可选项**：抓到的实现里做对了的范本——`prefers-reduced-transparency` 回退不透明（liquidglass-tailwind、liquid-svelte 的 `flat` 档）、`prefers-contrast` 强化边缘（@casoon、glassgradients `contrastMode: safe`）、`prefers-reduced-motion` 冻结高光（SmoothUI）、Raya UI 把贴图烘焙收敛到 `requestAnimationFrame` + 只在尺寸/几何变化时重建、Aave 只算 1/4 象限（四重对称）。
6. **本仓库若要走"真液态玻璃"**：纯 Web 且要跨浏览器 → 参考 `glass-lens` 的 `objectBoundingBox` 技巧 + Aave 的"弯副本、不弯原页"架构；只在 Chromium（如 Electron / 内嵌 WebView）→ 直接抄 Raya UI / rukkiecodes 的 SDF+Snell 参数化实现最省事。

---

### D-附录 A：核实方法与证据等级

> 注：本小节中的 C 级「star / fork 未核实」**已由主代理用 GitHub Search API 补齐**，见本文件 **附录 E.1**（82 条 Web 相关仓库的 star / 语言 / license / 最后提交时间，采集于 2026-10-15）。

| 等级 | 含义 | 本次用到的来源 |
| --- | --- | --- |
| A | 直连抓取成功（HTTP 200） | `raw.githubusercontent.com` 的 README / 示例源码；`registry.npmjs.org` 与 `api.npmjs.org`；`ui.eindev.ir/r/registry.json`；`glass-ui.crenspire.com/r/registry.json`；`css.glass`；`konstaui.com/vue/glass`、`/react/glass` |
| B | 经 exa 抓取到正文/摘要，但直连被墙/限流 | `developer.apple.com`（SPA，只有标题可抓 → 正文改用 WWDC 视频文字稿）、`github.com` HTML（本机直连超时）、`glassmorphism.com`（429）、`raya-ui.com`（429）、`smoothui.dev`、`websiteglass.com`（curl 000）、`pub.dev` |
| C | **未核实** | 所有 star / fork 数；所有未在正文标注具体命令的安装方式；各库的实际渲染效果（本次为文档级调研，未逐库跑 demo 对比像素） |

### D-附录 B：明确"未核实"的项

- **star / fork / watcher 数**：全部未核实（本机无法访问 `github.com` HTML，且约束禁止 `api.github.com`）。唯一例外：exa 抓取 `https://github.com/miketromba/css.glass` 的页面元数据显示 `Stars: 454 / Forks: 12 / Created: 2021-01-14`，**未经二次核实**。
- `@crenspire/glass-ui`、`ui-layouts`、`websiteglass.com`、`SmoothUI` 的**确切 `shadcn add` 命令**：未抓到完整命令原文，只核实了 registry URL 可访问（前两者）或仅有文档描述（后两者）。
- `liquid-svelte` 的 npm 包名：`registry.npmjs.org/liquid-svelte` 返回 `{"error":"package liquid-svelte not found"}`，故只按 GitHub 仓库记录。
- `liquid-glass-react`（rdev）的 GitHub 仓库地址：`raw.githubusercontent.com/rdev/liquid-glass-react/main/README.md` 返回 404，仓库存在性未核实；npm 侧的版本/许可/下载量已核实。
- `liquidglass-tailwind`、`liquid-glass-component-kit`、`glassgradients` 的"refraction"表述：**仅凭类清单判定未检出位移贴图**，未逐行审阅其 CSS/JS 源码。
- `danilofiumi/liquid-glass-svelte` 的 "true liquid distortion"：实现方式未核实。
- MagicUI 的 `GlassmorphismButton` PR（#649）是否合入：未核实。
- Nuxt UI / Vuetify "没有玻璃组件"是基于其组件总表与主题文档的**否定性检索结论**——不排除文档未列出的第三方模板/付费主题中有玻璃皮肤。

---

## 附录 E 全量数据表

### E.1 GitHub 仓库（Web 相关，按 star 降序，共 87 条）

| 仓库 | ★ | 语言 | License | 最后提交 | 说明 |
| --- | ---: | --- | --- | --- | --- |
| [rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react) | 6399 | TypeScript | MIT | 2025-06-13 | Apple's Liquid Glass effect for React |
| [KuekHaoYang/KVideo](https://github.com/KuekHaoYang/KVideo) · [demo](https://kvideo.pages.dev/) | 4179 | TypeScript | MIT | 2026-08-16 | 一个基于 Next.js 16 构建的现代化视频聚合播放平台。采用独特的 "Liquid Glass" 设计语言，提供流畅的视觉体验和强大的视频搜索功能。 |
| [AndrewPrifer/liquid-dom](https://github.com/AndrewPrifer/liquid-dom) · [demo](https://liquid-dom-showcase.vercel.app) | 2546 | TypeScript | MIT | 2026-09-06 | Liquid Glass for the Web |
| [dashersw/liquid-glass-js](https://github.com/dashersw/liquid-glass-js) | 1444 | JavaScript | MIT | 2025-06-12 | Liquid Glass UI - Apple-Inspired Glass Effects Library |
| [JustAdumbPrsn/Zen-Nebula](https://github.com/JustAdumbPrsn/Zen-Nebula) | 1419 | CSS | GPL-3.0 | 2026-05-25 | A minimalist Glassmorphism based theme to elevate the UI of Zen browser |
| [shuding/liquid-glass](https://github.com/shuding/liquid-glass) | 1196 | JavaScript | MIT | 2026-03-26 | Copy-paste Liquid Glass shader with SVG |
| [wessamlauf/homeassistant-frosted-glass-themes](https://github.com/wessamlauf/homeassistant-frosted-glass-themes) | 1036 | JavaScript | MIT | 2026-10-04 | ✨ Beautiful and modern Theme for Home Assistant  |
| [naughtyduk/liquidGL](https://github.com/naughtyduk/liquidGL) · [demo](https://liquidgl.naughtyduk.com) | 974 | JavaScript | NOASSERTION | 2026-10-01 | liquidGL – Liquid Glass Library - WebGPU/WebGL |
| [deeplethe/solid-glass](https://github.com/deeplethe/solid-glass) · [demo](https://deeplethe.github.io/solid-glass) | 904 | TypeScript | MIT | 2026-10-15 | A design system for AI applications. Material, physical, tactile, technical. |
| [lucasromerodb/liquid-glass-effect-macos](https://github.com/lucasromerodb/liquid-glass-effect-macos) · [demo](https://codesandbox.io/p/sandbox/nn5q2y) | 826 | HTML | NONE | 2025-06-10 | Demo here |
| [archisvaze/liquid-glass](https://github.com/archisvaze/liquid-glass) · [demo](https://liquid-glass-eta.vercel.app) | 799 | HTML | MIT | 2026-10-14 | An interactive demo of an iOS 26 style Liquid Glass effect for the web |
| [iyinchao/liquid-glass-studio](https://github.com/iyinchao/liquid-glass-studio) · [demo](https://liquid-glass-studio.vercel.app/) | 743 | TypeScript | MIT | 2026-09-11 | 🔮 The Ultimate Apple Liquid Glass UI — Recreated for the Web, powered by WebGL2 & WebGPU |
| [LerSent001/orb](https://github.com/LerSent001/orb) · [demo](https://lersent001.github.io/orb/) | 733 | TypeScript | MIT | 2026-09-16 | 实时 WebGPU 液态玻璃球编辑器，支持 Web 与 SwiftUI/Metal 导出，使用 OpenAI Codex 辅助开发与验证 \| Real-time WebGPU liquid-glass orb edit |
| [samasante/liquid-glass](https://github.com/samasante/liquid-glass) | 637 | TypeScript | MIT | 2026-06-23 | Apple-style Liquid Glass for the web — a headless React lens that refracts the live DOM in Safari, Firefox and |
| [ybouane/liquidglass](https://github.com/ybouane/liquidglass) · [demo](https://liquid-glass.ybouane.com/) | 547 | TypeScript | NONE | 2026-09-30 | A liquid glass effect library for the web. Apply realistic glass refraction, blur, chromatic aberration, and l |
| [ryohsuke1231/liquid-glass](https://github.com/ryohsuke1231/liquid-glass) | 458 | TypeScript | MIT | 2026-10-14 | Gnome Shell Extension of Liquid Glass |
| [miketromba/css.glass](https://github.com/miketromba/css.glass) · [demo](https://css.glass) | 453 | Vue | NONE | 2025-09-15 | The Glassmorphism CSS Generator (css.glass) |
| [Glass-HQ/liquid-glass](https://github.com/Glass-HQ/liquid-glass) · [demo](https://liquid-glass.glassapp.dev) | 411 | TypeScript | MIT | 2026-10-10 | Liquid Glass materials for web and Electron, built with vgpu. |
| [themesberg/glass-ui](https://github.com/themesberg/glass-ui) · [demo](https://ui.glass) | 410 | TypeScript | NONE | 2026-02-27 | CSS UI library based on the glassmorphism design specifications |
| [d-dev0101/open-sea-skin](https://github.com/d-dev0101/open-sea-skin) · [demo](https://d-dev0101.github.io/open-sea-skin/) | 393 | JavaScript | MIT | 2026-10-11 | 🌊 DeepSeek Harness 海洋皮肤与动态主题 \| Real-time ocean theme with adjustable waves, sunset & glass opacity. DSH plugi |
| [sanrokamlan-prog/komari-theme-Glassmorphism](https://github.com/sanrokamlan-prog/komari-theme-Glassmorphism) | 384 | TypeScript | MIT | 2026-10-14 | 🌌 Komari Monitor 毛玻璃主题 · 拓扑分析/性价比排行/健康摘要/审计日志/快照导出五大高级工具 · v3 服务层架构与安全加固 |
| [huozhi/vaso](https://github.com/huozhi/vaso) · [demo](https://vasooo.vercel.app) | 373 | TypeScript | NONE | 2026-10-13 | Liquid Glass effect for React |
| [itsEricWu/ericwu.me](https://github.com/itsEricWu/ericwu.me) · [demo](https://ericwu.me) | 372 | TypeScript | MIT | 2026-10-08 | Personal website built with Next.js 16, React 19 and Tailwind CSS v4: a liquid-glass bento grid with hand-made |
| [sbaiahmed1/react-native-blur](https://github.com/sbaiahmed1/react-native-blur) · [demo](https://sbaiahmed1.github.io/react-native-blur/) | 348 | TypeScript | MIT | 2026-09-20 | A modern React Native blur view component that provides native blur effects for both iOS and Android platforms |
| [conorluddy/LiquidGlassReference](https://github.com/conorluddy/LiquidGlassReference) · [demo](https://conor.fyi/writing/liquid-glass-reference) | 342 | — | NONE | 2026-03-08 | iOS 26 Liquid Glass: Ultimate Swift/SwiftUI Reference. This is really just a document I can point Claude at wh |
| [davidmokos/expo-glass-tabs](https://github.com/davidmokos/expo-glass-tabs) | 330 | TypeScript | MIT | 2026-07-22 | Floating liquid-glass tab bar for Expo Router — minimize-on-scroll, sliding highlight, finger scrubbing with h |
| [Appllama/liquid-glass-screens](https://github.com/Appllama/liquid-glass-screens) · [demo](https://appllama.io) | 312 | TypeScript | GPL-3.0 | 2026-09-05 | Explore liquid-glass welcome screens with floating stickers and interactive swipe animations. |
| [CruxGarden/plasma-ui](https://github.com/CruxGarden/plasma-ui) · [demo](https://cruxgarden.github.io/plasma-ui/) | 295 | TypeScript | MIT | 2026-10-08 | Liquid glass components for React |
| [WXperia/liquid-glass-vue](https://github.com/WXperia/liquid-glass-vue) · [demo](https://liquid-glass-vue.netlify.app/) | 290 | TypeScript | NONE | 2025-07-04 | Apple's ios 26 Liquid Glass effect for Vue 3. |
| [deepika-builds/liquid-glass](https://github.com/deepika-builds/liquid-glass) | 270 | JavaScript | MIT | 2026-07-09 | Apple-style liquid glass for the web — real refraction via SVG displacement, one file, zero dependencies |
| [amarnath3003/quickLiquid](https://github.com/amarnath3003/quickLiquid) · [demo](https://quickliquid.vercel.app) | 245 | TypeScript | MIT | 2026-09-13 | Liquid Glass - Heavily Optimised |
| [VII-Cae/hyalite--liquid-glass](https://github.com/VII-Cae/hyalite--liquid-glass) · [demo](https://vii-cae.github.io/hyalite--liquid-glass/demo/index.html) | 234 | JavaScript | MIT | 2026-09-11 | Real refraction liquid glass for the web: SDF lens maps + SVG displacement + backdrop-filter. One file, no Web |
| [Appllama/liquid-glass-chat-ui](https://github.com/Appllama/liquid-glass-chat-ui) · [demo](https://appllama.io) | 216 | TypeScript | MIT | 2026-09-27 | Explore liquid-glass chat UIs with animated portraits, interactive stories, and floating composers. |
| [leefanv/liqui-design](https://github.com/leefanv/liqui-design) · [demo](https://liqui.design) | 167 | TypeScript | MIT | 2026-10-14 | Liquid glass UI components for React, built on Base UI. Distributed as source through the shadcn CLI. |
| [Muggleee/liquid-glass](https://github.com/Muggleee/liquid-glass) · [demo](https://liquid-glass.liziyang.design?utm_source=github&utm_medium=about) | 161 | Vue | NONE | 2025-06-25 | Best liquid-glass project, build with shader/webgl |
| [ektogamat/apple-liquid-glass](https://github.com/ektogamat/apple-liquid-glass) · [demo](https://appleliquidglass.vercel.app) | 160 | JavaScript | NONE | 2025-08-01 |  |
| [einui/einui](https://github.com/einui/einui) · [demo](https://ui.eindev.ir) | 154 | TypeScript | MIT | 2026-10-11 | A collection of beautiful, ready-made Liquid Glass UI components you can preview, copy, and drop into any web  |
| [Oliverrr2424/webgl-apple-liquid-glass](https://github.com/Oliverrr2424/webgl-apple-liquid-glass) | 137 | JavaScript | MIT | 2026-09-29 | WebGL2 replica of Apple's Liquid Glass: squircle SDF thickness field -> Snell refraction with a meniscus rim,  |
| [Jaishree2310/GlassyUI-Components](https://github.com/Jaishree2310/GlassyUI-Components) · [demo](https://glassyui.vercel.app) | 115 | TypeScript | NONE | 2026-06-10 | GlassyUI: Elegant Glassmorphism Components for Modern UIs |
| [nikdelvin/liquid-glass](https://github.com/nikdelvin/liquid-glass) · [demo](https://liquid.by.nikdelv.in) | 111 | Astro | MIT | 2025-12-24 | 🫧 Pixel-perfect recreation of Apple's iOS 26 Liquid Glass effect using only CSS and SVG filters. Includes Liqu |
| [itsjavi/glasscn-ui](https://github.com/itsjavi/glasscn-ui) · [demo](http://itsjavi.com/glasscn-ui/) | 99 | TypeScript | MIT | 2024-11-25 | shadcn/ui component library with glassmorphism variants, and many additional components |
| [crenspire/glass-ui](https://github.com/crenspire/glass-ui) · [demo](https://glass-ui.crenspire.com) | 92 | TypeScript | NONE | 2026-10-14 | Glassmorphic component library inspired by Apple's design, built with Next.js, React, and shadcn-ui registry |
| [JeetSaru/Responsive-HTML-Table-With-Pure-CSS---Web-Design-UI-Design](https://github.com/JeetSaru/Responsive-HTML-Table-With-Pure-CSS---Web-Design-UI-Design) | 87 | HTML | NONE | 2023-12-06 | Without using CSS frameworks we'll build *Responsive HTML Table*. So, with pure CSS I'll show you how to creat |
| [PallavAg/liquid-glass-web-react](https://github.com/PallavAg/liquid-glass-web-react) · [demo](https://agpallav.com/liquid-glass) | 86 | TypeScript | MIT | 2026-06-10 | Apple-style liquid glass for React — cross-browser SVG displacement refraction over live DOM |
| [kostyniuk/glasscn-components](https://github.com/kostyniuk/glasscn-components) · [demo](https://glasscn-components.vercel.app) | 82 | TypeScript | MIT | 2026-09-17 | Apple-inspired glassmorphic UI components built on top of ShadCN and Base UI |
| [omid3098/Unity-URP-ScreenSpaceRefraction](https://github.com/omid3098/Unity-URP-ScreenSpaceRefraction) | 73 | — | MIT | 2025-06-24 | A beautiful advanced refractive shader with distortion for Unity URP. Suitable for complex glass scenarios. |
| [wihan-lab/LumenGlass-Roblox-UI](https://github.com/wihan-lab/LumenGlass-Roblox-UI) | 68 | HTML | NONE | 2026-10-15 | CatherFI UI 2026: Glassmorphism Roblox UI Library for 60fps Interfaces |
| [R3CCA61611/Velvet-Glass-UI](https://github.com/R3CCA61611/Velvet-Glass-UI) | 68 | HTML | NONE | 2026-10-15 | Velvet UI Studio 2026: Premium Glassmorphism Dark Theme for Roblox PC and Mobile |
| [jeantimex/glass-effect-webgpu](https://github.com/jeantimex/glass-effect-webgpu) · [demo](https://jeantimex.github.io/glass-effect-webgpu/) | 65 | TypeScript | NONE | 2026-06-05 | A real-time liquid glass effect renderer built with WebGPU and HTML-in-Canvas. Features realistic refract      |
| [srdavo/liquid-glass](https://github.com/srdavo/liquid-glass) | 52 | JavaScript | NONE | 2025-11-22 | Liquid Glass Web Component |
| [borabiricik/liquid-glass](https://github.com/borabiricik/liquid-glass) · [demo](https://liquid-glass-generator.vercel.app) | 17 | TypeScript | NONE | 2025-06-18 | 带在线液态玻璃生成器 |
| [eirasmx/webglass](https://github.com/eirasmx/webglass) · [demo](https://webglass.vercel.app) | 2 | HTML | MIT | 2026-09-21 | Liquid Glass for the Web. Snell–Descartes refraction, SDF-accurate bezels, specular rim lighting rendered entirely in the browser |
| [nachiket0310/glass-ui](https://github.com/nachiket0310/glass-ui) | 1 | HTML | NONE | 2026-07-08 | Liquid glass on the web with SVG filters — an interactive build log with live demos |
| [vantezzen/cupertinocn](https://github.com/vantezzen/cupertinocn) · [demo](https://vantezzen.github.io/cupertinocn/) | 0 | TypeScript | NONE | 2026-09-18 | Glass-clear components for shadcn；**Chromium 的 backdrop filter 读不到 image map，改用 filter 原语重建透镜**（主报告 §5 第 2 条的出处） |
| [kevinbism/liquid-glass-effect](https://github.com/kevinbism/liquid-glass-effect) | 51 | CSS | MIT | 2025-06-10 | A modern glassmorphism effect implementation using pure CSS, similar to the new Liquid Glass Effect created by |
| [tschoffelen/react-native-glass-effect-view](https://github.com/tschoffelen/react-native-glass-effect-view) | 47 | TypeScript | MIT | 2026-03-15 | A native liquid glass view for iOS, with fallbacks for older versions and Android. |
| [Z1Code/glass-refraction](https://github.com/Z1Code/glass-refraction) | 39 | TypeScript | MIT | 2026-02-10 | Liquid Glass design system — CSS + React components with SVG refraction, specular highlights, and chromatic ed |
| [rxing365/html-liquid-glass-effect-webgl](https://github.com/rxing365/html-liquid-glass-effect-webgl) | 38 | JavaScript | NONE | 2026-09-10 | A demo of Apple liquid glass effect in WebGL shaders |
| [rbayuokt/expo-adaptive-glass](https://github.com/rbayuokt/expo-adaptive-glass) · [demo](https://www.npmjs.com/package/@rbayuokt/expo-adaptive-glass) | 34 | TypeScript | MIT | 2026-09-23 | Adaptive native glass surfaces for Expo and React Native. Scales blur, refraction and highlights to device cap |
| [JKerbin/premium-glassmorphism-react](https://github.com/JKerbin/premium-glassmorphism-react) | 29 | TypeScript | MIT | 2025-07-06 | The most advanced Apple's Liquid Glass effect for React component powered by WebGL |
| [koirodev/liquid-web](https://github.com/koirodev/liquid-web) · [demo](https://liquid.prismify.in) | 28 | JavaScript | MIT | 2025-06-17 | Modern JavaScript library for easy creation of Liquid Glass effect for Vue, React, Vanilla JS |
| [himanshu-lal4/react-native-liquid-glassmorphism](https://github.com/himanshu-lal4/react-native-liquid-glassmorphism) · [demo](https://himanshu-lal4.github.io/react-native-liquid-glassmorphism/) | 28 | TypeScript | MIT | 2026-09-02 | React Native Liquid Glass for Android AND iOS — Apple's UIGlassEffect on iOS 26, real-time AGSL refraction on  |
| [wave2234/liquid-glass-recipes](https://github.com/wave2234/liquid-glass-recipes) | 28 | — | MIT | 2026-08-11 | 三块玻璃的配方：毛玻璃 · 磨砂玻璃 · 液态玻璃 \| Clear, frosted & refractive liquid glassmorphism — pure CSS + one inline SVG |
| [anaseinea/Refractive-Glass-Unity-LWRP](https://github.com/anaseinea/Refractive-Glass-Unity-LWRP) | 24 | — | NONE | 2018-11-22 | These are two refractive materials made with shader graph for LWRP |
| [6xingyv/refract](https://github.com/6xingyv/refract) | 22 | TypeScript | MPL-2.0 | 2026-10-07 | Authors .icon files and renders icons with the Liquid Glass effect, on all platforms you love. |
| [lucaperullo/simple-liquid-glass](https://github.com/lucaperullo/simple-liquid-glass) · [demo](https://glass.lucaperullo.it) | 22 | TypeScript | MIT | 2026-10-10 | The only zero-dependency liquid glass component with real refraction on iPhone & Safari — not a blur fallback. |
| [rizzytoday/liquid-glass](https://github.com/rizzytoday/liquid-glass) · [demo](https://rizzy.today/liquid-glass/) | 21 | TypeScript | MIT | 2026-09-04 | Real optical refraction for the web. SVG displacement + chromatic aberration. Zero dependencies. Copy one file |
| [stas4000/liquid-glass-paralax](https://github.com/stas4000/liquid-glass-paralax) · [demo](https://www.bles-software.com/) | 17 | HTML | MIT | 2026-08-30 | Apple-style liquid glass refraction in Three.js — single file, zero dependencies, no build step. Built by Bles |
| [creativoma/liquid-glass](https://github.com/creativoma/liquid-glass) · [demo](https://liquid-glass-tan.vercel.app) | 16 | TypeScript | MIT | 2026-08-27 | A modern React component with liquid frosted glass effect using TailwindCSS. Perfect for creating elegant inte |
| [seunghan91/ios27-design-system](https://github.com/seunghan91/ios27-design-system) | 16 | HTML | MIT | 2026-07-31 | iOS 27 / iPadOS 27 design system as copy-paste code for React, Svelte, Rails, and Flutter — Liquid Glass retun |
| [Zqysl/liquid-glass-webgl](https://github.com/Zqysl/liquid-glass-webgl) | 14 | TypeScript | MIT | 2025-12-21 | A high-performance, iOS 26-inspired liquid glass effect demo, powered by WebGL. |
| [i4w7w4a/Liquid_Prnc_Glass](https://github.com/i4w7w4a/Liquid_Prnc_Glass) · [demo](http://liquid-prince.online/) | 13 | TypeScript | MIT | 2026-07-20 | Standalone WebGL/GLSL optics lab for reusable liquid-glass edge refraction on video and image sources. |
| [remiangelo/reactGlass](https://github.com/remiangelo/reactGlass) | 12 | TypeScript | MIT | 2025-07-31 | Actual Liquid Glass in React |
| [hi-slava/liquid-glass](https://github.com/hi-slava/liquid-glass) · [demo](https://hi-slava.github.io/liquid-glass/) | 10 | HTML | MIT | 2025-06-10 | Demo of the new Apple Liquid Glass effect using WebGL |
| [Simonstorms/lore-glass](https://github.com/Simonstorms/lore-glass) · [demo](https://loreglasses.com/) | 10 | TypeScript | MIT | 2026-06-29 | lore-glass: liquid-glass lens for React as a shadcn registry, SVG feDisplacementMap refraction with edge fallo |
| [JuanCaCode/liquid-glass-effect](https://github.com/JuanCaCode/liquid-glass-effect) | 9 | CSS | NONE | 2025-06-21 | ✨ A lightweight React library for applying a dynamic liquid glass visual effect to any HTML element via a simp |
| [aqualyteam/liquid-glass-react-native](https://github.com/aqualyteam/liquid-glass-react-native) | 8 | TypeScript | MIT | 2025-06-29 | A React Native library that provides cross-platform glass effect components. |
| [LeonardSEO/liquid-glass-react](https://github.com/LeonardSEO/liquid-glass-react) | 8 | TypeScript | MIT | 2026-10-12 | Real Apple-style "Liquid Glass" edge refraction for React/Next.js using a single SVG feDisplacementMap filter  |
| [Tsdsj/liquid-glass-react](https://github.com/Tsdsj/liquid-glass-react) · [demo](https://tsdsj.github.io/liquid-glass-react/) | 8 | TypeScript | MIT | 2026-09-22 | 复刻 Apple Liquid Glass 质感的 React 组件库：真实边缘折射、动态高光与优雅毛玻璃降级。｜React component library recreating Apple Liquid Glass |
| [Lyvarien/CSS-Liquid-Glass](https://github.com/Lyvarien/CSS-Liquid-Glass) | 7 | — | NONE | 2026-06-13 | A purely vanilla, physics-based liquid glass effect featuring real time optical refraction, multi pass blurrin |
| [Tontoon7/liquidglass-tailwind](https://github.com/Tontoon7/liquidglass-tailwind) | 7 | TypeScript | NONE | 2026-10-01 | Apple Liquid Glass design system for Tailwind CSS — glass surfaces, refraction, specular highlights, and acces |
| [cocolayuan/liquid-glass](https://github.com/cocolayuan/liquid-glass) | 7 | TypeScript | NONE | 2026-06-25 | Apple-style liquid glass for the web — cross-browser edge refraction (Chrome/Safari/Firefox) that adapts to an |
| [jvreeken/glass-lens-react](https://github.com/jvreeken/glass-lens-react) · [demo](https://glass-lens-react.vercel.app) | 7 | TypeScript | MIT | 2026-06-08 | Liquid-glass UI for React — a refracting glass surface for any control, with automatic per-platform render pat |
| [DevSam7t3/liquid-glass](https://github.com/DevSam7t3/liquid-glass) · [demo](https://docs.avenra.online/docs/liquid-glass/getting-started) | 6 | TypeScript | MIT | 2026-08-11 | Physics-based liquid glass UI effect — Snell's law SVG displacement maps, spring animations, zero runtime depe |
| [Saqoosha/Spectral-Glass](https://github.com/Saqoosha/Spectral-Glass) | 6 | TypeScript | NOASSERTION | 2026-04-25 | Realtime WebGPU demo of physically accurate spectral dispersion through glass pills, prisms, and rotating cube |
| [qinyuanmao/vscode-liquid-glass](https://github.com/qinyuanmao/vscode-liquid-glass) | 5 | TypeScript | MIT | 2025-11-26 | Beautiful liquid glass effect for VSCode with customizable wallpaper |
| [TahmineRH/Liquid-Glass](https://github.com/TahmineRH/Liquid-Glass) | 5 | TypeScript | NONE | 2025-07-22 | A sleek React UI container with a customizable liquid glass effect. Perfect for modern, frosted-glass interfac |

### E.2 npm 包（包名或描述含 glass，按周下载量降序，共 288 条）

> 说明：「周下载」列只对主报告 §4.2 中的人工精选子集做了实抓回填，**其余显示「未核实」表示本次未逐个抓取**（不是零下载）。所有包名与仓库链接均来自 npm registry 实抓结果，可直接访问核对。

| 包 | 版本 | 发布日 | 周下载 | 说明 | 仓库/主页 |
| --- | --- | --- | ---: | --- | --- |
| `liquid-glass-react` | 1.1.1 | 2025-06-11 | 32552 | Apple's Liquid Glass effect for React | — |
| `liquid-glass-web-react` | 0.1.1 | 2026-06-10 | 3910 | Apple-style liquid glass refraction for React. Cross-browser (Chrome, Safari, Firefox) — r | git+https://github.com/PallavAg/liquid-glass-web-react.git |
| `@ybouane/liquidglass` | 1.0.3 | 2026-04-10 | 3093 | A liquid glass effect library for the web — apply realistic glass refraction, blur, and li | — |
| `@glass-sdk/liquid-glass` | 0.0.2 | 2026-10-10 | 2161 | Liquid Glass materials and accessible React components for the web and Electron, built wit | git+https://github.com/Glass-HQ/liquid-glass.git |
| `@liquid-dom/core` | 0.1.1 | 2026-05-29 | 1810 | `@liquid-dom/core` provides the core DOM-backed liquid-glass renderer. It includes an impe | — |
| `@liquid-dom/react` | 0.1.1 | 2026-05-29 | 1623 | `@liquid-dom/react` provides React 19 bindings for the liquid-glass layout API. It lets Re | — |
| `@liquidglass/react` | 0.1.3 | 2025-06-18 | 1494 | React component for liquid glass effect | git+https://github.com/borabiricik/liquid-glass.git |
| `tailwind-glassmorphism` | 1.0.6 | 2020-12-31 | 935 | Glassmorphism utilities for TailwindCSS. | git+https://github.com/lrgfilipe/tailwind-glassmorphism.git |
| `vitrium` | 0.8.1 | 2026-10-14 | 888 | A JS/CSS re-implementation of a Liquid Glass-inspired design system for the web. | git+https://github.com/SummaCristian/Vitrium.git |
| `vaso` | 1.0.2 | 2026-10-12 | 744 | Glass effect for React | git+https://github.com/huozhi/vaso.git |
| `@vitreajs/vitrea` | 0.28.1 | 2026-10-07 | 415 | Framework-agnostic Liquid Glass material runtime: scene model, capability resolution, mate | git+https://github.com/SSFSKIM/designer.git |
| `liquidglass-tailwind` | 0.1.0 | 2026-02-10 | 277 | Apple Liquid Glass design system for Tailwind CSS — glass surfaces, refraction, specular h | — |
| `@sohumsuthar/liquid-glass` | 3.1.0 | 2026-08-28 | 259 | Physically accurate Liquid Glass design system - ray-traced SVG refraction, Fresnel specul | git+https://github.com/sohumsuthar/liquid-glass.git |
| `@aqualens/react` | 3.0.1 | 2026-05-01 | 235 | React bindings for @aqualens/core – A liquid glass effect components and hooks | git+https://github.com/famence/aqualens.git |
| `@liquidlens/core` | 2.0.0 | 2026-10-08 | 228 | Cross-browser liquid glass refraction for the web, built on SVG displacement maps | git+https://github.com/Incognitol07/liquidlens.git |
| `liquid-glass-js` | 0.1.0 | 2026-06-10 | 196 | Cross-browser liquid-glass refraction (Chrome / Safari / Firefox). Real optical displaceme | git+https://github.com/eamonliu/liquid-glass-js.git |
| `aura-glass` | 5.0.2 | 2026-10-13 | 136 | AuraGlass 5.0 — the liquid-glass design system for React 19. | git+https://github.com/auraoneai/auraglass.git |
| `@dpawlikowski/liquid-glass` | 0.3.0 | 2026-07-02 | 130 | Pure CSS and SVG liquid glass refraction effect inspired by iOS and visionOS. | git+https://github.com/dpawlikowski/liquid-glass.git |
| `tw-glass` | 0.0.5 | 2026-04-24 | 105 | Tailwind CSS v4 plugin for glass refraction effects via SVG displacement maps | git+https://github.com/assistant-ui/assistant-ui.git |
| `@liquefy-ui/react` | 1.2.0 | 2026-10-14 | 92 | Accessible React components with transparent Liquid Glass optics and tactile WebGL motion. | git+https://github.com/liquefy-ui/liquefy-ui.git |
| `webgl-liquid-glass` | 0.2.0 | 2026-03-29 | 67 | Apple Liquid Glass navbar effect for the web using WebGL | git+https://github.com/clayharmon/webgl-liquid-glass.git |
| `react-liquid-glass-card` | 1.2.0 | 2026-02-16 | 56 | a tiny react component, giving you a liquid glass card (CSS only!) to use in your projects | — |
| `glassmorphism` | 0.0.1 | 2020-12-23 | 53 |  | git+https://github.com/glassmorphic/css.git |
| `@real-human/liquid-glass` | 1.2.0 | 2025-11-28 | 51 | A lightweight, vanilla JavaScript Web Component for liquid glass distortion effects. | — |
| `glass-studio-ui-pro` | 1.1.15 | 2026-04-13 | 27 | Premium Liquid Glass UI Library for Vue 3 | — |
| `@mizuui/liquid-glass-core` | 0.1.4 | 2026-09-30 | 26 | Framework-agnostic liquid glass (real backdrop refraction, not frosted blur). | — |
| `@zakisheriff/liquid-glass` | 0.1.3 | 2026-06-03 | 26 | Liquid glass UI components for React — bringing iOS 26's native glass aesthetic to the web | git+https://github.com/zakisheriff/Liquid-Glass.git |
| `liquid-glass-component` | 1.1.4 | 2026-05-21 | 25 | Real liquid glass for React. SVG feDisplacementMap refraction — not a blurred rectangle. | git+https://github.com/exist08/liquid-glass-component.git |
| `liquid-glass-svelte` | 1.2.0 | 2025-06-12 | 19 | A Svelte component for creating a liquid glass element. | git+https://github.com/tozaburo/liquid-glass-svelte.git |
| `liquid-glass` | 1.0.0 | 2025-06-09 | 15 |  | — |
| `@liquidglassjs/element` | 0.6.1 | 2026-10-14 | 13 | The <liquid-glass> custom element: drop-in liquid glass for Vue, Svelte, Angular, plain HT | git+https://github.com/Amir-Abushanab/liquid-glass-js.git |
| `@specy/liquid-glass` | 1.12.1 | 2025-06-20 | 12 | A Three.js powered library to make apple's liquid with glass effect | git+https://github.com/Specy/liquid-glass.git |
| `lumea-liquid-glass` | 1.1.0 | 2026-09-11 | 7 | Sculpted liquid glass for the web. One drop-in React button that works at any size and any | — |
| `liquid-glass-canvas` | 0.1.0 | 2026-06-29 | 6 | High-performance WebGL-native liquid glass refraction effects for HTML5 Canvas and WebGL s | git+https://github.com/Whynotmetoo/liquid-glass-canvas.git |
| `@taehalim/liquid-glass` | 0.1.5 | 2026-05-19 | 4 | Liquid Glass effect using SVG displacement filters and backdrop-filter. | git+https://github.com/not-agent/liquid-glass.git |
| `liquidglass.css` | 0.0.24 | 2026-04-20 | 2 | Physics-based liquid glass refraction effect using CSS and SVG filters | — |
| `liquid-glass-container` | 1.1.0 | 2025-06-16 | 1 | Liquid glass container component for Vue | git+https://github.com/danchristofi/liquid-glass-container.git |
| `@callstack/liquid-glass` | 0.8.2 | 2026-09-15 | 未核实 | Liquid Glass in React Native | git+https://github.com/callstack/liquid-glass.git |
| `@samasante/liquid-glass` | 0.1.1 | 2026-06-23 | 未核实 | A headless React liquid-glass lens that refracts the live DOM. Apple-style Liquid Glass th | git+https://github.com/samasante/liquid-glass.git |
| `tauri-plugin-liquid-glass-api` | 0.1.6 | 2025-12-18 | 未核实 | macOS 26+ Liquid Glass effect support for Tauri | git+https://github.com/hkandala/tauri-plugin-liquid-glass.git |
| `@nkzw/liquid-glass` | 1.3.0 | 2025-06-25 | 未核实 | Apple's Liquid Glass effect for React | git+https://github.com/nkzw-tech/liquid-glass.git |
| `@avenra/liquid-glass` | 1.2.0 | 2026-06-14 | 未核实 | Physics-based liquid glass UI effect — Snell's law SVG displacement maps, spring animation | git+https://github.com/DevSam7t3/liquid-glass.git |
| `liquid-gl` | 3.0.0 | 2026-09-27 | 未核实 | Liquid Glass - Powered by WebGPU/WebGL. | https://liquidgl.naughtyduk.com |
| `@specy/liquid-glass-react` | 1.0.2 | 2025-06-20 | 未核实 | React component for @specy/liquid-glass - A Three.js powered library to make apple's liqui | git+https://github.com/Specy/liquid-glass.git |
| `@wxperia/liquid-glass-vue` | 1.0.9 | 2025-06-18 | 未核实 | Apple's Liquid Glass effect for Vue 3. Based on the original liquid-glass-react library. | git+https://github.com/wxperia/liquid-glass-vue.git |
| `expo-liquid-glass-view` | 0.1.11 | 2026-07-31 | 未核实 |  🚀 Native liquid glass 🧊 views for Expo. Powered by SwiftUI + expo-modules-core  | git+https://github.com/rit3zh/expo-liquid-glass-view.git |
| `quick-liquid` | 0.1.2 | 2026-09-13 | **894** | Ultra-optimized Liquid Glass UI framework - Apple's liquid glass effect with minimal compu | git+https://github.com/amarnath3003/quickLiquid.git |
| `simple-liquid-glass` | 5.4.0 | 2026-10-10 | **2,132** | Liquid glass for React 16.8–19 and web components, with automatic iOS WebGL refraction, op | git+https://github.com/lucaperullo/simple-liquid-glass.git |
| `react-liquid-glass-svg` | 1.0.5 | 2026-06-19 | 未核实 | Apple liquid glass for React — pure SVG filters and backdrop-blur. No WebGL, no canvas, no | git+https://github.com/yurkagon/react-liquid-glass-svg.git |
| `@ogtirth/liquid-glass-oss` | 0.1.0 | 2026-06-25 | 未核实 | Physically rendered liquid glass React components powered by WebGL. | git+https://github.com/ogtirth/LiquidGlass-OSS.git |
| `@tinymomentum/liquid-glass-react` | 1.0.6 | 2025-06-18 | 未核实 | React components with liquid glass (glassmorphism) effects | — |
| `@hicccc77/electron-liquid-glass` | 0.4.0 | 2026-07-10 | 未核实 | Low-latency native liquid glass backdrop panels for Electron apps (Windows: DXGI Desktop D | git+https://github.com/hicccc77/electron-liquid-glass.git |
| `@likith99/react-native-adaptive-liquid-glass` | 0.1.7 | 2026-10-04 | 未核实 | Native iOS Liquid Glass surfaces and controls with standard Android counterparts. | git+https://github.com/likith099/liquedGlassRecreate.git |
| `@react-cupertino-ui/tooltip` | 2.0.5 | 2026-01-22 | 未核实 | Liquid Glass tooltip component | — |
| `@react-cupertino-ui/accordion` | 2.0.5 | 2026-01-22 | 未核实 | Liquid Glass accordion component | — |
| `@xenolithengine/graph-theme-liquid-glass` | 0.7.0-beta.8 | 2026-09-29 | 未核实 | Liquid Glass theme for XenolithGraph — Apple WWDC25-inspired translucent material. | git+https://github.com/XenolithEngine/xenolith-graph.git |
| `open-glass-ui` | 0.4.0 | 2026-09-29 | 未核实 | Accessible Liquid Glass components, React primitives, and optical rendering utilities for  | git+https://github.com/moekoelueker/open-glass-ui.git |
| `expo-glass-tabs` | 0.1.1 | 2026-07-22 | 未核实 | Floating liquid-glass tab bar for Expo Router — minimize-on-scroll, sliding highlight, fin | git+https://github.com/davidmokos/expo-glass-tabs.git |
| `@ajuarezso/capacitor-liquid-glass` | 0.8.0 | 2026-09-18 | 未核实 | iOS 26 Liquid Glass native chrome (TabBar, NavigationBar, Alerts, Sheets) for Capacitor ap | git+https://github.com/anthonyjuarezsolis/capacitor-liquid-glass.git |
| `liquid-glass-cli` | 1.4.0 | 2026-09-22 | 未核实 | A React implementation of Apple's iOS 26 Liquid Glass material — added to your project sha | git+https://github.com/aryankholqi/liquid-glass-cli.git |
| `react-native-glass-effect-view` | 1.0.0 | 2025-10-05 | 未核实 | A native liquid glass view for iOS, with fallbacks for older versions and Android. | git+https://github.com/tschoffelen/react-native-glass-effect-view.git |
| `@molecule/app-theme-css-variables-liquid-glass` | 1.0.2 | 2026-09-20 | 未核实 | Liquid glass theme preset with translucent surfaces for molecule.dev | git+https://github.com/molecule-dev/molecule.git |
| `@daniluk/liquid-glass-react` | 0.0.1 | 2026-10-05 | 未核实 | React components and hooks for @daniluk/liquid-glass — Apple-style liquid glass rendered w | — |
| `@liquid-dom/r3f` | 0.1.1 | 2026-05-29 | 未核实 | `@liquid-dom/r3f` bridges React Three Fiber, Three's WebGPU renderer, and the React liquid | — |
| `@sakaniui/react` | 0.8.4 | 2026-10-13 | 未核实 | SakaniUI — token-driven React components and blocks with light & dark modes, plus built-in | git+https://github.com/samzydd/Sakaniui.git |
| `expo-liquid-glass-tabs-android` | 0.1.3 | 2026-10-13 | 未核实 | Native Liquid Glass tab bar for Expo Router on Android | git+https://github.com/AboodyAlaze/expo-liquid-glass-tabs-android.git |
| `apple-liquid-glass-webgl` | 2.6.0 | 2026-10-05 | 未核实 | Apple-style liquid glass in one line. Real WebGL2 refraction of the page behind any HTML e | git+https://github.com/Oliverrr2424/webgl-apple-liquid-glass.git |
| `liquid-glass-components` | 1.0.1 | 2026-10-01 | 未核实 | Liquid glass UI components for React: edge refraction, dynamic specular light, spring phys | git+https://github.com/alimohammad0816/liquid-glass-components.git |
| `dsh-theme-liquid-glass` | 0.4.2 | 2026-09-05 | 未核实 | Genuine Liquid Glass theme for DSH Web UI: SVG feDisplacementMap edge refraction on input  | git+https://github.com/FAVKTOXIC/dsh-theme-liquid-glass.git |
| `@goran.alkovic/liquid-glass` | 1.2.0 | 2026-09-17 | 未核实 | "Liquid Glass"-like refraction for any DOM element using a SVG displacement map-based back | git+https://github.com/goranalkovic/liquid-glass.git |
| `@cleartrip/ct-design-glass-container` | 5.21.0 | 2026-09-30 | 未核实 | iOS Liquid Glass container. Renders the design-system Container on a Liquid Glass surface, | — |
| `@liquid-dom/three` | 0.1.1 | 2026-05-29 | 未核实 | `@liquid-dom/three` hosts the reusable liquid-glass WebGPU core inside Three's WebGPU rend | — |
| `apple-liquid-tabbar` | 0.2.2 | 2026-09-28 | 未核实 | Skyline liquid glass tabbar for uni-app Vue3 (WeChat mini program) | git+https://github.com/EricTanX/apple-liquid-tabbar.git |
| `dsh-liquid-glass-input` | 1.32.9 | 2026-08-28 | 未核实 | Liquid Glass input card for the dsh web GUI - kube.io Magnifying Glass SVG refraction with | git+https://github.com/jkamkk/dsh-liquid-glass-input.git |
| `@aqualens/core` | 3.0.1 | 2026-05-01 | 未核实 | Framework-agnostic Liquid Glass engine powered by WebGL2 | git+https://github.com/famence/aqualens.git |
| `@aslanonur/liquid-glass-vue` | 1.1.3 | 2025-06-11 | 未核实 | Apple's Liquid Glass effect implementation for Vue 3 + Nuxt 3. A liquid glass component wi | git+https://github.com/aslanon/liquid-glass-vue.git |
| `@aberhamm/liquid-glass-react` | 0.2.1 | 2026-07-11 | 未核实 | An independent React reimplementation of a liquid-glass UI component library. | git+https://github.com/aberhamm/liquid-glass-react.git |
| `mri-fivem-liquid-glass` | 1.4.0 | 2026-10-05 | 未核实 | Real liquid glass and game blur for FiveM NUI: blurs and refracts the live GTA V frame beh | git+https://github.com/mur4i/mri-fivem-liquid-glass.git |
| `dsh-liquid-glass-balance-card` | 0.1.1 | 2026-08-18 | 未核实 | DeepSeek Harness (DSH) web GUI plugin: a draggable liquid-glass floating card showing Deep | git+https://github.com/SoDaZilla-zzz/dsh-liquid-glass-balance-card.git |
| `liquid-glass-tailwind-react` | 1.0.56 | 2025-10-30 | 未核实 | liquid glass ui components, demonstrating a liquid glass effect using Tailwind CSS and Rea | — |
| `@hxtc/hexui` | 0.5.0 | 2026-10-10 | 未核实 | Hex-Tech React component library — Base UI + Tailwind CSS, professional liquid glass. | git+https://github.com/noah-bar/HexUI.git |
| `@mp-consulting/homebridge-config-glass-ui` | 1.0.0 | 2026-09-30 | 未核实 | A web based management, configuration and control platform for Homebridge, with a liquid g | git+https://github.com/mp-consulting/homebridge-config-glass-ui.git |
| `dsh-liquid-glass-ui` | 0.2.1 | 2026-08-19 | 未核实 | Custom backgrounds and iOS-inspired liquid glass transparency for the DeepSeek Harness Web | git+https://github.com/xiaoxianasd/dsh-liquid-glass-ui.git |
| `@uginy/react-native-liquid-glass` | 1.2.6 | 2026-02-18 | 未核实 | High-performance liquid glass effect for React Native — AGSL GPU shaders on Android, nativ | git+https://github.com/uginy/react-native-liquid-glass.git |
| `expo-android-glass-view` | 1.0.0 | 2026-09-21 | 未核实 | Liquid Glass views, buttons, sliders and toggles for React Native on Android (Jetpack Comp | git+https://github.com/kagantemizkan/expo-android-glass-view.git |
| `simple-liquid-text` | 0.4.0 | 2026-10-10 | 未核实 | Selectable liquid-glass text with glyph-shaped refraction over live content for React. | git+https://github.com/lucaperullo/simple-liquid-glass.git |
| `@zaosoula/liquid-glass-vue` | 1.1.2 | 2025-06-12 | 未核实 | Apple's Liquid Glass effect for Vue. Based on liquid-glass-react by @rdev | git+https://github.com/zaosoula/liquid-glass-vue.git |
| `@taha_kadhim/liquid-glass` | 0.5.0 | 2026-09-13 | 未核实 | Apple-style Liquid Glass for the web: real optical refraction via WebGL2, with SVG-displac | git+https://github.com/tahakadhim00-afk/Liquid-Glass.git |
| `@_jinu/liquid-glass-ui` | 0.5.6 | 2026-03-16 | 未核实 | Apple Liquid Glass inspired React UI components with glassmorphism effects | git+https://github.com/sogom/liquid-glass-ui.git |
| `@tinymomentum/liquid-glass-vue` | 1.0.9 | 2025-06-17 | 未核实 | A Vue.js component library with liquid glass effect | git+https://github.com/tinymomentum/liquid-glass-vue.git |
| `glasskit-js` | 1.3.0 | 2026-07-02 | 未核实 | Drop-in Apple/Figma 'Liquid Glass' for any element — switch between pure CSS, SVG displace | git+https://github.com/amanblog/glasskit.git |
| `@mael-667/liquid-glass-react` | 1.1.0 | 2026-08-30 | 未核实 | React components for creating glassy effects with dynamic color tinting inspired by Apple' | git+https://github.com/Mael-667/Liquid-Glass-CSS.git |
| `@molecule/app-ui-tailwind-glass` | 1.0.2 | 2026-09-20 | 未核实 | Liquid glass ClassMap extension with backdrop-filter effects for molecule.dev | git+https://github.com/molecule-dev/molecule.git |
| `@ozcanyldzhn/liquid-glass-js` | 1.0.2 | 2026-08-31 | 未核实 | Framework-agnostic iOS 26 Liquid Glass effect Web Components for Vue, Nuxt, React, Angular | git+https://github.com/ozcanyldzhn/liquid-glass.js.git |
| `electron-liquid-glass` | 1.1.1 | 2025-09-17 | 未核实 | macOS glass / vibrancy wrapper for Electron BrowserWindow | git+https://github.com/Meridius-Labs/electron-liquid-glass.git |
| `react-glass-ui` | 1.2.2 | 2025-11-16 | 未核实 | A customizable React component library for building liquid-glass interfaces with dynamic,  | git+https://github.com/YashNK/react-glass-ui.git |
| `dsh-liquid-glass` | 0.1.0 | 2026-08-16 | 未核实 | DeepSeek Harness 液态玻璃：点一下，整个界面通透起来。透明度随心调，背景图自由换——让你的 Agent 住进风景里。Liquid glass for DeepSee | git+https://github.com/Ultronen/dsh-liquid-glass.git |
| `icon-composer-mcp` | 1.1.1 | 2026-10-03 | 未核实 | CLI and MCP server for creating Apple .icon bundles with Liquid Glass effects (iOS 26+) | git+https://github.com/ethbak/icon-composer-mcp.git |
| `@ttqtt/liquid-glass-react` | 0.0.2 | 2026-09-22 | 未核实 | 遵循 Apple 设计语言的 React 组件库：Liquid Glass 材质、语义色与文本样式、可拖动的原生控件。 | git+https://github.com/Tsdsj/liquid-glass-react.git |
| `react-native-blur-vibe` | 0.2.3 | 2026-09-20 | 未核实 | React Native package implementing Blur View and Liquid Glass Vibe in iOS and Android | git+https://github.com/I-am-Pritam-20/react-native-blur-vibe.git |
| `dsh-plugin-liquid-glass` | 0.1.62 | 2026-10-05 | 未核实 | Liquid-glass beautification for DSH desktop: the composer, message bubbles, sidebar, top b | git+https://github.com/smj-1680/dsh-plugin-liquid-glass.git |
| `rn-liquid-glass-view` | 1.0.10 | 2025-06-28 | 未核实 | iOS-only React Native liquid glass effect | git+https://github.com/ahmedawaad1804/rn-liquid-glass-view.git |
| `@sellinedev/liquid-glass-react` | 1.2.0 | 2026-03-12 | 未核实 | Apple's Liquid Glass effect for React | — |
| `@liquidglassjs/qr` | 0.6.1 | 2026-10-14 | 未核实 | Procedural liquid-glass QR code: a WebGL escape hatch built on @liquidglassjs/core. | git+https://github.com/Amir-Abushanab/liquid-glass-js.git |
| `electron-window-glass` | 1.0.0 | 2026-08-21 | 未核实 | Public macOS Liquid Glass and private backdrop for Electron BrowserWindows | git+https://github.com/biw/electron-window-glass.git |
| `rglass` | 0.3.0 | 2026-10-11 | 未核实 | Liquid glass for React: WebGPU refraction with a WebGL2 fallback, fusing shapes and spring | git+https://github.com/benis-me/react-liquid-glass.git |
| `react-native-liquid-glassmorphism` | 1.2.1 | 2026-08-20 | 未核实 | Liquid Glass for React Native on Android AND iOS — not an iOS-only wrapper. Apple's native | git+https://github.com/himanshu-lal4/react-native-liquid-glassmorphism.git |
| `react-native-liquid-glass-native` | 0.1.0 | 2026-10-05 | 未核实 | Liquid Glass surfaces for React Native: real background blur, refraction and lighting on A | git+https://github.com/SachinMeenaSipl/react-native-glass-effect.git |
| `swiftpieces` | 0.3.4 | 2026-10-12 | 未核实 | Add SwiftPieces (SwiftUI components, Liquid Glass effects, Metal shaders) to your Xcode pr | git+https://github.com/saivion/swiftpieces.git |
| `liquid-glass-component-kit` | 1.0.3 | 2025-08-23 | 未核实 | Apple-inspired liquid glass morphism toolkit - Create stunning glassmorphism UI components | git+https://github.com/h0rhay/liquid-glass-component-kit.git |
| `@vepando/liquid-glass-react` | 1.0.1 | 2026-10-12 | 未核实 | Apple-style Liquid Glass for React: physically-based refraction (Snell's law), specular ri | git+https://github.com/LeonardSEO/liquid-glass-react.git |
| `@gracefullight/liquid-glass` | 0.1.0 | 2025-06-14 | 未核实 | Liquid glass UI components for React | git+https://github.com/gracefullight/liquid-glass.git |
| `expo-glass-effect` | 57.0.4 | 2026-09-24 | 未核实 | A component that renders a native glass effect view on iOS. | git+https://github.com/expo/expo.git |
| `@creativoma/liquid-glass` | 1.5.0 | 2026-08-27 | 未核实 | A React wrapper component with liquid frosted glass effect using TailwindCSS | git+https://github.com/creativoma/liquid-glass.git |
| `@symbiote-native/glass-effect` | 0.1.0 | 2026-10-07 | 未核实 | expo-glass-effect wrapped for SymbioteNative — one framework-agnostic core, built once and | git+https://github.com/OneEyed1366/symbiote-native.git |
| `solid-glass` | 0.0.3 | 2026-03-13 | 未核实 | A comprehensive glass effect toolkit — frosted, crystal, aurora, smoke, prism, and more. W | git+https://github.com/iplanwebsites/solid-glass.git |
| `react-magic-ui` | 1.0.9 | 2026-01-30 | 未核实 | A React component library for building magical user interfaces with liquid glass effect | git+https://github.com/tweeedlex/react-magic-ui.git |
| `liquid-web` | 1.1.1 | 2025-06-14 | 未核实 | Modern JavaScript library for easy creation of liquid glass effect for Vue, React, Vanilla | git+https://github.com/koirodev/liquid-web.git |
| `glassify` | 1.0.3 | 2021-05-08 | 未核实 | glass effect | git+https://github.com/sakshikapoor/glassify.git |
| `react-native-glass-tabs` | 1.0.1 | 2026-09-14 | 未核实 | React Native bottom tab navigator with liquid glass effect (iOS 26+), GPU-blurred frosted  | git+https://github.com/louaySleman/react-native-glass-tabs.git |
| `liquid-glass-react-positioning` | 1.1.1 | 2025-10-30 | 未核实 | Apple's Liquid Glass effect for React with positioning support | git+https://github.com/cirisus/liquid-glass-react-atlos.git |
| `react-native-lg` | 1.0.5 | 2025-10-14 | 未核实 | A customizable Liquid Glass effect library for React Native (Android & iOS) | git+https://github.com/yourusername/react-native-lg.git |
| `@scriptedpixels/liquid-glass-vue` | 0.0.10 | 2025-06-12 | 未核实 | Apple's Liquid Glass effect for Vue | git+https://github.com/kambanwait/liquid-glass-vue.git |
| `@alterem/liquid-glass-vue` | 0.0.2 | 2025-06-14 | 未核实 | A Vue 3 liquid glass effect component library | git+https://github.com/alterem/liquid-glass-vue.git |
| `js-img-magnify` | 0.0.8 | 2023-10-16 | 未核实 | Pure JavaScript utility enabling magnifying glass effect on an images | https://github.com/s749312025/js-img-magnify |
| `hyper-liquid-glass` | 1.0.6 | 2026-07-16 | 未核实 | Customizable Liquid Glass effect for hyper (Only for MacOS) | git+https://github.com/danivalls/hyper-liquid-glass.git |
| `@raandino/atelier-react` | 0.2.0 | 2026-06-11 | 未核实 | Truora design system — React components (Host Grotesk, Glass Effect, 40/30/15/10/5). Inlin | git+https://github.com/Truora-Agentic/atelier.git |
| `expo-rn-liquid-glass-view` | 0.1.0 | 2026-03-15 | 未核实 | Cross-platform liquid glass effect for React Native (iOS & Android) using WebView-based SV | git+https://github.com/arfuhad/expo-rn-liquid-glass-view.git |
| `cracked-glass` | 0.4.0 | 2026-06-12 | 未核实 | Deterministic cracked/shattered glass effect for the web. Pure function of time: (t, seed, | git+https://github.com/kossik/cracked-glass.git |
| `@chencu/liquid-glass-vue` | 1.0.1 | 2025-08-12 | 未核实 | Performance-optimized Apple's Liquid Glass effect for Vue 3. Fork with 70% better performa | git+https://github.com/chencu5958/liquid-glass-vue.git |
| `frostpane` | 1.2.0 | 2025-11-13 | 未核实 | A customizable frosted glass effect CSS library with backdrop blur and modern aesthetics | git+https://github.com/cameronrye/frostpane.git |
| `@aporialab/overdraw-audit` | 2.0.2 | 2026-02-23 | 未核实 | CSS glass-effect overdraw auditor — real browser analysis, heatmap, Vite/Webpack plugin, s | git+https://github.com/aporia-labs/overdraw-audit.git |
| `react-leaflet-magnifying-glass` | 2.0.0 | 2019-02-05 | 未核实 | React wrapper of Leaflet.MagnifyingGlass. Add a 'magnifying glass' effect to a Leaflet map | git+https://github.com/mhasbie/react-leaflet-magnifying-glass.git |
| `@ephasme/glassy` | 1.0.0 | 2025-09-26 | 未核实 | A React component for creating a liquid glass effect. | git+https://github.com/ephasme/glassy.git |
| `react-looking-glass` | 1.2.1 | 2018-12-29 | 未核实 | A react component for magnifying images with a magnifying/looking glass effect | git+https://github.com/Josh-McFarlin/react-looking-glass.git |
| `@m0x3mkx/liquid-glass-react` | 1.1.4 | 2025-09-20 | 未核实 | Apple's Liquid Glass effect for React | — |
| `@chronoslu/advanced-liquid-glass` | 1.0.6 | 2025-10-19 | 未核实 | A highly customizable liquid glass effect component for React, supporting multiple presets | — |
| `sparkling-glass-effect` | 0.0.1 | 2026-05-31 | 未核实 | Sparkling port of expo-glass-effect (scaffold — name reserved for future implementation) | — |
| `@persian-caesar/liquid-glass` | 1.0.2 | 2026-06-28 | 未核实 | Liquid Glass effect component for React - Beautiful glassmorphism with displacement distor | git+https://github.com/Persian-Caesar/Liquid-Glass.git |
| `frosty-window-effect` | 1.0.7 | 2024-04-17 | 未核实 | Apply a frosty glass effect to web elements for a winter feel. | git+https://github.com/francescatortelli/frosty-window-effect.git |
| `@rethink-js/rt-liquid-glass` | 1.0.2 | 2026-02-28 | 未核实 | Rethink JS utility to apply an attribute-driven liquid glass effect (with SVG displacement | git+https://github.com/Rethink-JS/rt-liquid-glass.git |
| `react-liquid-glass-component` | 0.2.1 | 2026-06-23 | 未核实 | Liquid glass effect for React using SVG filters with chromatic aberration and frosted blur | git+https://github.com/SAHAJOHN/react-liquid-glass-component.git |
| `glasswave` | 0.4.0 | 2026-06-21 | 未核实 | A component-based ui library for React with a liquid glass effect. | — |
| `realglass` | 1.0.1 | 2025-07-03 | 未核实 | Create stunning, customizable glassmorphism effects on your web elements with RealGlass. T | — |
| `liquid-glass-vue3` | 1.0.10 | 2025-06-16 | 未核实 | A Vue 3 component with a liquid glass effect for creating modern and elegant interfaces —  | git+https://github.com/ange0/liquid-glass-vue3.git |
| `liquid-glassmorphism-react` | 1.0.0 | 2026-07-21 | 未核实 | macOS liquid glass effect for React using pure CSS and SVG filters | — |
| `react-native-vitreous` | 0.0.1 | 2026-07-23 | 未核实 | Native macOS Liquid Glass for React Native, mirroring the expo-glass-effect API on AppKit' | git+https://github.com/0xC0R4/vitreous.git |
| `htmx-magnify` | 1.0.0 | 2026-07-25 | 未核实 | htmx extension for image magnification with zoom glass effect | git+https://github.com/Sandeepv68/htmx-magnify.git |
| `react-ios-liquid-glass` | 1.0.3 | 2025-10-06 | 未核实 | react-ios-liquid-glass is a lightweight React + TypeScript library that helps you easily r | git+https://github.com/manshadchangampalli/react-ios-liquid-glass.git |
| `@k-workspace/react-native-liquidglass-view` | 0.1.1 | 2026-02-28 | 未核实 | iOS 26 Liquid Glass effect for React Native — UIGlassEffect with configurable styles, shad | git+https://github.com/khaled404/k-workspace-react-native-liquidglass-view.git |
| `molten-glass` | 0.1.0 | 2026-08-27 | 未核实 | Plug-and-play WebGL molten / liquid glass effect for any DOM element. | git+https://github.com/rubjo/molten-glass.git |
| `ngx-icon-blur` | 22.0.0 | 2026-06-09 | 未核实 | > An Angular component that can be used to create frosted glass effect of icons. | git+https://github.com/wadie/ngx-icon-blur.git |
| `liquid-glass-react-native` | 0.1.0 | 2025-06-29 | 未核实 | React Native Liquid Glass Effect | git+https://github.com/divefanclub/liquid-glass-react-native.git |
| `@dicebear/glass` | 9.4.2 | 2026-03-19 | 未核实 | Avatar style for DiceBear | git+https://github.com/dicebear/dicebear.git |
| `@creatorem/web-glass-effect` | 0.1.0 | 2026-03-25 | 未核实 | Liquid glass UI components and primitives for React web apps. | — |
| `react-liqued-glass-effect` | 1.0.3 | 2025-06-20 | 未核实 | Bring a beautiful, iOS-style **liquid glass effect** to your React web apps using this lig | — |
| `liquid-glass-cracked-react` | 1.0.1 | 2025-06-11 | 未核实 | Apple's Liquid Glass effect for React with cracks | — |
| `@nyc-design/glass-effects` | 2.0.0 | 2025-11-27 | 未核实 | Modern glass effect library with Tailwind CSS presets and React liquid glass components | git+https://github.com/nyc-design/glass-effects.git |
| `magnify-anything` | 1.3.1 | 2024-07-14 | 未核实 | A flexible React component for creating a magnifying glass effect on any content. | https://github.com/Bawanthathilan/magnify-anything |
| `react-native-liquid-glass-jetpack` | 0.1.3 | 2025-09-24 | 未核实 | A React Native library providing a beautiful liquid glass effect component for Android usi | git+https://github.com/yourusername/react-native-liquid-glass.git |
| `liquid-glass-reactjs` | 0.0.6 | 2025-07-22 | 未核实 | A sleek React UI container with a customizable liquid glass effect. Perfect for modern, fr | git+https://github.com/TahmineRH/liquid-glass.git |
| `glass-effect` | 1.0.1 | 2026-08-20 | 未核实 | Apple-inspired Liquid Glass for React — add real refraction to your own components and lay | git+https://github.com/Ibrahimkhan799/Glass-Effect.git |
| `react-liquid-glass-effect` | 1.1.4 | 2025-06-21 | 未核实 | Liquid glass visual Apple effect for React components using simple CSS and SVG filters. | git+https://github.com/juancacode/liquid-glass-effect.git |
| `@lukastasic1/liquid-glass` | 2.0.0 | 2025-09-10 | 未核实 | Apple's Liquid Glass effect for React - optimized version with simplified positioning | git+https://github.com/lukastasic1/liquid-glass.git |
| `glass-refraction` | 0.1.0 | 2026-02-10 | 未核实 | Liquid Glass design system — CSS + React components with SVG refraction, specular highligh | git+https://github.com/Z1Code/glass-refraction.git |
| `react-native-liquid-glass-navbar` | 1.0.7 | 2026-01-27 | 未核实 | High-fidelity liquid glass refraction and dispersion effect for React Native. | git+https://github.com/johnp2002/react-native-liquid-glass-navbar.git |
| `swiper-dispersion` | 0.1.3 | 2026-08-17 | 未核实 | WebGL edge-dispersion, liquid-glass refraction and motion blur addon for Swiper | git+https://github.com/artur-grzeda/swiper-dispersion.git |
| `glass-lens` | 1.0.2 | 2026-06-13 | 未核实 | Cross-browser glass refraction for live DOM — one SVG filter bends the page's own rendered | git+https://github.com/courtsimas/glass-lens.git |
| `@maniteja-rao-gurenka/react-liquid-glass` | 0.1.2 | 2026-03-14 | 未核实 | Physically inspired liquid glass refraction/reflection for the web. | — |
| `vitrio` | 0.1.2 | 2026-06-11 | 未核实 | Cross-browser liquid-glass refraction (Chrome / Safari / Firefox). Real optical displaceme | git+https://github.com/eamonliu/vitrio.git |
| `react-liquid-glass-hook` | 1.0.0 | 2026-07-24 | 未核实 | React hook and component for WebGPU-based glass refraction effect — SDF refractive edge +  | git+https://github.com/RuslanGabbasov/react-liquid-glass.git |
| `react-native-skia-liquid-ui` | 0.1.0 | 2026-08-17 | 未核实 | Next-generation React Native UI components with real-time Skia shaders, frosted glass refr | git+https://github.com/aatifahmad26/react-native-liquid-ui.git.git |
| `scroll-edge` | 0.2.0 | 2026-08-17 | 未核实 | WebGL edge effects for the bottom or top of the viewport: glass, fade, distortion and liqu | https://scroll-edge.vercel.app |
| `@arthur_leywin/aether-3d` | 0.1.0 | 2026-08-01 | 未核实 | 3D/WebGL utilities and React Three Fiber wrappers for Aether UI — glass refraction shaders | — |
| `@liqui-design/glass` | 0.5.0 | 2026-10-14 | 未核实 | The refraction kernel behind liqui — SVG displacement filter registry, canvas displacement | git+https://github.com/leefanv/liqui-design.git |
| `@realitsyourman/liquid-glass` | 0.2.0 | 2026-04-16 | 未核实 | Realistic liquid glass refraction with chromatic aberration for the web | — |
| `hugo-music` | 0.6.0 | 2026-10-08 | 未核实 | Frosted-glass UI kit with droplet motion for React Native and Expo — native and web | git+https://github.com/Hugo-huy2004/FINAL_PROJECT_HUGOMUSIC.git |
| `@gatsby/liquidglassui` | 1.0.0 | 2026-06-28 | 未核实 | LiquidGlassUI — React UI kit with Apple-style liquid glass refraction: SVG displacement ma | git+https://github.com/cdscawd/liquidglassui.git |
| `ngx-liquid-glazz` | 0.1.0 | 2026-07-10 | 未核实 | Real iOS-style Liquid Glass (refraction, not just blur) for any Angular element via an SVG | git+https://github.com/z4kettan/ios_liquid_glass.git |
| `glaceui` | 0.3.0 | 2026-06-08 | 未核实 | Glacé — beautiful frosted-glass toasts for React. An opinionated, themeable child of sonne | git+https://github.com/seangeng/glace.git |
| `meniscus` | 0.6.0 | 2026-09-27 | 未核实 | Liquid glass for React, refracted by optics: a real bezel profile and Snell's law, with fr | git+https://github.com/thanhphuchuynh/meniscus.git |
| `@surdeddd/liquidglass` | 0.12.0 | 2026-10-02 | 未核实 | Liquid Glass for the whole web in one package: core engine plus /react, /vue, /svelte and  | git+https://github.com/Surdeddd/liquidglassjs.git |
| `@glinui/tokens` | 0.1.1 | 2026-02-20 | 未核实 | Design tokens for Glin UI. OKLCH color system, glass elevation levels, blur tiers, and sha | git+https://github.com/GLINCKER/glinui.git |
| `vireglass` | 2.3.1 | 2026-09-23 | 未核实 | A physically-derived liquid glass material for interfaces. One material model, three rende | git+https://github.com/pruffit/vireglass.git |
| `nico-glass-kit` | 0.3.2 | 2026-09-28 | 未核实 | Apple-style glass (iOS 26) React component kit with tiered rendering | git+https://github.com/more-nico/nico-glass-kit.git |
| `glass-js` | 1.3.7 | 2024-11-08 | 未核实 | The relevant directories are `glass-react`, `glass-swc`, and `vscode-extension`. | https://useglass.ai |
| `@codedgar/glassworks` | 2.0.0 | 2026-10-06 | 未核实 | Liquid glass for the web — turns any positioned element into a refracted, glossy WebGL gla | git+https://github.com/codedgar/glassworks.git |
| `glassrender` | 0.1.2-beta | 2026-10-14 | 未核实 | Real-time refractive glass material renderer for WebGL2. | git+https://github.com/Feralthedogg/GlassRender.git |
| `nucleo-glass` | 1.4.1 | 2026-09-05 | 未核实 | 24px React SVG icon components from Nucleo | https://nucleoapp.com |
| `@movements/react-glass` | 0.1.0 | 2026-09-28 | 未核实 | Refractive glass for React — rim, bend, blur, and chromatic aberration, configured entirel | git+https://github.com/iduuck/movements.dev.git |
| `react-native-android-liquid-glass` | 0.2.1 | 2026-07-31 | 未核实 | iOS 26–style Liquid Glass for React Native on Android — AGSL refraction, glassmorphism, ch | git+https://github.com/sssajjad007/react-native-liquid-glass-android.git |
| `glass-easel-template-compiler` | 1.2.1 | 2026-09-28 | 未核实 | The template compiler of the glass-easel project. | git+https://github.com/wechat-miniprogram/glass-easel.git |
| `ngx-liquid-glass` | 0.0.7 | 2026-07-19 | 未核实 | Angular directive for Apple-inspired liquid glass effects with DOM-backed refraction, back | git+https://github.com/anushsharma27/ngx-liquid-glass.git |
| `@sachin-meena/react-native-liquid-glass` | 0.1.0 | 2026-10-05 | 未核实 | Liquid Glass surfaces for React Native: real background blur, refraction and lighting on A | git+https://github.com/SachinMeenaSipl/react-native-glass-effect.git |
| `@liquid-canvas/core` | 1.0.7 | 2026-07-03 | 未核实 | iOS Liquid Glass effects for the web — framework-agnostic, plugin-based, three-tier fallba | git+https://github.com/6iedog/liquid-canvas.git |
| `@lookingglass/webxr` | 0.6.0 | 2024-07-08 | 未核实 | Official WebXR implementation for Looking Glass Holographic Displays. | git+https://github.com/Looking-Glass/looking-glass-webxr.git |
| `glass-easel-miniprogram-adapter` | 1.2.1 | 2026-09-28 | 未核实 | The MiniProgram interface adapter of the glass-easel project | git+https://github.com/wechat-miniprogram/glass-easel.git |
| `glass-easel` | 1.2.1 | 2026-09-28 | 未核实 | The core module of the glass-easel project | git+https://github.com/wechat-miniprogram/glass-easel.git |
| `@vic10us/glass-button` | 0.2.0 | 2026-09-22 | 未核实 | Photorealistic WebGL2 glass pill button with procedural fire/water inside it. | git+https://github.com/vic10us/glass-button.git |
| `glassfx` | 0.3.0 | 2026-06-14 | 未核实 | Real-refraction glassmorphism for any element — backdrop lensing, chromatic dispersion, de | git+https://github.com/SquareMediaGroup/glassfx.git |
| `@uva-glass/component-library` | 3.61.14 | 2026-10-14 | 未核实 | React components UvA | — |
| `tailwindcss-glassmorphism` | 0.1.0 | 2024-04-17 | 未核实 | TailwindCSS utilities for glassmorphism | — |
| `@mawtech/glass-ui` | 0.2.2 | 2026-07-25 | 未核实 | Beautiful Apple-style glassmorphism React components | git+https://github.com/mawtechsolutions/react-glass-ui.git |
| `@memelabui/ui` | 0.55.0 | 2026-10-08 | 未核实 | MemeLab shared UI component library — React + Tailwind + Glassmorphism | git+https://github.com/batalovmv/memelab-ui.git |
| `@jungherz-de/glasskit-elements` | 1.24.0 | 2026-10-14 | 未核实 | Vanilla JavaScript Web Components wrapping the GlassKit CSS glassmorphism library | git+https://github.com/JUNGHERZ/glasskit-elements.git |
| `react-glassmorphism` | 0.0.1 | 2021-05-13 | 未核实 | This is a library that showcase all the component in glassmorphism style | git+https://github.com/juniourrau/react-glassmorphism.git |
| `use-glassmorphism` | 1.0.8 | 2024-01-29 | 未核实 | ```bash
 npm install use-glassmorphism
 ``` | git+https://github.com/reim24/use-glassmorphism.git |
| `@edwardhamu/dsh-glassmorphism-theme` | 0.1.3 | 2026-08-21 | 未核实 | Glassmorphism theme layer for the DeepSeek Harness web UI. | — |
| `tactileglass-css` | 0.4.3 | 2026-09-23 | 未核实 | A premium hybrid CSS framework uniting glassmorphism and tactile neumorphism. | git+https://github.com/slurrps-mcgee/Tactile-Glass.git |
| `shadcn-glass-ui` | 2.11.2 | 2025-12-25 | 未核实 | Glassmorphism UI library for React - AI-friendly with 59 components, strict TypeScript, an | git+https://github.com/Yhooi2/shadcn-glass-ui-library.git |
| `@jungherz-de/glasskit` | 1.24.0 | 2026-10-14 | 未核实 | A modern glassmorphism CSS component library – inspired by iOS 26 Liquid Glass. 34 compone | git+https://github.com/JUNGHERZ/GlassKit.git |
| `glasio-ui` | 1.0.3 | 2026-10-01 | 未核实 | Modern Glassmorphism UI Components for React & Tailwind CSS | git+https://github.com/KhushangSingh/Glasio-UI.git |
| `react-native-glassmorphism` | 1.0.1 | 2025-03-27 | 未核实 | A React Native component for creating a Glassmorphism effect with background blur. | git+https://github.com/yourusername/react-native-glassmorphism.git |
| `@aliugurlafci/aula-lib` | 0.1.18 | 2026-08-06 | 未核实 | Modern glassmorphism React component library with 55+ components | git+https://github.com/aliugurlafci/aula-lib.git |
| `vue3-glassmorphism` | 0.2.0 | 2021-02-23 | 未核实 | vue3 glassmorphism, vue3 透明高斯模糊背景. | git+https://github.com/Hunlongyu/vue3-glassmorphism.git |
| `react-voyage` | 0.1.10 | 2026-01-24 | 未核实 | Liquid-smooth guided tours for React. Award-winning onboarding UX with glassmorphism UI an | git+https://github.com/sirivatd/react-voyage.git |
| `@metafic-co/react-native-glassmorphism` | 0.1.2 | 2022-08-06 | 未核实 | React Native Glassmorphism components | git+https://github.com/metafic-co/react-native-glassmorphism.git |
| `@dendelion/mojo-ui` | 0.1.2 | 2026-09-09 | 未核实 | Retro styled React component library with nature-themed design tokens and glassmorphism | git+https://github.com/croco-dendy/mojo-ui.git |
| `vue-glassmorphism-component` | 1.1.17 | 2025-12-16 | 未核实 | A Vue 3 component that creates a macOS Docker-like glassmorphism effect with hover animati | — |
| `react-kar-glassmorphism` | 1.1.3 | 2023-02-22 | 未核实 | React Glassmorphism package delivering 3 components which are fully customizable | git+https://github.com/dev-AshishRanjan/react-kar-glassmorphism.git |
| `expo-liquid-glass-native` | 1.3.16 | 2026-04-06 | 未核实 | Expo module for LiquidGlass native Android components with beautiful glassmorphism effects | git+https://github.com/818jsy/expo-liquid-glass-native.git |
| `@glassmorphism/glass-kit` | 0.2.0 | 2026-07-07 | 未核实 | Production-ready glassmorphism React UI kit — 120+ Apple HIG-inspired components, theme sy | git+https://github.com/ridhamgarg/-glassmorphism-glass-kit.git |
| `@aresrpg/ui` | 0.9.9 | 2025-12-02 | 未核实 | Glassmorphism Vue 3 UI component library for AresRPG projects | git+https://github.com/aresrpg/aresrpg-ui.git |
| `glass-ui-solid` | 0.7.0 | 2026-10-06 | 未核实 | iOS 26-inspired glassmorphism UI components for SolidJS | git+https://github.com/Plawn/glass-ui.git |
| `glass-aura-navbar` | 1.2.1 | 2025-12-21 | 未核实 | Framework-agnostic glassmorphism navbar web component. | — |
| `nicklabs-ui` | 1.0.124 | 2026-08-12 | 未核实 | A Vue 3 component library with glassmorphism design, built for modern web applications. | — |
| `glasscn-core` | 0.3.3 | 2026-09-03 | 未核实 | Liquid Glass theme layer for shadcn/ui — dark-first glassmorphism, pure CSS, zero runtime. | git+https://github.com/jint2020/shadcn-glasscn.git |
| `@alawein/theme-glassmorphism` | 0.1.0 | 2026-03-16 | 未核实 | Glassmorphism theme (frosted glass/orange) for repz | — |
| `opencode-deepseek-chan` | 1.0.4 | 2026-09-20 | 未核实 | Animated video backgrounds & cyber glassmorphism theme for OpenCode Desktop (DeepSeek-chan | git+https://github.com/daemon1s/opencode-deepseek-chan.git |
| `@tsamantanis/react-glassmorphism` | 1.1.2 | 2021-04-06 | 未核实 | A react UI component library for glassmorphic components | git+https://github.com/tsamantanis/react-glassmorphism.git |
| `@digitalcanopy/ui` | 0.1.2 | 2026-09-30 | 未核实 | Cross-platform design tokens, glassmorphism presets, and UI primitives for the SunShade &  | — |
| `hydra-glassium` | 1.1.8 | 2026-02-06 | 未核实 | Glassmorphism UI Components | — |
| `farvist` | 1.8.3 | 2026-10-14 | 未核实 | A lightweight (~21 KB) glassmorphism CSS framework — frosted surfaces, neon glow, gradient | git+https://github.com/FloKuersten/farvist.git |
| `quidlass` | 1.2.2 | 2026-05-10 | 未核实 | Quidlass - Beautiful liquid glassmorphism React component library. Create stunning glass-l | git+https://github.com/programmerlapar/quidlass.git |
| `@presentation-md/theme-glassmorphism` | 1.0.1 | 2026-07-30 | 未核实 | Glassmorphism theme — icy mist, indigo + cyan, soft glass cards. | git+https://github.com/isatimur/presentation-md.git |
| `@tarmiz/web-glass-toast` | 1.2.1 | 2026-03-19 | 未核实 | Modern glassmorphism toast notifications for React, lightweight UI toast, and notification | git+https://github.com/MokhlesTr/web-glass-toast.git |
| `devign` | 3.1.0 | 2026-06-15 | 未核实 | A beautiful React component library with glassmorphism effects, premium animations, and a  | git+https://github.com/SodiqOgundairo/Devign.git |
| `glassyeffect` | 1.1.11 | 2022-07-31 | 未核实 | its a glassmorphism package to get the glass effects | git+https://github.com/rahulnag/glassyeffect.git |
| `@7sadakonr/lumanav` | 0.1.1 | 2026-08-17 | 未核实 | Glassmorphism React Navbar Component with real-time reflection | — |
| `dsh-client-ui-aqua` | 1.3.1 | 2026-08-17 | 未核实 | Aqua: a highly customizable glassmorphism theme for the DSH Web UI - blur, frost, fluid or | git+https://github.com/WYH66666666/DSH-Transparent-UI-Plugin.git |
| `glasss` | 0.0.1 | 2022-09-04 | 未核实 | An Npm Package for Glassmorphism Style | git+https://github.com/lf32/glasss.git |
| `@gskit/orbit-navbar` | 1.0.1 | 2026-10-03 | 未核实 | A floating split-arc glassmorphism React navbar with spring-animation pods, a rotating cir | git+https://github.com/GauravSingh0001/orbit-navbar.git |
| `@nonamelego/dsh-catppuccin` | 0.6.2 | 2026-10-13 | 未核实 | Catppuccin themes + a toggleable glassmorphism skin for the DeepSeek Harness web GUI — Lat | git+https://github.com/NoNameLeGo/dsh-catppuccin-theme.git |
| `react-premium-glass` | 0.0.1 | 2025-07-06 | 未核实 | A premium glassmorphism React GlassCard component | git+https://github.com/yourusername/react-premium-glass.git |
| `@arikajs/sweet` | 0.10.19 | 2026-04-26 | 未核实 | Premium, advanced alerts and notifications for ArikaJS — with Glassmorphism and fluent API | git+https://github.com/ArikaJs/arikajs.git |
| `dsh-client-ui-seaglass` | 1.6.7 | 2026-09-11 | 未核实 | Seaglass: a highly customizable glassmorphism theme for the Web surface — adjustable blur, | git+https://github.com/xiyunyunyun/dsh-client-ui-seaglass.git |
| `@dropler/ui-native` | 0.2.2 | 2026-09-04 | 未核实 | Themeable, accessible React Native (Expo) primitives with drop-in style presets (flat, gla | git+https://github.com/DroplerAI/ui-native.git |
| `ngx-notitia` | 1.2.0 | 2026-09-15 | 未核实 | Easy, flexible toast notifications for Angular 17+. Glassmorphism theme with blur and back | git+https://github.com/klajdm/ngx-notitia.git |
| `@nikba/design-system` | 0.1.0-alpha.2 | 2026-09-15 | 未核实 | Neutral interface foundations, Onest typography and performant glassmorphism by Nikba. | git+https://github.com/Nikba-Creative-Studio/nikba-design-system.git |
| `ui-glassmorphism` | 0.0.1 | 2020-12-06 | 未核实 | React component library on 'glassmorphism' UI/UX trend. | git+https://github.com/AKAspanion/ui-glassmorphism.git |
| `@astralisone/risk-ds` | 1.2.16 | 2025-06-23 | 未核实 | Modern glassmorphism design system with React, TypeScript, and Tailwind CSS | git+https://github.com/astralisone/risk-ds.git |
| `apple-liquid-glass-ui` | 1.0.9 | 2025-11-24 | 未核实 | A premium React UI library with Apple-inspired glass surfaces. Features true glassmorphism | git+https://github.com/numbing/apple-liquid-glass-ui.git |
| `ai-showcase-wall` | 1.0.0 | 2025-11-11 | 未核实 | Animated AI brand and model showcase wall with infinite scroll and glassmorphism design | git+https://github.com/JoshHong947/purikura-web-.git |
| `@aogusto/arui` | 0.6.2 | 2026-08-20 | 未核实 | React component library with an Apple HIG identity: glassmorphism material, HIG tokens, Ta | git+https://github.com/aogusto/arui.git |
| `@altanlabs/sdk` | 2.6.5 | 2025-09-19 | 未核实 | Altan AI SDK - Ultra-simple AI chat integration with beautiful glassmorphism styling | git+https://github.com/altanlabs/sdk.git |
| `@ignatiusmms/glass-ui` | 1.0.2 | 2026-07-19 | 未核实 | Glassmorphism UI components for React + Tailwind CSS | — |
| `dsh-ui-customizer` | 1.1.0 | 2026-08-27 | 未核实 | Full DIY theme plugin for DSH web: color palettes, fonts, background image (upload/URL), g | git+https://github.com/Final-LX/dsh-ui-customizer.git |
| `prismorphism` | 0.6.0 | 2026-07-04 | 未核实 | CSS-first design system with prismatic glassmorphism and a time-of-day Chronos layer | git+https://github.com/sajarin/prismorphism.git |
| `luminary-ui` | 0.4.2 | 2026-07-09 | 未核实 | Futuristic iOS 26-style Glassmorphism CSS Framework | — |
| `aura-toast` | 1.8.1 | 2026-03-22 | 未核实 | Premium React toast notifications with glassmorphism design. Lightweight, customizable, an | git+https://github.com/damicode18/aura-toast.git |
| `dsh-client-ui-paopaocat` | 0.3.4 | 2026-10-15 | 未核实 | 🐱 泡泡猫玻璃主题 — 基于 Seaglass 架构的可爱蓝白 glassmorphism 主题，含淡雅/蓝色双风格切换，猫爪印、小鱼、泡泡装饰 | git+https://github.com/zmm863-commits/dsh-client-ui-paopaocat.git |
| `@andylow/retro-futuristic-ui` | 1.0.0 | 2025-11-16 | 未核实 | A retro-futuristic React component library with glassmorphism effects and bold comic-book  | git+https://github.com/andylow92/retro-library.git |
| `sklenene-komponenty_library` | 0.0.8 | 2025-12-08 | 未核实 | A glassmorphism styled-components library for React | git+https://github.com/pslib-cz/2025-p4a-web-styledcomponentslibrary-sklenene-komponenty.git |
| `organify-ui` | 0.3.52 | 2026-03-27 | 未核实 | Organify Design System — Liquid Glass UI components with glassmorphism, branded icons, i18 | git+https://github.com/organify/organify.git |
| `dsh-client-ui-aqua-unofficial` | 1.4.1 | 2026-08-18 | 未核实 | Aqua: a highly customizable glassmorphism theme for the DeepSeek Harness Web UI — blur, fr | git+https://github.com/afrel1024/dsh-client-ui-aqua-unofficial.git |
| `@casoon/tailwindcss-glass` | 0.9.7 | 2025-09-20 | 未核实 | Pure glassmorphism effects and glass cards for Tailwind CSS v4 - backdrop-filter utilities | git+https://github.com/casoon/tailwindcss-effects.git |
| `am-zy-components` | 0.1.6 | 2025-09-04 | 未核实 | React components inspired by ZyFAi's glassmorphism design system | git+https://github.com/zyfi/components.git |
| `@nordstjerna/ui` | 0.1.6 | 2024-09-20 | 未核实 | A glassmorphism style kit in CSS and JS. | https://github.com/Hemifuture/nordstjerna |
| `@devadigax/aura-ui` | 4.2.0 | 2026-04-25 | 未核实 | A modern glassmorphism component library built with React | git+https://github.com/devadigax/aura-ui.git |
| `glass-ui-vue` | 1.3.18 | 2025-08-09 | 未核实 | A Vue 3 component library that implements glassmorphism design principles, providing a mod | git+https://github.com/suraj-bharti/glass-ui.git |
| `the-morphism` | 3.11.0 | 2026-08-17 | 未核实 | Anti-slop morphism & aesthetic design skill for AI coding agents. Glassmorphism, Futurism, | git+https://github.com/ensayiti/The-Morphism.git |
| `10x-development-team` | 3.2.0 | 2026-03-29 | 未核实 | AI-powered multi-agent development team — builds stunning apps with 3D scenes, scroll anim | — |
| `dsh-ambient-ui` | 1.3.2 | 2026-10-13 | 未核实 | Ambient UI for DeepSeek Harness Web: a glassmorphism balance/token floating widget plus a  | git+https://github.com/Q04291/dsh-ambient-ui.git |
| `@ethaeral/neuglass` | 0.0.0 | 2023-03-11 | 未核实 | Neumorphism + Glassmorphism Nuxt3 UI Component Library | git+https://github.com/ethaeral/neuglass.git |
| `@mornox/mornox-buttons` | 1.2.8 | 2025-12-21 | 未核实 | Configurable, high-quality glassmorphism buttons for React. Built with Tailwind CSS. | https://buttons.mornox.com |
| `@theodoreriant/lokil-ui` | 2.2.0 | 2026-09-16 | 未核实 | Lokil Design System — 46 Vue 3 components with CVA, Tailwind CSS 4, design tokens, Storybo | git+https://github.com/lokil/lokil-app.git |
| `@107studio/hera` | 1.0.0 | 2026-04-08 | 未核实 | Hera — AI chat widget with dark/light glassmorphism theme | — |
| `@gadiegon/glass-ui` | 0.2.0 | 2026-09-04 | 未核实 | The definitive, physics-based Glassmorphism UI component library for React and Next.js | git+https://github.com/GadiegoN/glass-ui.git |
| `react-glassmorphism-loader` | 1.2.0 | 2025-09-20 | 未核实 | A beautiful, customizable glassmorphism loader component for React 19+ with rotating lines | git+https://github.com/abhishekkumar/react-glass-loader.git |
| `@marcosdemik/liquidglass` | 2.0.5 | 2026-02-21 | 未核实 | Liquid Glass UI effect for React - glassmorphism refraction with SVG filters, WebGL and GS | git+https://github.com/MarcosDemik/liquidglass.git |
| `ui-craft-detect` | 0.13.0 | 2026-07-28 | 未核实 | Static anti-slop detector for UI code. Flags AI-generated design patterns (purple gradient | git+https://github.com/educlopez/ui-craft.git |
| `glass-alert-animation` | 0.1.9 | 2026-04-06 | 未核实 | A beautiful glassmorphism alert/modal library with GSAP animations for React. Premium liqu | git+https://github.com/jhonatalex/glass-alert.git |
| `glasscomponentss` | 1.2.0 | 2021-02-19 | 未核实 | A package with styled components in glassmorphism | https://github.com/PedroGuilhermeFariaDuarte/ONEDEV/tree/main/packages/GlassComponent |
| `@baolq/ui` | 1.1.16 | 2026-04-05 | 未核实 | A rich dark-gradient React component library for the baole.space ecosystem. Ant Design-lev | git+https://github.com/unique01082/components.baole.space.git |
| `@aspectos/os-theme` | 0.1.3 | 2026-03-02 | 未核实 | Design tokens, CSS variables, glassmorphism styles, and Tailwind preset for AspectOS | — |
| `@xiaojiaenen/liquid-glass` | 0.1.5 | 2026-06-12 | 未核实 | Liquid Glass UI components — Apple WWDC25-inspired glassmorphism for React | git+https://github.com/xiaojiaenen/liquid-glass.git |
| `glassmorphic` | 0.0.3 | 2021-01-02 | 未核实 | A CSS library enabling rapid construction of glassmorphism rich UI's! | git+https://github.com/glassmorphic/css.git |
| `@usman_merndev/react-glass-ui` | 1.0.0 | 2025-10-10 | 未核实 | A React component for Apple-style glassmorphism UI | — |

### E.3 复现方式

本次全部数字均可通过下列公开接口复现（无需 API key）：

```bash
# GitHub 仓库检索（star / license / pushed_at）
curl -s "https://api.github.com/search/repositories?q=liquid-glass&sort=stars&order=desc&per_page=50"

# npm 包检索
curl -s "https://registry.npmjs.org/-/v1/search?text=liquid%20glass&size=100"

# npm 单包元数据（版本 / license / 依赖 / unpackedSize）
curl -s "https://registry.npmjs.org/apple-liquid-glass-webgl"

# npm 周下载量
curl -s "https://api.npmjs.org/downloads/point/last-week/liquid-glass-react"
```

---

## 附录 F R1 路线原始分组调研报告（74 个项目）

> 本附录是第 4 路调研的**原始产出**，保留了其 A·B·C·D 四组分类与逐条详述（527 行），其中 B 组的定义（`backdrop-filter: blur()` + **同层** `filter: url()`）正是**主报告 §0 警告 1** 与**附录 A.0 修正 1** 的来源。
> 与附录 A 存在少量重叠（两者独立产出）；**结论冲突时以附录 A.0 的行号级源码证据为准**。
> 该报告未能取得 `github.com` HTML 直连，其 star 数标注为「未核实」——这部分已由附录 **E.1** 用 GitHub Search API 补齐。

# 第一部分：Chromium 专属 `backdrop-filter: url(#svg)` + `feDisplacementMap` 折射路线调研

> 调研时间：2026-10-15（Asia/Hong_Kong）
> 抓取方式：`registry.npmjs.org` / `api.npmjs.org`（npm 元数据与周下载量）、`https://github.com/<owner>/<repo>` HTML（star、许可证、描述）、`https://github.com/<owner>/<repo>/commits.atom`（最后提交时间）、npm tarball 解包后 grep 源码（技术手段判定）。
> **所有数字均来自本次真实抓取**；抓不到的字段一律写「未核实」，不做估算或凭记忆填充。
> 下载量口径：`api.npmjs.org/downloads/point/last-week`，区间 **2026-10-06 → 2026-10-12**。

---

## 0. 先说一个重要的技术辨析（会直接影响选型）

社区（包括一些二手综述）普遍把下面两种写法都笼统称为「用 `backdrop-filter: url(#filter)` 实现液态玻璃」，但**它们不是一回事**：

| 家族 | 写法 | 是否本报告主线 | 实际浏览器行为 |
|---|---|---|---|
| **A. 真·backdrop 滤镜** | `backdrop-filter: blur(2px) saturate(180%) url(#lens)` | ✅ 是 | 直接把 SVG 滤镜作用在**实时 backdrop** 上。**仅 Chromium**；Safari/Firefox 会**整条声明丢弃**（包括旁边的 `blur()`） |
| **B. 双层叠加** | 同一层同时写 `backdrop-filter: blur(3px)` + `filter: url(#glass-distortion)` | ⚠️ 归入本报告 B 组 | 先用 `backdrop-filter` 把背景「拍」到该层，再用元素自身的 `filter` 去扭曲这层渲染结果。`filter: url()` 本身全引擎可用，但受 backdrop root / 合成器差异影响，实际仍是 Chromium 效果最好 |

**关键事实核查**：下载量最大的 `rdev/liquid-glass-react`（周下载 32552）**属于 B 组，不是 A 组**。我抓取其源码 `src/index.tsx` 确认：

```tsx
// src/index.tsx 第 190–193 行（https://raw.githubusercontent.com/rdev/liquid-glass-react/master/src/index.tsx）
const backdropStyle = {
  filter: isFirefox ? null : `url(#${filterId})`,
  backdropFilter: `blur(${(overLight ? 12 : 4) + blurAmount * 32}px) saturate(${saturation}%)`,
}
```

它渲染一个覆盖全区域的 `<span className="glass__warp" style={{...backdropStyle, position:'absolute', inset:'0'}} />`，位移图由 `feImage href={getMap(...)}` 载入，三路 `feDisplacementMap`（`xChannelSelector="R" yChannelSelector="B"`）做色散，再用 `feColorMatrix` + `feBlend mode="screen"` 合回。
同样地，826★ 的 `lucasromerodb/liquid-glass-effect-macos` 是 `.liquidGlass-effect { backdrop-filter: blur(3px); filter: url(#glass-distortion); }` —— 也是 B 组。

**真正的 A 组（`url()` 直接写进 `backdrop-filter`）** 参考基准是 `shuding/liquid-glass`，其 `liquid-glass.js` 第 70 行原文：

```js
backdrop-filter: url(#${this.id}_filter) blur(0.25px) contrast(1.2) brightness(1.05) saturate(1.1);
```

> 实用结论：**如果你只要「Chromium 有折射、Safari/Firefox 退化为模糊」，A、B 两组都能达成。**
> 如果你要的是「不依赖任何 JS/CSS 之外的构建、一段 CSS + 一个 inline `<svg>` 就出效果」，看 A 组的**零构建**条目（`deepika-builds`、`rizzytoday`、`shuding`、`eirasmx/webglass`、WebTricks 片段）。
> 如果你要 React 生态最成熟、文档最全的，`liquid-glass-react`（B 组）仍是周下载第一，但**最后提交 2025-06-13，已停更**。

---

## 1. 总览表

> 「开箱即用」列含义：**✅零构建** = 复制文件/`<script>`/CSS 片段即可，无需打包器与后端；**✅npm** = `npm i` 后配任意打包器或 ESM CDN（如 esm.sh）即可；**⚠️需额外步骤** = 需要 Python 脚本预生成资源 / 需要 shadcn CLI / 需要特定框架；**❌不可直接用** = 只是 demo 站或需要 WebGL/WebGPU 等其它渲染管线。

### A 组：`backdrop-filter: url(#svg)` 真·backdrop 折射

| 名称 | 类型 | 许可证 | 技术手段 | 是否开箱即用 | 链接 |
|---|---|---|---|---|---|
| **deepika-builds/liquid-glass** | 单文件 vanilla JS | MIT | Canvas 运行时生成位移图 → `feImage` → 3 路 `feDisplacementMap` 分 RGB → `backdrop-filter: url(#id)` | ✅零构建 | [GitHub](https://github.com/deepika-builds/liquid-glass) |
| **shuding/liquid-glass** | 单文件 vanilla JS（控制台粘贴） | MIT | inline SVG filter + `backdrop-filter: url(#id_filter) blur() contrast() brightness() saturate()` | ✅零构建 | [GitHub](https://github.com/shuding/liquid-glass) · [Demo](https://jhey.dev/demos/2025/liquid-glass/index.html) |
| **rizzytoday/liquid-glass** | 单文件 vanilla JS + 可选 React hook | MIT | Canvas 2D 生成位移图（避开 `feImage` 对 CSS 的忽略）→ 三通道 `feDisplacementMap` → `backdrop-filter: url(#svg-filter)` | ✅零构建 | [GitHub](https://github.com/rizzytoday/liquid-glass) |
| **eirasmx/webglass** | 单文件 JS（`<script src>`） | MIT | Snell–Descartes 折射 + SDF 边框，全 CSS `backdrop-filter` + SVG | ✅零构建 | [GitHub](https://github.com/eirasmx/webglass) |
| **LeonardSEO/liquid-glass-react** | React/Next.js 组件 + CSS + Python 脚本 | MIT | 预生成 PNG 位移图（Python 算 SDF 法线）→ `feDisplacementMap` → `backdrop-filter: blur(5px) url(#liquid-lens) saturate(180%) brightness(1.08)` | ⚠️需跑 Python 生成 map | [GitHub](https://github.com/LeonardSEO/liquid-glass-react) |
| **nikdelvin/liquid-glass** | Astro + Tailwind 组件 | MIT | 纯 CSS + SVG filters（`feDisplacementMap`/`feGaussianBlur`/`feColorMatrix`）+ `backdrop-filter` | ⚠️Astro 项目 | [GitHub](https://github.com/nikdelvin/liquid-glass) |
| **amarnath3003/quickLiquid**（npm `quick-liquid`） | vanilla ESM 库 | MIT | `feImage` + `feDisplacementMap` + `feTurbulence`，`backdrop-filter: url(#__ql_probe__)` 特性探测后正式应用 | ✅npm | [GitHub](https://github.com/amarnath3003/quickLiquid) · [npm](https://www.npmjs.com/package/quick-liquid) |
| **DevSam7t3/liquid-glass**（npm `@avenra/liquid-glass`） | 框架无关 TS 库 + shadcn registry | MIT | Snell 定律物理位移图 + 高光图，`backdrop-filter: url("#filterId")`，`!!window.chrome && style.includes('url')` 探测 | ✅npm / ⚠️registry | [GitHub](https://github.com/DevSam7t3/liquid-glass) · [npm](https://www.npmjs.com/package/@avenra/liquid-glass) · [文档](https://docs.avenra.online/docs/liquid-glass/components) |
| **leefanv/liqui-design**（npm `@liqui-design/glass`） | shadcn registry + 折射内核 | MIT | Canvas 生成位移图 → SVG filter registry → 作为 `backdrop-filter` | ⚠️需 `shadcn add` | [GitHub](https://github.com/leefanv/liqui-design) · [npm](https://www.npmjs.com/package/@liqui-design/glass) · [站点](https://liqui.design/) |
| **samasante/liquid-glass**（npm `@samasante/liquid-glass`） | headless React lens | MIT | 三档：Chromium 走 `backdrop-filter: url()`，Safari/FF 走 live-DOM 克隆 + `filter: url()`，视频/Canvas 走 WebGL | ✅npm | [GitHub](https://github.com/samasante/liquid-glass) · [npm](https://www.npmjs.com/package/@samasante/liquid-glass) · [Demo](https://glass.samasante.com) |
| **sohumsuthar/liquid-glass**（npm `@sohumsuthar/liquid-glass`） | React + CSS 设计系统 | MIT | 对 macOS 26 控制中心标定的传递曲线；`lib/glass-optics.mjs` 光线追踪 LUT 生成 512×512 PNG（base64 内联）→ `backdrop-filter: blur(2px) saturate(180%) brightness(1.06) contrast(1.04) var(--lg-refract)` | ⚠️需 `npm run generate-displacement-map` | [GitHub](https://github.com/sohumsuthar/liquid-glass) · [npm](https://www.npmjs.com/package/@sohumsuthar/liquid-glass) |
| **yurkagon/react-liquid-glass-svg**（npm `react-liquid-glass-svg`） | React 组件 | MIT | 纯 SVG filter（无 WebGL/canvas），含 `feTurbulence`；`backdrop-filter: url()` 与 `filter: url()` 双路径 | ✅npm | [GitHub](https://github.com/yurkagon/react-liquid-glass-svg) · [npm](https://www.npmjs.com/package/react-liquid-glass-svg) |
| **liquefy-ui/liquefy-ui**（npm `@liquefy-ui/core`） | React + shadcn registry | MIT | **WebGL 着色器烘焙**圆角矩形透镜位移图 → 塞进 SVG `feDisplacementMap` → `backdrop-filter`，逐通道色散 | ✅npm / ⚠️registry | [GitHub](https://github.com/liquefy-ui/liquefy-ui) · [npm](https://www.npmjs.com/package/@liquefy-ui/core) · [站点](https://liquefy-ui.com) |
| **websiteglass.com**（website-glass） | shadcn registry（22 组件） | 未核实 | canvas 生成位移图 → `feDisplacementMap` → 作为元素 `backdrop-filter`；`GlassSurface` 为纯磨砂 | ⚠️需 `shadcn add` | [站点](https://websiteglass.com/docs/components/glass) |
| **glasscn** | shadcn registry | 未核实 | `glassVariant="liquid-refract"` = SVG displacement filter | ⚠️需 `shadcn add` | [站点](https://glasscn-components.vercel.app/) |
| **tomacco/amazing-glass** | Web components | MIT | 位移图 + `feDisplacementMap`；Chromium 走 SVG filter 全速路径，其它引擎 CPU 路径 | ✅零构建 | [GitHub](https://github.com/tomacco/amazing-glass) · [原理页](https://tomacco.github.io/amazing-glass/how/) |
| **quentin-r37/liquid-svelte** | Svelte 5 组件库 | MIT | 轮廓 SDF + 全矢量 Snell 折射，每实例 SVG filter 经 `backdrop-filter: url(#…)`；三档 `full`/`degraded`/`flat` | ⚠️Svelte 5 + motion | [GitHub](https://github.com/quentin-r37/liquid-svelte) |
| **IVoyt/liqvued**（npm `liqvued`） | Vue 3 组件 | MIT | `backdrop-filter` + Canvas 生成 RGBA PNG 位移图 + `feBlend` 高光 | ✅npm | [GitHub](https://github.com/IVoyt/liqvued) · [npm](https://www.npmjs.com/package/liqvued) |
| **@surdeddd/liquidglass** | 多框架 monorepo | MIT | 五后端分层，`css-svg` 档 = `backdrop-filter` + 位移图（Chromium live DOM） | ✅npm | [npm](https://www.npmjs.com/package/@surdeddd/liquidglass) · [GitHub](https://github.com/Surdeddd/liquidglassjs) |
| **Amir-Abushanab/liquid-glass-js**（npm `@liquidglassjs/core`） | 框架无关 + React/自定义元素 | MIT | 主路径是 **live DOM 上的 `filter: url()`**（全引擎），但也带 `backdrop-filter: url()` 路径 | ✅npm | [GitHub](https://github.com/Amir-Abushanab/liquid-glass-js) · [npm](https://www.npmjs.com/package/@liquidglassjs/core) |
| **exist08/liquid-glass-component**（npm `liquid-glass-component`） | React 组件 | MIT | 逐实例生成 SVG filter（fbm/perlin/ridged/curl/value 噪声）→ `backdrop-filter: url(#svg-filter)` | ✅npm | [GitHub](https://github.com/exist08/liquid-glass-component) · [npm](https://www.npmjs.com/package/liquid-glass-component) |
| **goranalkovic/liquid-glass**（npm `@goran.alkovic/liquid-glass`） | 库 | MIT | `feImage` + `feDisplacementMap` + canvas 生成图，`backdrop-filter: url()` | ✅npm | [GitHub](https://github.com/goranalkovic/liquid-glass) · [npm](https://www.npmjs.com/package/@goran.alkovic/liquid-glass) |
| **KenneJunior/liquidglass**（npm `@kennejunior/liquidglass`） | 库 | MIT | `feImage` + `feDisplacementMap`，`backdrop-filter: url()` 与 `filter: url()` 双用 | ✅npm | [GitHub](https://github.com/KenneJunior/liquidglass) · [npm](https://www.npmjs.com/package/@kennejunior/liquidglass) |
| **ozcanyldzhn/liquid-glass.js**（npm `@ozcanyldzhn/liquid-glass-js`） | 框架无关 | MIT | `feImage` + `feDisplacementMap` + canvas 图；同时含 WebGL 备份路径 | ✅npm | [GitHub](https://github.com/ozcanyldzhn/liquid-glass.js) · [npm](https://www.npmjs.com/package/@ozcanyldzhn/liquid-glass-js) |
| **ferdintel/liquidcss**（npm `@ferdintel/liquidcss`） | utility-first CSS 框架 | MIT | `feTurbulence` + `feDisplacementMap`，`backdrop-filter: url()` | ✅npm | [GitHub](https://github.com/ferdintel/liquidcss) · [npm](https://www.npmjs.com/package/@ferdintel/liquidcss) |
| **dpawlikowski/liquid-glass**（npm `@dpawlikowski/liquid-glass`） | vanilla + React | MIT | `feTurbulence` + `feDisplacementMap`，三层预设 `subtle`/`vivid`/`vision` | ✅npm | [GitHub](https://github.com/dpawlikowski/liquid-glass) · [npm](https://www.npmjs.com/package/@dpawlikowski/liquid-glass) |
| **liquid-glass-backdrop-react** | React 组件 | MIT | 从物理模型（厚度/IOR/bezel）生成位移图与高光图 → SVG filter chain → `backdrop-filter: url(#...)` | ✅npm | [npm](https://www.npmjs.com/package/liquid-glass-backdrop-react) |
| **@mizuui/liquid-glass-core** | 库 | MIT | `feImage` + `feDisplacementMap` + canvas 图，`backdrop-filter: url()` | ✅npm | [npm](https://www.npmjs.com/package/@mizuui/liquid-glass-core) |
| **@khoivudev/liquid-glass-react** | React 组件 | MIT | Canvas 依据 Snell 定律生成位移图 → 隐形 SVG `<filter>` → `backdrop-filter` | ✅npm | [npm](https://www.npmjs.com/package/@khoivudev/liquid-glass-react) |
| **@daviduo/liquid-glass-web** | 库 | MIT | `feImage` + `feDisplacementMap` + canvas 图 | ✅npm | [npm](https://www.npmjs.com/package/@daviduo/liquid-glass-web) |
| **Z1Code/glass-refraction**（npm `glass-refraction`） | CSS + React 设计系统 | MIT | `feTurbulence` + `feDisplacementMap`，`filter: url()` | ✅npm | [GitHub](https://github.com/Z1Code/glass-refraction) · [npm](https://www.npmjs.com/package/glass-refraction) |
| **lollipopkit/liquid-glass** | React/Vue/Svelte monorepo | MIT | Vite 插件 + 运行时生成位移图/高光图/放大图，含 worker 后端 | ⚠️可选 Vite 插件 | [GitHub](https://github.com/lollipopkit/liquid-glass) · [npm](https://www.npmjs.com/package/@lollipopkit/liquid-glass) |
| **archisvaze/liquid-glass** | 交互式 Demo（非库） | MIT | SVG 版 = `feDisplacementMap` + `backdrop-filter`（可配 IOR）；另有 WebGL 版 | ❌仅 demo | [GitHub](https://github.com/archisvaze/liquid-glass) |
| **eamonliu/liquid-glass-js** | 库 | MIT | `feImage` + `feDisplacementMap` | ✅npm | [GitHub](https://github.com/eamonliu/liquid-glass-js) · [npm](https://www.npmjs.com/package/liquid-glass-js) |
| **@longzai-intelligence-liquid-glass/svg-filter** | 库 | **UNLICENSED** | `feImage` + `feDisplacementMap` | ⚠️无许可证，不建议采用 | [npm](https://www.npmjs.com/package/@longzai-intelligence-liquid-glass/svg-filter) |
| **dsh-theme-liquid-glass / dsh-glass-ui-theme** | DSH 主题包（非通用库） | MIT | `backdrop-filter: url()` + `feDisplacementMap` | ⚠️仅适用于本 harness 主题 | [npm](https://www.npmjs.com/package/dsh-theme-liquid-glass) · [npm](https://www.npmjs.com/package/dsh-glass-ui-theme) |

### B 组：`backdrop-filter: blur()` + 同层 `filter: url(#svg)` 叠加

| 名称 | 类型 | 许可证 | 技术手段 | 是否开箱即用 | 链接 |
|---|---|---|---|---|---|
| **rdev/liquid-glass-react**（npm `liquid-glass-react`） | React 19 组件 | MIT | `feImage` 载入 PNG 位移图 → 3 路 `feDisplacementMap`（R/B 通道）→ `feColorMatrix`+`feBlend screen`；作用于 `.glass__warp` 层，该层同时有 `backdrop-filter: blur() saturate()` | ✅npm | [GitHub](https://github.com/rdev/liquid-glass-react) · [npm](https://www.npmjs.com/package/liquid-glass-react) |
| **lucasromerodb/liquid-glass-effect-macos** | 纯 CSS + SVG 复制粘贴 | **无 LICENSE 文件** | `feTurbulence` → `feComponentTransfer` → `feGaussianBlur` → `feSpecularLighting` → `feDisplacementMap`；`.liquidGlass-effect { backdrop-filter: blur(3px); filter: url(#glass-distortion); }` | ✅零构建 | [GitHub](https://github.com/lucasromerodb/liquid-glass-effect-macos) |
| **nkzw-tech/liquid-glass**（npm `@nkzw/liquid-glass`） | rdev 的 TS 重写 | MIT | 同 rdev（`backdropFilter: blur()...; filter: url(#id)`），补了类型与样式 | ✅npm | [GitHub](https://github.com/nkzw-tech/liquid-glass) · [npm](https://www.npmjs.com/package/@nkzw/liquid-glass) |
| **WXperia/liquid-glass-vue**（npm `@wxperia/liquid-glass-vue`） | Vue 3 组件 + 指令 | **无 LICENSE 文件** | rdev 的 Vue 移植 | ✅npm | [GitHub](https://github.com/WXperia/liquid-glass-vue) · [npm](https://www.npmjs.com/package/@wxperia/liquid-glass-vue) |
| **borabiricik/liquid-glass**（npm `@liquidglass/react`） | React 组件 | **无 LICENSE 文件** | `feImage` + `feDisplacementMap`，`backdropFilter: url(#id_filter) blur() contrast() brightness() saturate()` | ✅npm | [GitHub](https://github.com/borabiricik/liquid-glass) · [npm](https://www.npmjs.com/package/@liquidglass/react) |
| **@tinymomentum/liquid-glass-react** | React 组件 | MIT | `feTurbulence` + `feDisplacementMap` + `filter: url()` | ✅npm | [npm](https://www.npmjs.com/package/@tinymomentum/liquid-glass-react) |
| **CodePen · bassohr「CSS Glass effects」** | 单页片段 | 未核实 | `.liquid-glass::after { backdrop-filter: blur(0px); filter: url(#liquid-glass); }` | ✅零构建 | [CodePen](https://codepen.io/bassohr/pen/XJXraQp) |
| **CodePen · iamryanyu「Liquid Glass Menu」** | 单页片段 | 未核实 | `.liquid-glass--bend { backdrop-filter: blur(3px); filter: url(#glass-blur); }` + GSAP | ✅零构建 | [CodePen](https://codepen.io/iamryanyu/pen/gbpzgqX) |

### C 组：零构建的参考实现 / 教程 / 片段（不是库，但可直接抄）

| 名称 | 类型 | 许可证 | 技术手段 | 是否开箱即用 | 链接 |
|---|---|---|---|---|---|
| **kube.io · Liquid Glass in the Browser** | 技术长文 + 完整代码 | 未核实 | Canvas 算折射向量场 → `feImage` + `feDisplacementMap`（R→X, G→Y）→ `backdrop-filter: url(#liquidGlassFilterId)`；明确写「只有 Chrome 支持」 | ✅零构建 | [文章](https://kube.io/blog/liquid-glass-css-svg/) |
| **Jhey Tompkins · glass displacement** | 交互 Demo（本技术路线公认起源之一） | 未核实 | SVG 位移图 + `backdrop-filter: url()`；作者原文：「`backdrop-filter: url()` currently only works in Chromium and not Gecko/Webkit」 | ✅零构建 | [Demo](https://jhey.dev/demos/2025/liquid-glass/index.html) |
| **WebTricks · Liquid glass card** | 纯 CSS + inline SVG 片段 | 未核实 | `feTurbulence` + `feGaussianBlur` + `feDisplacementMap`，`@supports (backdrop-filter: url('#lg-refract'))` 包裹 | ✅零构建 | [片段](https://webtricks.dev/snippets/liquid-glass-card) |
| **CodePen · rebane2001「CSS/SVG Liquid Glass effect」** | 单页 Demo | 未核实 | `feImage` 内联 SVG data-URI 位移图 + 3 路 `feDisplacementMap`（scale -148/-150/-152）→ `feColorMatrix` 分通道 → `feBlend screen`；`backdrop-filter: url(#displacementFilter4)` | ✅零构建 | [CodePen](https://codepen.io/rebane2001/pen/OPVQXMv) |
| **CodePen · devyatov「SVG Backdrop Refraction」** | 单页 Demo | 未核实 | `feTurbulence` + `feDisplacementMap` + `feGaussianBlur` → `backdrop-filter: url(#refract)`；负 inset 做 overscan；UA 探测代替 `@supports`（因 Safari 会「假阳性」） | ✅零构建 | [CodePen](https://codepen.io/devyatov/pen/emgxvLm) |
| **CodePen · mr-tipton「SVG Liquid Glass」** | 单页 Demo | 未核实 | Canvas 生成位移图 PNG → `feDisplacementMap` → 因 Safari 不支持而用 `filter: url()` 作用于场景克隆；每帧换 filter id 绕开 Safari 缓存 | ✅零构建 | [CodePen](https://codepen.io/mr-tipton/pen/YPqGgxa) |
| **nachiket0310/glass-ui** | 静态文章 + 600 行 vanilla 引擎 | **无 LICENSE 文件** | SDF 圆角矩形透镜图 → `feImage` + `feDisplacementMap` + 3 路色散；明说 `backdrop-filter: url()` 是 Chromium-only，可移植做法是折射克隆 | ✅零构建 | [GitHub](https://github.com/nachiket0310/glass-ui) · [Live](https://nachiket0310.github.io/glass-ui/) |
| **vantezzen/cupertinocn** | shadcn 组件 + 长文 | **无 LICENSE 文件** | 关键洞察：**Chromium 的 backdrop 路径读不到 `feImage` 的位图**，必须改用 `feGaussianBlur` + `feConvolveMatrix`(Sobel) 在 filter 内部**自生成**圆角矩形梯度图 | ⚠️shadcn | [GitHub](https://github.com/vantezzen/cupertinocn) · [文章](https://read.vantezzen.io/liquid-glass) |
| **carolhsiaoo/awesome-liquid-glass** | 资源清单 | CC0-1.0 | 收罗 Liquid Glass 相关实现/设计资源 | ✅零构建 | [GitHub](https://github.com/carolhsiaoo/awesome-liquid-glass) |
| **Surdeddd/liquidglassjs · competitive-landscape.md** | 竞品综述文档 | MIT | 系统梳理了 5 种 backdrop 采样路线的取舍（本报告用作交叉校验来源，其数字未直接采信） | ✅零构建 | [文档](https://github.com/Surdeddd/liquidglassjs/blob/main/docs/research/competitive-landscape.md) |

### D 组：相邻但**不属于**本路线（列出以免误选）

| 名称 | 实际技术 | 为什么不属本路线 | 链接 |
|---|---|---|---|
| **PallavAg/liquid-glass-web-react** | 运行时算 PNG 位移图 → **内容自身** `filter: url()` | 折射自己的子节点，不是 live backdrop；换来 Safari/FF 可用 | [GitHub](https://github.com/PallavAg/liquid-glass-web-react) |
| **tomagranate/liquid-glass** | `filter: url(#glass)` 作用于背景副本 | 同上，全引擎可用 | [GitHub](https://github.com/tomagranate/liquid-glass) |
| **huozhi/vaso** | shuding 的 React 移植，`filter: url()` | 同上 | [GitHub](https://github.com/huozhi/vaso) |
| **aberhamm/liquid-glass-react** | 磨砂为默认，`displacement` 才 opt-in 走 backdrop | 主路径不是 backdrop 折射 | [GitHub](https://github.com/aberhamm/liquid-glass-react) |
| **Specy/liquid-glass** / `@specy/liquid-glass-react` | Three.js 物理材质 IOR + html2canvas 截图 | WebGL + 静态截图 | [GitHub](https://github.com/Specy/liquid-glass) |
| **naughtyduk/liquidGL** / `liquid-gl` | WebGL 着色器 + html2canvas 快照 | 同上 | [GitHub](https://github.com/naughtyduk/liquidGL) |
| **ybouane/liquidglass** | WebGL + html-to-image 栅格化 | 同上 | [GitHub](https://github.com/ybouane/liquidglass) |
| **AndrewPrifer/liquid-dom** / `@liquid-dom/*` | **WebGPU** + HTML-in-Canvas（需 Chrome flag） | 完全不同的渲染管线 | [GitHub](https://github.com/AndrewPrifer/liquid-dom) · [Demo](https://liquid-dom-showcase.vercel.app) |
| **iyinchao/liquid-glass-studio** | WebGL2/WebGPU 双后端，渲染自带背景 | 不折射你的 DOM | [GitHub](https://github.com/iyinchao/liquid-glass-studio) |
| **jeantimex/glass-effect-webgpu** | WebGPU(WGSL) + HTML-in-Canvas | 同上，需 flag | [GitHub](https://github.com/jeantimex/glass-effect-webgpu) |
| **dashersw/liquid-glass-js** | WebGL2 + html2canvas | 截图式 | [GitHub](https://github.com/dashersw/liquid-glass-js) |
| **simple-liquid-glass** | SVG 位移为主，iOS 走 WebGL 折射 | 引擎分派复杂，非纯粹 A 组 | [npm](https://www.npmjs.com/package/simple-liquid-glass) · [Demo](https://simple-liquid-glass.vercel.app/) |
| **@callstack/liquid-glass** | React Native（原生 iOS API） | 非 Web | [npm](https://www.npmjs.com/package/@callstack/liquid-glass) |
| **expo-glass-effect / expo-liquid-glass-view** | React Native / Expo | 非 Web | [npm](https://www.npmjs.com/package/expo-glass-effect) |
| **tauri-plugin-liquid-glass-api** | Tauri 桌面原生 | 非 Web | [npm](https://www.npmjs.com/package/tauri-plugin-liquid-glass-api) |
| **react-glass-ui** / **react-distortion** / **tw-glass** / **@its-thepoe/aave-glass** | 通用扭曲/噪点/工具类 | 非液态玻璃专用 | [react-glass-ui](https://www.npmjs.com/package/react-glass-ui) · [react-distortion](https://www.npmjs.com/package/react-distortion) |

---

## 2. A 组条目详述

### 2.1 deepika-builds/liquid-glass —— 零构建首推

- **仓库**：https://github.com/deepika-builds/liquid-glass
- **作者**：deepika-builds
- **许可证**：MIT（GitHub 侧边栏 `href="#MIT-1-ov-file"`）
- **最后提交**：2026-07-09（`commits.atom`）
- **Star**：270
- **技术手段**：Canvas 2D 生成位移图 → data URI → `feImage` → 三路 `feDisplacementMap`（每路用 `feColorMatrix` 隔出单通道，`feBlend mode="screen"` 合回，做边缘色散）→ 以 `backdrop-filter: url(#id) …` 应用在元素上，真实 DOM 内容参与折射（文字仍可选中）。**纯前端、无后端、无构建步骤，单文件、零依赖。**
- **可直接 npm 安装即用**：无 npm 包；直接复制单文件即可（比 npm 更省事）。
- **浏览器支持**：Chromium（Chrome/Edge/Arc/Brave）有真实折射；Safari/Firefox 自动退化为磨砂模糊。作者明确警告「折射是 Chromium-only，永远不要让折射承载语义信息」。
- **已知坑（作者亲述，很有价值）**：`color-interpolation-filters="sRGB"` 是**强制**的——SVG filter 默认 linearRGB，会把中灰重新映射，导致整个元素出现恒定幽灵位移；托管 `<svg>` 必须是 `width:0;height:0`，不能是 `display:none`；位移图生成是 O(w×h)，**单个元素每边不要超过约 800px**。
- **在线 demo**：仓库 README 未给独立 demo 链接（未核实）。
- **参考参数**：默认 `scale: -112`（负值 = 放大凸起），`chroma: 6`，`border: 0.07`，`mapBlur: 12`，`blur: 3`，`saturate: 1.5`，`fallbackBlur: 16`。

### 2.2 shuding/liquid-glass —— A 组的参考实现

- **仓库**：https://github.com/shuding/liquid-glass
- **作者**：shuding（Vercel）
- **许可证**：MIT
- **最后提交**：2026-03-26
- **Star**：1196（另有底层库 [shuding/svg-shaders](https://github.com/shuding/svg-shaders) 195★，MIT，最后提交 2024-11-03）
- **技术手段**：inline `<svg>` 定义 filter，通过 `backdrop-filter` 引用。抓取 `liquid-glass.js` 第 70 行原文确认：
  ```js
  backdrop-filter: url(#${this.id}_filter) blur(0.25px) contrast(1.2) brightness(1.05) saturate(1.1);
  ```
  元素带 `overflow:hidden; border-radius:150px; box-shadow: 0 4px 8px …, 0 -10px 25px inset …`，可拖拽。
- **可直接使用**：README 原话——「Simply paste `liquid-glass.js` into any website console」。**零构建**，无 npm 包。
- **浏览器支持**：Chromium 有折射；Gecko/WebKit 无。
- **在线 demo**：https://jhey.dev/demos/2025/liquid-glass/index.html （Jhey Tompkins 的同路线 demo，非 shuding 仓库自带）

### 2.3 rizzytoday/liquid-glass —— 「Copy one file」

- **仓库**：https://github.com/rizzytoday/liquid-glass （`rizroze/liquid-glass` 会 301 跳转到这里）
- **许可证**：MIT
- **Star**：21
- **最后提交**：未核实（`commits.atom` 未取到有效值）
- **技术手段**：Canvas 2D 生成位移图（红/蓝渐变编码 X/Y）→ SVG `feDisplacementMap` → 三路 RGB 不同 scale 做色散 → `backdrop-filter: url(#svg-filter)`。
- **可直接使用**：复制 `core/liquid-glass.js` 一个文件即可；另有 `react/use-liquid-glass.ts` hook。零依赖。
- **浏览器支持**：Chrome/Edge/Arc/Brave 全效果；Safari/Firefox 自动退化为 `blur(12px)`。
- **文档里几条硬核经验（对自研极有价值）**：
  1. **不要用 SVG-in-SVG 做位移图**：`feImage` 会把 SVG data URI 当图片渲染，`mix-blend-mode` 与 `filter: blur()` 会被忽略，中心无法中和，整块变成乱扭曲。**改用 Canvas 2D**（`globalCompositeOperation='difference'`、`ctx.filter='blur()'` 是原生 API，永远生效）。
  2. **filter region 必须扩大**：默认只比元素大 10%；`scale: -180` 时边缘像素可位移 90px，超出区域取样会得到透明，折射直接消失。库会根据 `scale` 自动算区域。
  3. **SVG 必须同文档**（Shadow DOM 内无效）；**`<svg>` 不能 `display:none`**（用 `width:0;height:0`）；**filter id 必须每实例唯一**；父级 `opacity < 1` 会创建层叠上下文干扰效果。
- **在线 demo**：仓库 README 未给独立链接（未核实）。

### 2.4 eirasmx/webglass —— 一行 `<script>` 可用

- **仓库**：https://github.com/eirasmx/webglass
- **许可证**：MIT
- **Star**：2
- **最后提交**：2026-09-21
- **技术手段**：Snell–Descartes 折射 + SDF 精确边框 + 镜面边缘光照，**全部由 CSS `backdrop-filter` 与 SVG 渲染，运行时无 canvas、无依赖**。
- **可直接使用**：`<script src="webglass.js"></script>` + 一份 CSS 变量（`--wg-render: true; --wg-refraction: 1.45; --wg-bezel: 0.28; --wg-light-angle: -55`），任意 `class="glass"` 元素自动生效。**零构建。**
- **浏览器支持**：需要 `backdrop-filter` 与 SVG `feDisplacementMap`；Safari 需 `-webkit-backdrop-filter`，WebGlass 会自动加上。
- **在线 demo**：仓库 README 提到 `button.html` / `card.html` / `shapes.html` / `specular-presets.html` / `navbar.html` 五个示例（本地打开），另有 Getting Started / Tokens / Shapes / Specular / JS API 五份指南。

### 2.5 LeonardSEO/liquid-glass-react —— 唯一需要预生成资源的 A 组条目

- **仓库**：https://github.com/LeonardSEO/liquid-glass-react
- **许可证**：MIT
- **Star**：8
- **最后提交**：2026-10-12
- **技术手段**：`scripts/generate-displacement-map.py` 逐像素计算圆角矩形边框的有符号距离与法线，把「离边缘多远」和「边缘朝哪」编码进 R/G 通道，产出 2–5 KB PNG（示例 `public/liquid-lens-map.png` 700×64 / radius 32），由 `<feImage>` 载入，`feDisplacementMap` 以 `scale=-42`（**必须为负**才是放大镜/凸起效果）应用，`chromaticAberration` 开关控制是否加三遍色散。CSS：`backdrop-filter: blur(5px) url(#liquid-lens) saturate(180%) brightness(1.08);`
- **可直接使用**：⚠️ **需要跑一次 Python 脚本**生成位移图；组件与 CSS 本身可直接复制进 Next.js/React 项目。无需 WebGL、无需 html2canvas、无逐帧 JS。
- **浏览器支持**：Chromium 全效果；Safari/Firefox 因为没有 `url()` 支持，会命中**写在前面**的那条纯 `blur() saturate()` 声明（作者说明这是刻意的渐进增强，不需要 `@supports`）。
- **通用经验**：作者强调「正 scale 产生鱼眼/收缩，负 scale 产生放大镜——后者才是 Apple Liquid Glass 的样子」。
- **在线 demo**：仓库内有 `examples/LiquidGlassPill.tsx`（浮动导航胶囊）；独立在线 demo 未核实。

### 2.6 nikdelvin/liquid-glass —— 纯 CSS + SVG 的 Astro 组件

- **仓库**：https://github.com/nikdelvin/liquid-glass
- **许可证**：MIT
- **Star**：111
- **最后提交**：2025-12-24
- **技术手段**：纯 CSS + SVG filters（`feDisplacementMap`、`feGaussianBlur`、`feColorMatrix`），`backdrop-filter` 承载；提供 `LiquidGlass` 容器、`LiquidText`、`LiquidButton`。
- **可直接使用**：⚠️ 以 Astro + Tailwind 组件形式提供；纯 CSS 部分可抽出。作者声称「Safari 在 `backdrop-filter: url()` 不支持时会自动退回玻璃拟态」，并提供 `noMorph` 开关关闭该回退。
- **参数**：`depth`(10) / `strength`(100) / `blur`(0) / `chromaticAberration`(0) / `color` / `background` / `freeze` / `button` / `inline`。
- **在线 demo**：未核实（README 未列出独立 demo URL）。

### 2.7 amarnath3003/quickLiquid（npm `quick-liquid`）

- **仓库**：https://github.com/amarnath3003/quickLiquid ｜ **npm**：https://www.npmjs.com/package/quick-liquid
- **许可证**：MIT ｜ **Star**：245 ｜ **最后提交**：2026-09-13
- **npm 数据**：最新版 **0.1.2**，发布于 2026-09-13，解包体积 **512 KB**，**0 运行时依赖**，**周下载 894**
- **技术手段**（tarball 源码 grep 实证）：`chunk-*.mjs` 里先用一个 1×1 的探针元素 `backdrop-filter:url(#__ql_probe__)` 做特性探测，再拼装 `<feImage href="${map.url}" preserveAspectRatio="none" …/>` + 多路 `feDisplacementMap`（`xChannelSelector="R" yChannelSelector="G"`）成 filter；位移图由 canvas 生成（`new ImageData(raster.data, …)`）；另有 `feTurbulence` 用于噪点层。
- **可直接使用**：✅ `npm i quick-liquid`，或经 esm.sh 直接 ESM 引入。README 明确「Chromium 得到完整 SVG backdrop 折射，其它引擎保留磨砂、着色、阴影与光照层」。
- **在线 demo**：未核实。

### 2.8 DevSam7t3/liquid-glass（npm `@avenra/liquid-glass`）

- **仓库**：https://github.com/DevSam7t3/liquid-glass ｜ **npm**：https://www.npmjs.com/package/@avenra/liquid-glass
- **文档**：https://docs.avenra.online/docs/liquid-glass/components
- **许可证**：MIT ｜ **Star**：6 ｜ **最后提交**：2026-08-11
- **npm 数据**：最新版 **1.2.0**，发布于 2026-06-14，解包体积 **1008 KB**，**0 依赖**，**周下载 2696**
- **技术手段**（tarball 实证）：`svgEl('feDisplacementMap', { in:'blurred', in2:'displacement_map', scale, xChannelSelector:'R', yChannelSelector:'G' })` + `svgEl('feImage', …)`；位移图与高光图由 `canvas.getContext('2d').putImageData(...).toDataURL()` 在**运行时**生成（无需预生成资源）。特性探测为：
  ```js
  t.style.backdropFilter = 'url(#test)';
  _supported = !!window.chrome && t.style.backdropFilter.includes('url');
  ```
- **可直接使用**：✅ `npm i @avenra/liquid-glass` + `import '@avenra/liquid-glass/styles'`，提供 `createLiquidButton` / `createLiquidSwitch` / `createLiquidSlider`；同时以 shadcn registry 分发（`@avenra` 命名空间）。
- **浏览器支持**（官方表格）：Chrome 90+ / Edge 90+ / Arc / Brave / Opera = 完整折射；Firefox、Safari = `backdrop-filter: blur()` 回退。
- **参数**：`bezelWidth`(20) / `glassThickness`(80) / `refractiveIndex`(1.5) / `profile`(`convexSquircle`|`convexCircle`|`concave`) / `blur`(0.5) / `saturation`(1.3) / `specularSlope`(0.8) / `filterMode`(`screen`|`composite`)。
- **导出低阶 API**：`buildMaps`、`createFilterSVG`、`injectImages`、`setScale`、`nextFilterId`、`supportsBackdropFilter`。

### 2.9 samasante/liquid-glass（npm `@samasante/liquid-glass`）

- **仓库**：https://github.com/samasante/liquid-glass ｜ **npm**：https://www.npmjs.com/package/@samasante/liquid-glass ｜ **Demo**：https://glass.samasante.com
- **许可证**：MIT ｜ **Star**：637 ｜ **最后提交**：2026-06-23
- **npm 数据**：最新版 **0.1.1**，2026-06-23，解包 **408 KB**，0 依赖，**周下载 10317**（本路线里除 rdev 之外下载量最高的）
- **技术手段**（tarball grep 同时命中 `bf_url`、`filter_url`、`feImage`、`canvas`、`webgl`）：三档渲染——① Chromium 走 `backdrop-filter: url()`；② Safari/Firefox 走 **live-DOM 包裹 / 反向定位副本 + `filter: url()`**，从而在三引擎都有真实折射；③ 视频/Canvas 走 WebGL。位移图运行时生成。
- **可直接使用**：✅ `npm i @samasante/liquid-glass`，headless React，约 20 个光学参数（strength / depth / curvature / dispersion / bend / sheen×4 / glow×3 / frost / splay），60fps 命令式更新。
- **浏览器支持**：作者自述是本路线里**唯一做到 Safari + Firefox 真实折射**的 SVG 方案，代价是**开发者必须手动选模式**（包裹 children / 折射副本 / 媒体走 WebGL），不存在「一个开关搞定任意背景」的档位——因为 `backdrop-filter: url()` 的物理限制不允许。
- **已知限制**：Safari 被强制 1× filter 分辨率；Safari 下的 video 需走 WebGL 路径。

### 2.10 sohumsuthar/liquid-glass（npm `@sohumsuthar/liquid-glass`）

- **仓库**：https://github.com/sohumsuthar/liquid-glass ｜ **npm**：https://www.npmjs.com/package/@sohumsuthar/liquid-glass
- **许可证**：MIT ｜ **Star**：2 ｜ **最后提交**：2026-08-28
- **npm 数据**：最新版 **3.1.0**，2026-08-28，解包 **131 KB**，0 依赖，**周下载 259**
- **技术手段**：对 **macOS 26 控制中心**做标定而非目测——测量传递曲线、光线追踪 SVG 折射（Snell 定律过凸超椭圆板）、按真实冕牌玻璃折射率做色散。`scripts/generate-displacement-map.mjs` 用共享的 `lib/glass-optics.mjs`（精确圆角矩形 SDF 定方向 + 光线追踪 LUT 定幅度）渲染 512×512 圆角矩形的向量场 PNG。
  filter 图：三路 `feDisplacementMap`（逐通道不同 scale）→ `feColorMatrix` 通道隔离 → 两次 `feBlend mode="screen"` 合回。
  应用：`backdrop-filter: blur(2px) saturate(180%) brightness(1.06) contrast(1.04) var(--lg-refract);`，`--lg-refract` 默认 `url(#lg-refract-sm)`。
- **可直接使用**：⚠️ **必须重新生成位移图**（`npm run generate-displacement-map`），且 **PNG 必须以 base64 内联进 SVG filter**——作者实测「`feImage` 在零尺寸 SVG 中引用外部 URL，某些浏览器会静默失败」。
- **浏览器支持**：明确写 **Chrome-only**。Safari 通过 `-webkit-backdrop-filter` 别名命中纯模糊声明回退；**Firefox 从没实现这个别名**，所以库专门用 `@supports (-moz-appearance: none)` 块给 Firefox 单独一条纯模糊声明——否则 Firefox 只会解析到含 `url()` 的那条，把滤镜整个丢掉。作者注：「截至 2026 年中，WebKit 有 `backdrop-filter: url()` 的补丁在途；Firefox 无任何信号。」
- **组件**：`LiquidGlass`（macro / variant clear|regular / dimmed / interactive / lens / mobileFlat）、`LiquidGlassFilter`、`ParticleBackground`、`FPSGuard`（持续低帧率自动剥离玻璃，7 天后重测）、`GlassToggle`。
- **静态 filter 的物理精确 scale**：`2.008 × 0.049 ≈ 0.1`（作者说明默认值已从 0.45 改为 0.1）。

### 2.11 liquefy-ui/liquefy-ui（npm `@liquefy-ui/core`）

- **仓库**：https://github.com/liquefy-ui/liquefy-ui ｜ **npm**：https://www.npmjs.com/package/@liquefy-ui/core ｜ **站点**：https://liquefy-ui.com
- **许可证**：MIT ｜ **Star**：6 ｜ **最后提交**：2026-10-14
- **npm 数据**：`@liquefy-ui/core` 最新版 **1.1.0**，2026-10-06，**周下载 199**；`@liquefy-ui/react` 最新版 **1.2.0**，2026-10-14，**周下载 92**
- **技术手段**：**WebGL 着色器烘焙**圆角矩形透镜位移图，然后把这张图作为 SVG `feDisplacementMap` 的输入，整体塞进 `backdrop-filter`（逐通道色散）。README：「Chromium 完整渲染；WebKit 与 Gecko 优雅回退到模糊 CSS 材质。」
- **可直接使用**：✅ npm；同时提供 shadcn registry（`npx shadcn@latest add @liquefy-ui/liquid-button`，该命名空间已在 shadcn 官方 registry 目录里，无需改 `components.json`）与 MCP server（`claude mcp add liquefy-ui -- npx -y @liquefy-ui/mcp`）。
- **注意**：`transform` 与 `backdrop-filter` 由 jelly 弹簧每帧内联写入，**不能通过 `styles` 覆盖**，开发构建会告警——要自定义请包一层 wrapper。

### 2.12 leefanv/liqui-design（npm `@liqui-design/glass`）

- **仓库**：https://github.com/leefanv/liqui-design ｜ **npm**：https://www.npmjs.com/package/@liqui-design/glass ｜ **站点**：https://liqui.design/
- **许可证**：MIT ｜ **Star**：167 ｜ **最后提交**：2026-10-14
- **npm 数据**：最新版 **0.5.0**，2026-10-14，解包 **52 KB**，0 依赖，**周下载 578**
- **技术手段**：canvas 生成位移图 + SVG filter；**只有折射内核留在 npm 包**（`@liqui-design/glass` = SVG filter registry + 位移图生成器 + 浏览器回退），组件源码通过 shadcn CLI 落进你的仓库成为你自己的代码。
- **可直接使用**：⚠️ `npx shadcn@latest add https://liqui.design/r/button.json`（或先在 `components.json` 注册 `@liqui-design` 命名空间）。要求 React 18/19 + Tailwind CSS v4。
- **浏览器支持**：官方表格——Chromium ✅ 完整折射；Safari ❌ **「引用 SVG filter 时会整条丢弃 `backdrop-filter`」，指向 WebKit bug 245510，并称实现已在 review 中**；Firefox ❌ 同。
- **重要产品洞察**：作者指出「玻璃要折射它背后的东西，纯色背景没什么可折射，看起来就是个灰盒子」——**必须放在渐变或图片上**。

### 2.13 websiteglass.com（website-glass）

- **站点**：https://websiteglass.com/docs ｜ **组件页**：https://websiteglass.com/docs/components/glass
- **许可证 / Star / 仓库**：未核实（未找到对应 GitHub 仓库或 npm 包；也没有在 npm registry 搜到 `website-glass`）
- **技术手段**：元素上的 `<canvas>` 生成位移图（R/G 通道编码每像素 X/Y 弯折量），中段平坦、边缘按圆角矩形轮廓急剧爬升，可选 `dome` 项做中心放大；该图喂给 SVG `feDisplacementMap`，**作为元素的 `backdrop-filter` 应用**——所以镜头下方的文字保持可选中。再叠一层磨砂模糊、着色、光泽渐变与边缘阴影。
- **可直接使用**：⚠️ shadcn registry（源码进你的项目），声称「22 个组件、zero runtime dependencies」。组件含 `glass-button` / `glass-switch` / `glass-slider` / `glass-tabs` / `glass-dock` / `glass-dialog` / `glass-command` 等。
- **浏览器支持**：官方明确「真实折射需要 `backdrop-filter: url()`，目前只有 Chromium 会执行；Safari 与 Firefox 自动退回磨砂模糊」。`GlassSurface`（纯磨砂面板）在所有浏览器渲染一致。
- **API**：`Glass`（折射容器）/ `GlassLens`（固定尺寸浮动透镜）/ `GlassSurface`（不折射的磨砂面板）；props 有 `strength`(0.5) / `blur`(4) / `tint` / `dome`(0) / `radius`(24)。

### 2.14 tomacco/amazing-glass

- **仓库**：https://github.com/tomacco/amazing-glass ｜ **原理页**：https://tomacco.github.io/amazing-glass/how/
- **许可证**：MIT ｜ **Star**：36 ｜ **最后提交**：2026-10-12
- **技术手段**：每像素位移图（红=横向、绿=纵向、灰=不动；中段平坦、边缘陡峭）→ 每通道不同强度跑一遍 `feDisplacementMap`（边缘彩虹）→ `feColorMatrix` + `feComponentTransfer` 调饱和与对比 → CSS `background-color` + 高光图收尾；`border-radius` 裁成胶囊。尺寸变化时**只重算位移图与高光图**。
- **可直接使用**：Web components（HTML / React 通用）；README 表格显示 `Backdrop()` 的 Chrome 路径为 "Full (SVG filter)"，其余引擎走 "Full (CPU)"——**即 Chromium 之外也能有折射，但走 CPU 合成而非 SVG filter**。
- **接口示例**：`Backdrop({ backdrop: myCanvas, merge: 46 })`（把自带背景 canvas 交给它折射，而非页面元素）。
- **在线 demo**：https://tomacco.github.io/amazing-glass/how/（带逐步原理演示）

### 2.15 quentin-r37/liquid-svelte

- **仓库**：https://github.com/quentin-r37/liquid-svelte
- **许可证**：MIT ｜ **Star**：2 ｜ **最后提交**：2026-08-08
- **npm 包**：README 写 `npm install liquid-svelte`，但 `registry.npmjs.org/liquid-svelte` 返回 **404**（本次抓取时**尚未发布或已下架**）
- **技术手段**：轮廓的有符号距离场 + 跨可配置 bezel 的完整矢量 Snell 折射，逐实例 SVG displacement filter 经 `backdrop-filter: url(#…)` 应用。`displacement` 默认 = bezel × 4。色散是 3 遍链（`chromaticAberration` 0 可关闭）。几何量（宽高/半径/bezel/profile/resolution）触发位移纹理重算并做 LRU 量化缓存；光学量（displacement/blur/saturation/chromaticAberration/specularIntensity）是活的 SVG filter 属性，**60fps 可动画且完全不碰 canvas**。
- **浏览器支持**：官方三档——`full`（Chromium：SVG 折射 + 色散 + 镜面边缘）、`degraded`（纯 `backdrop-filter: blur() saturate()`，也是 SSR 档，保证服务端与客户端标记一致）、`flat`（完全不滤镜，用更厚的着色保证可读性）。`mode` prop 可逐实例强制。作者特别指出「**Firefox 和 Safari 会通过 `CSS.supports` 声称支持，然后什么都不画**，而且没有任何 Web API 能读回合成后的像素来验证——所以只能做引擎探测」。
- **组件**：`LiquidGlass` / `LiquidButton` / `LiquidSwitch` / `LiquidSlider` / `LiquidTabs` / `LiquidMenu` / `LiquidSearchField` / `LiquidToolbar` / `LiquidNavBar` / `LiquidScrollEdge` / `LiquidCard` / `LiquidPopover` / `LiquidDialog` / `LiquidLens`。
- **已知坑**：**有 transform 的祖先会杀死折射**（Chromium bug）；祖先带 `filter`/`clip-path`/`mix-blend-mode` 会成为 backdrop root，玻璃看不穿。

### 2.16 IVoyt/liqvued（npm `liqvued`）

- **仓库**：https://github.com/IVoyt/liqvued ｜ **npm**：https://www.npmjs.com/package/liqvued
- **许可证**：MIT ｜ **Star**：1 ｜ **最后提交**：2026-07-26
- **npm 数据**：最新版 **0.2.1**，2026-07-26，**周下载 6**
- **技术手段**（tarball 命中 `feDisplacementMap` + `feImage` + `canvas_map`）：Canvas API 逐像素生成 RGBA PNG 位移图（红/绿编码 X/Y 位移向量），注入 SVG `<filter>`，通过 `backdrop-filter` 结合 CSS blur 应用；另生成一张高光图用 `feBlend` 合成。
- **可直接使用**：✅ Vue 3 组件。`<Liqvued :radius="32" :bezel="22" :thickness="42" :refraction="1" :blur="0.4" surface="convex">`
- **surface 类型**：`convex` / `concave` / `lip` / `bowl` / `bevel` / `saddle` / `ripple` / `noise` / `asymmetric`（本路线里 surface 预设最丰富的之一）。
- **浏览器支持**：Chrome/Edge/Opera ✅ 完整；Safari/Firefox ❌ 自动 `backdrop-filter: blur(12px)`（`CSS.supports()` + UA 双判定），且**回退模式下会完全跳过 SVG filter 生成**，不浪费 CPU/GPU。

### 2.17 @surdeddd/liquidglass

- **npm**：https://www.npmjs.com/package/@surdeddd/liquidglass ｜ **仓库**：https://github.com/Surdeddd/liquidglassjs
- **许可证**：MIT ｜ **Star**（仓库）：2 ｜ **最后提交**：2026-10-02
- **npm 数据**：最新版 **0.12.0**，2026-10-02，**周下载 161**（同版本还声明了 `@surdeddd/liquidglass-{core,element,react,vue,svelte}`，但这四个包名在 registry 中 **404**，未核实是否已发布）
- **技术手段**（tarball 命中 `bf_url_js` + `feDisplacementMap` + `feImage` + `canvas_map` + `webgl`）：五后端分层——
  - `css-svg`：`backdrop-filter` + 位移图（Chromium，live DOM）
  - `svg-content`：反向定位的实时副本（Safari + Firefox，live DOM）
  - `webgl-scene`：自有场景上的完整 GPU 光学
  - `webgl-overlay`：单张共享 canvas + 页面快照（支持 metaball 融合，一组最多 8 个透镜）
  - `css-fallback`：模糊 + 着色（全引擎）
- **可直接使用**：✅ `npm i @surdeddd/liquidglass`，框架无关引擎 `attach()` 零依赖；或 `/element`（Web Component）、`/react`、`/vue`（含 `v-liquid-glass` 指令）、`/svelte`（action）。React 18/19、Vue ^3.4、Svelte 4/5。
- **浏览器支持**：Chromium 76+ 起可用模糊回退，`css-svg` 档额外需要 `backdrop-filter: url()`；Safari 用 `CSS.supports('filter','url(#lg)')` 做特性探测而非版本门控；**Firefox 从不解析到 `css-svg` 档**。
- **注意**：引擎通过内联样式接管元素的 `backdrop-filter` / `background` / `border-radius` / `box-shadow` / `clip-path`（`svg-content` 档还接管 `isolation` 与 `position`）；挂载时快照你的内联值，`destroy()` 时还原。
- **同仓库文档**：[competitive-landscape.md](https://github.com/Surdeddd/liquidglassjs/blob/main/docs/research/competitive-landscape.md) 是本领域目前最系统的竞品综述（本报告用它做交叉校验，但其内数字未直接采信）。

### 2.18 Amir-Abushanab/liquid-glass-js（npm `@liquidglassjs/core`）

- **仓库**：https://github.com/Amir-Abushanab/liquid-glass-js ｜ **npm**：https://www.npmjs.com/package/@liquidglassjs/core
- **许可证**：MIT ｜ **Star**：5 ｜ **最后提交**：2026-10-14
- **npm 数据**：最新版 **0.6.1**，2026-10-14，解包 **663 KB**，0 依赖，**周下载 513**；`@liquidglassjs/element` 最新版 0.6.1，**周下载 13**
- **技术手段**（tarball 同时命中 `bf_url` 与 `filter_url`）：`mountGlass(root, opts)` 自动选路——
  1. 有 `refract` 元素 → **对 live DOM 施加 SVG filter**（主路径，全引擎）
  2. `source`(canvas/video/img) + WebGL2 → WebGL（懒加载）
  3. `behind`（真实页面内容）→ Firefox 上把 surface 背景换成该元素的 `-moz-element()`（**实时图像，非克隆非快照**）再折射；Chromium 走第 4 条；WebKit 保持磨砂
  4. `backdrop`（CSS 背景）→ 在视口锁定的克隆上跑 SVG filter
  5. 兜底 → 磨砂 `backdrop-filter`
- **可直接使用**：✅ `npm i @liquidglassjs/core` + `@liquidglassjs/core/css`；另有 `@liquidglassjs/qr`（唯一依赖 `qrcode` 的包）。
- **相对本路线的定位**：主路径不是 `backdrop-filter: url()`，而是把 filter 打在内容上，从而在 Safari/Firefox 也能折射。但它**明确记录了本路线的核心事实**：「`backdrop-filter: url()` 是 Chromium-only；Safari 和 Firefox 会解析 `url(#...)` 但什么都不画（[WebKit 245510](https://bugs.webkit.org/show_bug.cgi?id=245510)）」。
- **附带能力**：`mountGlassGroup` 让多个元素共享一张位移图并用 smooth-min 融合（Apple 的水滴合并）；`mountGlassText` 把字形变成玻璃；`mountGlassShape` 作用于任意 alpha 覆盖；`supersample` 在 Chromium 上用 G× 光栅保住小字抗锯齿。
- **坑集**：仓库 `docs/GOTCHAS.md` 汇总了「SVG filter 遇上 live DOM」的全部实测陷阱，值得一读。

### 2.19 其余 A 组 npm 包（简表）

| 包 | 版本 / 发布 | 周下载 | 解包体积 | 依赖 | 技术签名（tarball grep） |
|---|---|---|---|---|---|
| `react-liquid-glass-svg`（[GH](https://github.com/yurkagon/react-liquid-glass-svg)） | 1.0.5 / 2026-06-19 | 373 | 2938 KB | 0 | `bf_url`, `filter_url`, `feDisp`, `feTurb`, `webgl` |
| `liquid-glass-component`（[GH](https://github.com/exist08/liquid-glass-component)） | 1.1.4 / 2026-05-21 | 25 | 43 KB | 0 | `bf_url`, `feDisp`, `feImage`, `canvas` |
| `@goran.alkovic/liquid-glass`（[GH](https://github.com/goranalkovic/liquid-glass)） | 1.2.0 / 2026-09-17 | 43 | 411 KB | 0 | `bf_url`, `feDisp`, `feImage`, `canvas` |
| `@kennejunior/liquidglass`（[GH](https://github.com/KenneJunior/liquidglass)） | 1.0.5 / 2026-10-01 | 36 | 323 KB | **10** | `bf_url`, `filter_url`, `feDisp`, `feImage` |
| `@ozcanyldzhn/liquid-glass-js`（[GH](https://github.com/ozcanyldzhn/liquid-glass.js)） | 1.0.2 / 2026-08-31 | 22 | **7193 KB** | 1 | `bf_url`, `feDisp`, `feImage`, `canvas`, `webgl` |
| `@ferdintel/liquidcss`（[GH](https://github.com/ferdintel/liquidcss)） | 0.0.2 / 2026-09-10 | 5 | 33 KB | 2 | `bf_url`, `filter_url`, `feDisp`, `feTurb` |
| `@dpawlikowski/liquid-glass`（[GH](https://github.com/dpawlikowski/liquid-glass)） | 0.3.0 / 2026-07-02 | 130 | 95 KB | 0 | `bf_url`, `feDisp`, `feTurb`, `webgl` |
| `liquid-glass-backdrop-react` | 0.1.3 / 2026-04-14 | 3 | 141 KB | 0 | `bf_url`, `filter_url`, `feDisp`, `feImage`, `canvas` |
| `@mizuui/liquid-glass-core` | 0.1.4 / 2026-09-30 | 26 | 16 KB | 0 | `bf_url`, `feDisp`, `feImage`, `canvas` |
| `@khoivudev/liquid-glass-react` | 1.0.13 / 2025-12-23 | 8 | 307 KB | 2 | `bf_url`, `filter_url`, `feDisp`, `feImage`, `canvas` |
| `@daviduo/liquid-glass-web` | 0.1.0 / 2026-07-24 | 2 | 34 KB | 0 | `bf_url`, `filter_url`, `feDisp`, `feImage`, `canvas` |
| `glass-refraction`（[GH](https://github.com/Z1Code/glass-refraction)） | 0.1.0 / 2026-02-10 | 120 | 63 KB | 0 | `filter_url`, `feDisp`, `feTurb` |
| `liquid-glass-js`（[GH](https://github.com/eamonliu/liquid-glass-js)） | 0.1.0 / 2026-06-10 | 196 | 286 KB | 0 | `feDisp`, `feImage` |
| `@lollipopkit/liquid-glass`（[GH](https://github.com/lollipopkit/liquid-glass)） | 0.2.1 / 2026-04-13 | 16 | 未核实 | 未核实 | `canvas_map` |
| `@longzai-intelligence-liquid-glass/svg-filter` | 0.0.1 / 2026-08-31 | 6 | 14 KB | 1 | `feDisp`, `feImage`；**UNLICENSED** |

> `@dpawlikowski/liquid-glass` 的 README 声称 Safari 16+ / Firefox 103+ 也「Full」（仅建议 `scale ≤ 18`），这与本次对其 tarball 的 grep 结果（含 `feTurbulence` 而**非** `feImage` 位图）一致——**自生成像素的 filter 原语在 backdrop 路径下可用，位图不行**，见 §4。

---

## 3. B 组条目详述

### 3.1 rdev/liquid-glass-react —— 下载量第一，但已停更

- **仓库**：https://github.com/rdev/liquid-glass-react ｜ **npm**：https://www.npmjs.com/package/liquid-glass-react
- **作者**：Max Rovensky（rdev）
- **许可证**：MIT ｜ **Star**：**6399** ｜ **创建**：2025-06-10 ｜ **最后提交**：**2025-06-13**（即发布后 3 天，之后无提交）
- **npm 数据**：最新版 **1.1.1**，发布于 **2025-06-11**，解包 **176 KB**，**0 运行时依赖**，**周下载 32552**（本路线全网第一）
- **技术手段**（源码实证，见 §0）：位移图为预置 PNG，经 `feImage` 载入；三路 `feDisplacementMap`（`xChannelSelector="R" yChannelSelector="B"`，scale 依次 `displacementScale × (1 | 1-0.05·aberration | 1-0.1·aberration)`）做色散；`feColorMatrix` 隔通道后 `feBlend mode="screen"` 合回；最后作用在 `.glass__warp` 这一层，该层同时带 `backdrop-filter: blur() saturate()`。**`isFirefox` 时直接把 `filter` 置 null。**
- **可直接使用**：✅ `npm i liquid-glass-react`，`<LiquidGlass displacementScale={64} blurAmount={0.1} saturation={130} aberrationIntensity={2} elasticity={0.35} cornerRadius={100} padding="8px 16px" onClick={...}>`。
- **浏览器支持**：README 原文——「**Safari and Firefox only partially support the effect (displacement will not be visible)**」。
- **风险提示（重要）**：作者自述这是 demo 性质；`mode` 支持 `standard | polar | prominent | shader`，其中 `shader`「最精确但最不稳定」；peer dependency 锁 React 19。**若用于生产，建议把 `@nkzw/liquid-glass`（同技术、补了 TS 与样式）或 A 组的 `quick-liquid` 作为替代。**
- **在线 demo**：README 里的演示视频托管在 GitHub raw assets（`assets/card.png` / `assets/button.png` 为静态图）。

### 3.2 lucasromerodb/liquid-glass-effect-macos

- **仓库**：https://github.com/lucasromerodb/liquid-glass-effect-macos
- **许可证**：**仓库内未找到 LICENSE 文件**（本次尝试 `main`/`master` × `LICENSE`/`LICENSE.md`/`LICENSE.txt`/`license`/`COPYING` 全部 404；GitHub 侧边栏也无许可证标识）→ **采用前必须自行联系作者**
- **Star**：826 ｜ **最后提交**：2025-06-10
- **技术手段**：`<filter id="glass-distortion">`：`feTurbulence`(fractalNoise, baseFrequency 0.01, numOctaves 1, seed 5) → `feComponentTransfer`(feFuncR gamma exponent 10 offset 0.5；feFuncG amplitude 0；feFuncB offset 0.5) → `feGaussianBlur`(3) → `feSpecularLighting`(surfaceScale 5, specularConstant 1, specularExponent 100, fePointLight -200/-200/300) → `feComposite arithmetic` → `feDisplacementMap`(scale 150, R/G)。CSS 侧：
  ```css
  .liquidGlass-effect { position:absolute; z-index:0; inset:0; backdrop-filter: blur(3px); filter: url(#glass-distortion); overflow:hidden; }
  ```
  配合 `.liquidGlass-wrapper / -tint / -shine / -text` 四层结构。
- **可直接使用**：✅ **零构建，纯 CSS + inline SVG 复制粘贴**。这是本路线里传播最广的「抄这个就行」样本，也是它 star 数高的原因。
- **浏览器支持**：作者只提供 Demo，未声明支持矩阵；因属 B 组，`filter: url()` 本身全引擎可解析，但 backdrop 采样行为在各引擎不一致。
- **在线 demo**：README 写 "Demo here"（指向仓库内页面）。

### 3.3 nkzw-tech/liquid-glass（npm `@nkzw/liquid-glass`）

- **仓库**：https://github.com/nkzw-tech/liquid-glass ｜ **npm**：https://www.npmjs.com/package/@nkzw/liquid-glass
- **许可证**：MIT ｜ **Star**：52 ｜ **最后提交**：2025-08-27
- **npm 数据**：最新版 **1.3.0**，2025-06-25，解包 **69 KB**，0 依赖，**周下载 1434**
- **技术手段**（tarball 实证）：`lib/index.js` 中 `backdropFilter: \`blur(...) saturate(...%)\`` + `filter: isFirefox ? null : \`url(#${filterId})\``——**rdev 的忠实重写**，同样带 `feImage` + 多路 `feDisplacementMap` + canvas 位移图。
- **可直接使用**：✅ npm。相对 rdev 的价值在于补了 TypeScript 类型与样式修复。
- **在线 demo**：README 指向 `https://liquid-glass.maxrove…`（截断，未核实完整 URL）。

### 3.4 WXperia/liquid-glass-vue（npm `@wxperia/liquid-glass-vue`）

- **仓库**：https://github.com/WXperia/liquid-glass-vue ｜ **npm**：https://www.npmjs.com/package/@wxperia/liquid-glass-vue
- **许可证**：**仓库内未找到 LICENSE 文件**（同上探测全部 404）→ 采用前需确认
- **Star**：290 ｜ **最后提交**：2025-06-18
- **npm 数据**：最新版 **1.0.9**，2025-06-18，解包 **172 KB**，1 依赖，**周下载 350**
- **技术手段**：rdev 的 Vue 3 移植（tarball 命中 `filter_url` + `feImage` + `feDisp` + `canvas`），另加 5 种 shader 效果类型；提供组件与指令两种用法。
- **可直接使用**：✅ npm（Vue 3 项目）。

### 3.5 borabiricik/liquid-glass（npm `@liquidglass/react`）

- **仓库**：https://github.com/borabiricik/liquid-glass ｜ **npm**：https://www.npmjs.com/package/@liquidglass/react
- **许可证**：**仓库内未找到 LICENSE 文件** → 采用前需确认
- **Star**：17 ｜ **最后提交**：2025-06-18
- **npm 数据**：最新版 **0.1.3**，2025-06-18，解包 **47 KB**，0 依赖，**周下载 1494**
- **技术手段**（tarball 实证）：`backdropFilter: \`url(#${id}_filter) blur(${blur}px) contrast(${contrast}) brightness(${brightness}) saturate(${saturation})\``——**这一条是真正的 A 组写法**（`url()` 直接写进 `backdrop-filter`），同时用 React `useId()` 生成唯一 filter id（`liquid-glass-${reactId.replace(/:/g,'-')}`），canvas 生成位移图。
- **可直接使用**：✅ npm。

### 3.6 @tinymomentum/liquid-glass-react

- **npm**：https://www.npmjs.com/package/@tinymomentum/liquid-glass-react
- **许可证**：MIT ｜ **版本**：1.0.6 / 2025-06-18 ｜ 解包 **27 KB** ｜ 0 依赖 ｜ **周下载 268**
- **仓库 / Star**：未核实（registry 未提供 repository 字段）
- **技术手段**：`feTurbulence` + `feDisplacementMap` + `filter: url()`（无位图位移图）。
- **可直接使用**：✅ npm。体积最小的 B 组选项之一。

### 3.7 零构建的 B 组 CodePen 片段

- **bassohr「CSS Glass effects — w/ Mask, Noise Pattern, SVG Filter」**：https://codepen.io/bassohr/pen/XJXraQp
  关键三行：`.liquid-glass::after { content:''; position:absolute; z-index:-1; inset:0; border-radius:inherit; backdrop-filter: blur(0px); filter: url(#liquid-glass); overflow:hidden; }`
  filter 定义：`feTurbulence`(baseFrequency 0.008, numOctaves 2, seed 92) → `feGaussianBlur`(0.02) → `feDisplacementMap`(scale 77, R/G)。页面里还并列对比了 8 种玻璃变体，并注明灵感来源（jh3y / lucasromerodb / wprod / rebane2001 的 Pen）。
- **iamryanyu「Liquid Glass Menu」**：https://codepen.io/iamryanyu/pen/gbpzgqX
  `.liquid-glass--bend { backdrop-filter: blur(3px); border-radius: var(--border-radius); filter: url(#glass-blur); inset:0; position:absolute; z-index:0; }`
  filter：`feTurbulence`(baseFrequency "0.003 0.007", numOctaves 1) → `feDisplacementMap`(scale 200, R/G)。配 GSAP + InertiaPlugin 做拖拽释放回弹。

---

## 4. 交叉验证得到的关键工程结论（自研时可直接抄）

以下均来自本次抓取到的一手源码/官方文档，而非二手转述。

1. **`backdrop-filter: url()` 是 Chromium 独占，且没有任何可靠的特性探测方法。**
   - Safari 与 Firefox 会**解析**这条声明却**什么都不画**（[WebKit bug 245510](https://bugs.webkit.org/show_bug.cgi?id=245510)）。
   - `CSS.supports('backdrop-filter','url(#f)')` 在 Safari 返回 **true**（假阳性）；`@supports (backdrop-filter: url('#lg-refract'))` 同样会误判。
   - 可靠做法是 UA/引擎探测（`!!window.chrome && style.backdropFilter.includes('url')`，见 `@avenra/liquid-glass`），或干脆靠 CSS 声明顺序（把纯 `blur()` 写在含 `url()` 的那条**前面**，让不支持的引擎落到前一条，见 `LeonardSEO/liquid-glass-react`）。
   - 另注意：**Safari 会连旁边一起写的 `blur()` 都丢掉**（整条声明作废），所以不能指望「`url()` 不支持至少还有 blur」。Firefox 更特殊——它**不支持 `-webkit-backdrop-filter` 别名**，所以 `sohumsuthar/liquid-glass` 专门用 `@supports (-moz-appearance: none)` 给 Firefox 补一条纯模糊声明。

2. **在 Chromium 的 backdrop 路径里，`feImage` 读不到位图。**（`vantezzen/cupertinocn` 的实测结论）
   - 现象：`feImage` 产出透明结果 → 位移读到 0 → 整块被 `-scale/2` 平移；外面套一层灰底后位移看起来「消失」。同一 filter 作为元素的普通 `filter` 使用时却完全正常 → 问题出在 backdrop 路径本身。
   - 因此「PNG 位移图 + `feImage`」的 A 组方案**在当前 Chrome 上可能只是在做整块斜向平移，而非真折射**。`vantezzen` 原话：如果你见过某个 Chromium-only 的液态玻璃 demo 把 PNG 位移图喂给 `backdrop-filter`，「on current Chrome it's doing the same thing」。
   - **可行的替代**：只用会在 filter 内部**自生成像素**的原语——`feGaussianBlur`（高斯模糊后的白矩形，其 0.5 等值线就是圆角矩形）+ `feConvolveMatrix`(3×3 Sobel 求 x/y 梯度，等价于 erf 窗) + `feComponentTransfer`（`feFuncA slope="0" intercept="1"` 强制 alpha 回 1，消掉区域边缘的暗环）。
   - 这解释了为什么 `@dpawlikowski/liquid-glass` 用 `feTurbulence`（自生成）而非 `feImage`，可以声称全引擎可用。
   - **同时这也意味着**：`deepika-builds`、`rizzytoday`、`rdev`、`LeonardSEO` 等依赖位图位移图的实现，效果可能随 Chrome 版本变化，**必须实测**。

3. **`filter region` 必须按 displacement scale 扩出去。**
   默认只比元素大 10%；`scale: -180` 时边缘像素要采样 90px 外，超出区域即透明，折射直接消失（`rizzytoday`）。对应地，`CodePen · devyatov` 用**负 inset**（`inset: -20px`）做 overscan，否则边缘会出现透明缝隙。

4. **`color-interpolation-filters="sRGB"` 是强制的。**
   SVG filter 默认在 **linearRGB** 空间运算，会把位移图的中灰（128）重新映射，导致**整个元素出现一个恒定幽灵位移**（`deepika-builds`、`nachiket0310` 均独立记录）。

5. **`objectBoundingBox` 单位在 backdrop 路径下解析到别的盒子。**
   `vantezzen` 实测：`<feFlood x="12%" y="20%">` 用默认 `objectBoundingBox` 时矩形根本不在元素里，位移图变成一片均匀灰；**换成 `userSpaceOnUse` + 元素相对像素坐标**才正确。

6. **`feConvolveMatrix` 没有单位，在 backdrop 路径下跑的是设备像素。**
   2× 屏上同一条边缘像素数翻倍，Sobel 结果变弱 → `divisor` 必须写成 `k / (σ × devicePixelRatio)`，否则 DPR 1 和 2 的位移图不一致。

7. **Chromium backdrop filter 的两个额外雷区**（`vantezzen`）：祖先有 `clip-path` → **backdrop filter 完全不生效**（连 blur 一起）；同一 surface 里有 `mix-blend-mode` 兄弟节点 → 同样整体失效（含 blur）。而 `overflow:hidden` / `contain:paint` / `transform` / `z-index:-1` / `isolation:isolate` 都没问题。

8. **`url(#f) blur()` 的组合在扩展 region 时会丢参考部分。**
   `backdrop-filter: url(#lens) blur(4px) saturate(1.4)` 在扩展 filter region 后，Chrome 会渲染模糊却**丢掉弯折**。解法：把 `feGaussianBlur` 与 `feColorMatrix type="saturate"` 挪进 SVG filter 内部（这也是 Aave 的 filter 的写法）。

9. **Chromium 里「一个元素不能既折射又磨砂」。**
   带 `filter` 的元素会成为 **backdrop root**，它自己的 `backdrop-filter` 只会采样到被过滤后的副本，而不是页面（`ashwin.co.in` 的 lab 记录）。所以要么用两层，要么接受只有其一。

10. **Safari 的 filter 输出按 `id` 缓存。**
    重建了位移图却复用旧 id → 画面冻结在首帧。**每次重建都换一个新 id**（`PallavAg`、`nachiket0310`、`CodePen · mr-tipton` 都记录了这条）。

11. **性能边界**：单元素每边别超过约 800px（`deepika-builds`）；位移图生成是 O(w×h)，**只有尺寸变化才需要重算，位置变化不需要**（`PallavAg`、`liquid-glass-web-react`）。

---

## 5. 选型建议（针对「零构建 / 纯前端」这一核心诉求）

| 你的场景 | 推荐 | 理由 |
|---|---|---|
| **只要一个静态页，零构建，抄完就能跑** | `deepika-builds/liquid-glass` ｜ `rizzytoday/liquid-glass` ｜ `eirasmx/webglass` | 都是单文件、零依赖、无 npm、无构建；`eirasmx` 甚至只要一个 `<script src>` |
| **要最短的「复制粘贴」样本** | `lucasromerodb/liquid-glass-effect-macos`（826★） | 纯 CSS + inline SVG；**但仓库无 LICENSE，商用前必须联系作者** |
| **React 项目，接受 npm** | `quick-liquid`（245★，MIT，512 KB，0 依赖，周下载 894） | A 组真 backdrop 写法，带运行时特性探测；比 rdev 更新（2026-09 vs 2025-06） |
| **React + 需要最丰富的光学参数** | `@samasante/liquid-glass`（周下载 10317） | 约 20 个光学参数，且有 Safari/FF 的真实折射方案 |
| **shadcn 工作流** | `@liqui-design/glass`（167★）｜ `websiteglass.com` ｜ `glasscn` ｜ `@avenra` | 组件源码进你的仓库；`@liqui-design/glass` 是唯一把折射内核保留为依赖的 |
| **Svelte** | `quentin-r37/liquid-svelte` | 三档降级最清晰；**但 npm 包 `liquid-svelte` 本次抓取 404，尚未可安装** |
| **Vue** | `IVoyt/liqvued`（surface 预设最全）｜ `@wxperia/liquid-glass-vue`（无 LICENSE，注意） | — |
| **绝对不能在 Safari/Firefox 掉效果** | `@samasante/liquid-glass` ｜ `PallavAg/liquid-glass-web-react` ｜ `tomagranate/liquid-glass` ｜ `@liquidglassjs/core` | 这些走 `filter: url()` 折射副本/内容，代价是要么只折射自己的子节点，要么维护对齐的副本 |
| **不要选** | `rdev/liquid-glass-react`（停更 16 个月、React 19 锁定、作者自述 demo 性质）｜ `@longzai-intelligence-liquid-glass/svg-filter`（UNLICENSED）｜ 任何仓库无 LICENSE 的项目（商用） | — |

---

## 6. 统计口径说明

- 总览表共 **70 行**，覆盖 **74 个具名项目**：
  - **A 组**（`backdrop-filter: url(#svg)` 真·backdrop 折射）**36 行 / 37 个包** ← 本调研主线
  - **B 组**（`backdrop-filter: blur()` + 同层 `filter: url(#svg)` 叠加）**8 行 / 8 项**
  - **C 组**（零构建的参考实现 / 教程 / 片段，非库）**10 行 / 10 项**
  - **D 组**（相邻但不属本路线，列出以免误选）**16 行 / 19 项**
- 其中带完整 npm 元数据核验的 **43 个包**，带 GitHub star / 许可证 / 最后提交核验的 **49 个仓库**；对 **46 个 npm 包**额外做了 tarball 解包源码 grep 以判定技术手段。
- 所有 star 数、许可证、最后提交时间抓取于 **2026-10-15**；npm 版本 / 发布日 / 解包体积来自 `registry.npmjs.org`；周下载量区间为 **2026-10-06 → 2026-10-12**。
- 「技术签名」列（`bf_url` / `filter_url` / `feDisp` / `feImage` / `feTurb` / `canvas` / `webgl`）来自**下载 npm tarball 后解包 grep 源码**，不是读 README 推断。
- 标注「无 LICENSE 文件」的仓库，是指在 `main` 与 `master` 两个分支下尝试 `LICENSE` / `LICENSE.md` / `LICENSE.txt` / `license` / `COPYING` **全部返回 404**，且 GitHub 仓库页侧边栏无许可证标识——**未被验证为「作者放弃版权」，只表示本次抓取未找到许可证文件**。
- 未核实项已逐条标注为「未核实」，包括：`websiteglass.com` 与 `glasscn` 的仓库/许可、`@lollipopkit/liquid-glass` 的解包体积、`liquid-svelte` 的发布状态、以及部分条目的在线 demo 链接。
