# 纯前端「仿 iOS 26 液态玻璃（Liquid Glass）」现成方案调研报告

> 调研日期：**2026-10-15** ｜ 调研范围：GitHub / npm 生态中的**现成**实现（可下载、可安装、可复制源码）
> 数据口径：GitHub 仓库的 star / license / 最后提交时间取自 **GitHub Search API 实抓**；npm 包的版本 / 许可证 / 依赖数 / 解包体积 / **周下载量**取自 **registry.npmjs.org 与 api.npmjs.org 实抓**（周下载量区间 2026-10-06 ~ 2026-10-12）。所有链接均为实抓 URL，未核实的字段一律标注「未核实」，不凭记忆填写。
> 明细附录：本仓库根目录 `LIQUID_GLASS_SURVEY_APPENDIX.md`（6 个附录：A 路线清单 / B 跨浏览器明细 / C Demo·文章·规范 / D 组件生态 / E 全量数据表 / F R1 原始分组报告，共 400+ 条目）。

---

## 0. 省流版（TL;DR）

> ⚠️ **两条会改变选型的硬发现（均有行号级源码证据，见附录 A.0）**
> 1. **`rdev/liquid-glass-react`（6,399★、周下载 32,552，全路线第一）不是 `backdrop-filter: url()` 方案**——它的 `url()` 写在普通 `filter` 上（`filter: isFirefox ? null : 'url(#id)'` + `backdropFilter: 'blur() saturate()'`），属于 R2。二手综述普遍误述这一点，**别照抄**。真正的 R1 参考实现是 `shuding/liquid-glass`。
> 2. **Chromium 的 `backdrop-filter` 路径读不到 `feImage` 位图**（独立项目 `vantezzen/cupertinocn` 的 README 实证）。所以「预生成 PNG 位移图 + `feImage` + backdrop」可能只表现为整块斜向平移 —— **凡此类实现必须实测，不能信 README**。

1. **市面上「号称液态玻璃」的方案里，绝大多数是假的**。真正做了**边缘折射（edge refraction）**的 Web 实现，全网可数的核心方案约 **60~80 个**；其余大量叫 `liquid-glass` / `glass-ui` 的库，本质只是 `backdrop-filter: blur()` + 半透明底 + 1px 描边 + inset 高光，属于**毛玻璃（glassmorphism）**，没有折射。
2. **技术路线只有 4 条**，浏览器兼容性是唯一的硬分水岭：
   - **R1**：`backdrop-filter: url(#svgFilter)` + 位移贴图 → **只有 Chromium 渲染**（WebKit bug 245510 至今未修；Firefox 解析但静默不画）。看起来最"正宗"，但 Safari/iOS 直接失效，**且在 Chromium 上还读不到 `feImage` 位图**（见下方警告 2）。
   - **R2**：用普通 `filter: url(#svgFilter)` 弯折**元素自己的像素 / 背景的对齐副本** → **Chrome+Safari+Firefox 全通**（Aave 团队提出的架构）。
   - **R3**：**WebGL / WebGPU** 把元素背后的页面重绘成纹理再在着色器里折射 → 全浏览器，代价是额外渲染管线与上下文开销。
   - **R4**：快照（html2canvas / SVG foreignObject / HTML-in-Canvas）+ 位移贴图 → 兜底逃生舱，Snapdragon 系体验差、内容会"冻结"。
3. **如果你的玻璃永远浮在"已知的一张背景图"上（本项目正是如此），难度会断崖式下降**——R2 路线下有多个「一个 `<script>` 标签 + 零依赖 + 无需构建」的库，能在三大引擎里都真实折射。
4. **一句话选型**：
   - 要**零构建、纯前端、三大浏览器一致**：`liquidglass.dev`（gentpan/liquidglass，MIT）或 `apple-liquid-glass-webgl`（MIT，WebGL2）。
   - 要 **React** 生态最省事：`liquid-glass-react`（32.5k 次/周，实为 R2，但 Safari/FF 无折射，且已停更 16 个月）。
   - 本项目**已有自研 WebGL2 着色器**，若只想补折射，最小改动是叠加一个 R2 库，而不是换掉现有圆角/色调/无障碍逻辑。

---

## 1. 先分清真假：三类效果与 4 条硬指标

调研中反复出现命名混淆，先建立判定标准（这是本次调研最实用的一条结论）：

| 分类 | 标记 | 特征 | 判定硬指标 |
| --- | --- | --- | --- |
| **真折射** | 🟢 | 边缘处背景纹理被**真实弯折/放大**，中心不变形，常有 RGB 色散 | 存在**生成的位移贴图**（PNG/canvas/data-URI）或**逐像素折射 shader** |
| **噪声位移** | 🟡 | 整块背景被`feTurbulence` 随机扭曲，像毛玻璃抖动，不是透镜 | SVG filter 里只有 `feTurbulence`，无 SDF/位移图 |
| **假玻璃** | 🔴 | 半透明底 + 高斯模糊 + 描边 + 内发光，**背景纹理不发生任何位移** | 只有 `backdrop-filter: blur()/saturate()`，无 `feDisplacementMap`、无 shader 采样 |

**4 条硬指标（拿任意一个"液态玻璃"库，5 分钟内验真伪）**：

1. 搜源码里有没有 `feDisplacementMap` 或 `displacementMap` / `lensMap` / `refraction` 的**贴图生成**代码（canvas `createImageData` / `putImageData` / 预生成 PNG）。
2. 搜有没有 `xChannelSelector="R" yChannelSelector="G"`（位移通道约定）或 GLSL 里的 `texture2D(backdrop, uv + offset)`。
3. 看它的参数表里有没有 **`scale` / `depth` / `bezel` / `refraction` / `ior` / `chroma`** 这类光学参数；只有 `blur` + `opacity` + `border` 的一律是假玻璃。
4. **下载源码，确认 `url(#...)` 到底挂在哪个属性上**——是 `backdrop-filter` 还是普通 `filter`？两者行为、兼容性、Safari 表现完全不同。本次调研中**下载量第一的库就被二手资料普遍归错了路线**（见 §0 警告 1）。

**命名陷阱（实测）**：`glassmorphism.com` 生成器有一个叫 **"Refraction"** 的滑块（默认 0.15）和一个 "Depth"，但产出的 CSS **只有** `backdrop-filter: blur(20px)` + `rgba(255,255,255,.15)` + 多层 `inset box-shadow` + `::before/::after` 渐变边缘线，**没有任何 SVG filter 或位移贴图**——它是内发光高光，不是折射。

---

## 2. 技术路线全景

### R1. `backdrop-filter: url(#f)` + 位移贴图（Chromium 专属）

```css
.glass {
  backdrop-filter: blur(2px) saturate(180%) url(#glass-distortion);
  /* Safari / Firefox 请在前面先写一条纯 blur 的降级声明 */
}
```

- 原理（教科书版本）：`feImage` 载入位移图 → `feDisplacementMap` 按 R/G 通道位移 backdrop 像素。
- **只有 Chromium 渲染**。WebKit bug **245510** 状态仍为 NEW/P2（2022-09 报告，2026-09 仍有更新）；WebKit 工程师原话是「Accelerated filters (including backdrop-filter) can't use SVG filters」；修复 PR 68613/68614/69566 未合入。Firefox bug 1808785 已 RESOLVED INVALID，边界在于 **webrender 只支持能转成 CSS filter function 的链**，`feDisplacementMap` 会让整条 `backdrop-filter` 失败。
- ⚠️ **`@supports (backdrop-filter: url(#f))` 在 Safari 上返回 true 却不画东西**，不能当能力检测用（详见 §5 第 1 条）。
- ⚠️⚠️ **重大警告：Chromium 的 backdrop 路径读不到 `feImage` 位图。** 独立项目 `vantezzen/cupertinocn` 的 README 原文：「Chromium bends the live backdrop. **Its backdrop filter cannot read an image map**, so the same lens is rebuilt from filter primitives (flood, blur, threshold, Sobel gradients)」。这意味着**「预生成 PNG 位移图 + `feImage` + 走 `backdrop-filter`」的方案在当前 Chrome 上可能只是整块斜向平移，而非真实边缘折射**。凡看到这类实现，**必须实测**，不能信 README。
- ⚠️ **本路线被二手资料大面积误述**：`rdev/liquid-glass-react`（6,399★）和 `lucasromerodb/liquid-glass-effect-macos`（826★）**都不是** `backdrop-filter: url()`，而是「backdrop 只做 blur + 同层 `filter: url()`」，属于 **R2**。行号级证据见附录 A.0。
- 真正把 `url()` 写进 `backdrop-filter` 的**参考实现是 `shuding/liquid-glass`**（已核实 L70：`backdrop-filter: url(#id_filter) blur(0.25px) contrast(1.2) brightness(1.05) saturate(1.1)`）。
- 优势（当真能跑通时）：真实折射**实时 DOM**（文字可选中、链接可点）；位移图可预生成，运行时零 JS 开销。
- 代表实现：`shuding/liquid-glass`、`deepika-builds/liquid-glass`（10KB 单文件）、`quick-liquid`（npm，MIT，0 依赖）、`sohumsuthar/liquid-glass`（对 macOS 26 控制中心做标定，Snell 光线追踪生成位移图）、`vantezzen/cupertinocn`（用 filter 原语替代位图位移图）、`tw-glass`（Tailwind v4 插件）、`kube.io` 的 ray-traced 版本。

### R2. 弯折"自己的像素"或"背景的对齐副本"（全浏览器）★本次调研的重点

```js
// 关键：不是 backdrop-filter，而是普通 filter —— 三大引擎都渲染
el.style.filter = 'url(#glass-lens)';
// 浮在图片上的玻璃：折射一份与图片严格对齐的克隆层
```

- 出处：Aave 团队 *Building glass for the web*（<https://aave.com/design/building-glass-for-the-web>），社区公认的技术原典，未发 npm 包。
- 两条子路线：
  - **R2a 弯自己**：`filter: url()` 作用于元素自身像素。适合"内容本身就是一块玻璃"（按钮、开关、文字）。文字仍可选中的前提是内容另起一层、只对装饰玻璃层做 filter。
  - **R2b 弯副本**：克隆背景内容（或`<img>`、或 `-moz-element()`）成一层，**每帧保持对齐**，对它做 filter。适合"玻璃浮在任意内容之上"。
- 优势：**Chrome / Safari / Firefox 全通**，零依赖、可离线、无需构建。
- 代价：Safari 有几个必须绕的坑（见 §6）；"玻璃盖住任意滚动 DOM"在 Safari/Firefox 仍会退化成磨砂（因为需要 `backdrop-filter: url()`）。
- 代表实现：`gentpan/liquidglass`（liquidglass.dev）、`rdev/liquid-glass-react`（**本路线下载量第一，32.5k/周**：`filter: url(#id)` + `backdropFilter: blur() saturate()`，且对 Firefox 主动置 null）、`lucasromerodb/liquid-glass-effect-macos`、`Amir-Abushanab/liquid-glass-js`、`samasante/liquid-glass`、`PallavAg/liquid-glass-web-react`、`DevBehindYou/LiquidLens`、`tomagranate/liquid-glass`、`huozhi/vaso`（Safari/FF 自动克隆祖先节点并逐帧对齐）。

### R3. WebGL / WebGPU 采样纹理折射（全浏览器，成本最高）

- 原理：把背后内容重绘成纹理（`drawImage` / HTML-in-Canvas / 自绘背景图），在片元着色器里按 SDF 法线做 Snell 折射、色散、镜面高光。
- 优势：不受引擎 filter 限制，可实现**物理正确**的折射（IOR、厚透镜、meniscus 边缘），视频/canvas 也能折射；跨浏览器最稳。
- 代价：需要自己解决"背景从哪来"（跨域图片要 CORS；任意 DOM 需要 `html2canvas` 类快照或 HTML-in-Canvas 实验 API）；每页 WebGL 上下文数量有限（约 16 个）；移动端耗电。
- **本项目现有实现属于此路线**（`public/liquid-glass.js`：WebGL2 + 片元着色器 + 背景图采样 + 色调分类）。
- 代表实现：`apple-liquid-glass-webgl`（Oliverrr2424）、`liquidGL`（naughtyduk）、`liquid-dom`（AndrewPrifer，WebGPU）、`@glass-sdk/liquid-glass`（vgpu/WGSL）、`iyinchao/liquid-glass-studio`、`archisvaze/liquid-glass` 的 `webgl.html`、`@specy/liquid-glass`（Three.js）、`jeantimex/glass-effect-webgpu`。

### R4. 快照路线（逃生舱，不推荐作为主方案）

- `html2canvas` / `html-to-image` / SVG `foreignObject` / HTML-in-Canvas（`<canvas layoutsubtree>`，需 Chrome flag `chrome://flags/#canvas-draw-element`）+ 位移贴图。
- 问题：文字变位图（不可选中/不可翻译）、内容会"冻结"、CORS 图片与字体会失败、包体大。
- 代表实现：`@aqualens/react`、`6iedog/liquid-canvas`、`Salnika/refractive`、`repalash/three-html-render`（HIC polyfill，用于绕开 Chrome flag）。

---

## 3. 精选清单

> 完整清单见附录。以下按「能否直接落地」分级。star / 下载量均为 2026-10-15 实抓。

### 3.1 T0 — 零构建 / 零依赖 / 纯前端即插即用（★最适合本项目）

| 方案 | 路线 | 许可证 | 浏览器 | 关键特征 |
| --- | --- | --- | --- | --- |
| **[gentpan/liquidglass](https://github.com/gentpan/liquidglass)**（[liquidglass.dev](https://liquidglass.dev/)） | R2 | MIT | **Chrome + Safari + Firefox 全折射** | `<script type="module">` 一行引入；2 个 ES module ≈30KB gzip；11 个 Web Components（navbar/switch/slider/dock/lens/toast…）；`data-lg-backdrop="img"` 标记背景图后**全引擎真实折射**；作者用 Chrome 153 / Safari 27 / Firefox 156 全分辨率截图比对验证过；自带无障碍（reduced motion/transparency） |
| **[apple-liquid-glass-webgl](https://github.com/Oliverrr2424/webgl-apple-liquid-glass)** | R3 | MIT | WebGL2：Chrome/Edge/Firefox/**Safari 15+** | npm `apple-liquid-glass-webgl` v2.6.0（2026-10-05），**0 依赖**，`new LiquidGlass('.navbar')` 一行；把背景重绘成纹理再在 shader 里折射，**不用 `backdrop-filter: url()`**，所以 Safari/Firefox 不退化；文字仍是真 DOM；原生 ESM + TS 声明，无需构建；周下载 299 |
| **[Amir-Abushanab/liquid-glass-js](https://github.com/Amir-Abushanab/liquid-glass-js)**（`@liquidglassjs/core`） | R2 | MIT | SVG 路径全引擎 + WebGL 逃生舱 | npm v0.6.1（2026-10-14，仍在活跃更新），0 依赖；`<liquid-glass>` 自定义元素可用于 Vue/Svelte/Angular/纯 HTML；有 `mountGlassGroup`（多块玻璃按 smooth-min **融合**，即 Apple 的"水滴合并"）、`mountGlassText`（文字变玻璃）、`mountGlassLoupe`（iOS 长按放大镜）；能力分级路由最系统 |
| **[deepika-builds/liquid-glass](https://github.com/deepika-builds/liquid-glass)** | R1 | MIT | Chromium 折射 / Safari+FF 自动磨砂 | **单文件 10KB `liquid-glass.js`，零依赖**，`liquidGlass(el, {scale:-112, chroma:6})`；原生位移图 + 三通道色散；README 把坑写得很清楚（`color-interpolation-filters="sRGB"` 必须显式设置等） |
| **[VII-Cae/hyalite--liquid-glass](https://github.com/VII-Cae/hyalite--liquid-glass)** | R1 | MIT | Chromium 折射 / 其余磨砂 | 单文件 `hyalite.js`（50KB），SDF 透镜贴图 + SVG 位移 + backdrop-filter，"One file, no WebGL" |
| **[wave2234/liquid-glass-recipes](https://github.com/wave2234/liquid-glass-recipes)** | R1 | MIT | Chromium | 「三块玻璃的配方」：毛玻璃 / 磨砂 / 液态玻璃三种，**纯 CSS + 一个内联 SVG**，适合直接抄代码 |
| **[rizzytoday/liquid-glass](https://github.com/rizzytoday/liquid-glass)** | R1 | MIT | Chromium | "Copy one file"，SVG 位移 + 色散，零依赖 |
| **[quick-liquid](https://www.npmjs.com/package/quick-liquid)**（[amarnath3003/quickLiquid](https://github.com/amarnath3003/quickLiquid)） | R1 | MIT | Chromium | npm v0.1.2（2026-09-13），**0 依赖**，解包 512KB，周下载 **894**（本路线 npm 首选）；"Ultra-optimized / minimal compute" |
| **[eirasmx/webglass](https://github.com/eirasmx/webglass)**（[demo](https://webglass.vercel.app)） | R1 | MIT | Chromium | "Snell–Descartes 折射 + SDF 精确倒角 + 镜面边缘光"，`<script src>` 直接引；2★，2026-09-21（新项目） |
| **[tomagranate/liquid-glass](https://github.com/tomagranate/liquid-glass)**（`@tomagranate/liquid-glass`） | R2 | 未核实 | 全引擎（`filter: url()` 作用于自身像素） | 框架无关 + React bindings + WebGL 纹理后端；`applyGlass(el, {radius, depth, scale, chroma, rimLight})` |

### 3.2 T1 — 框架组件（React / Vue / Svelte / Web Components）

| 方案 | 框架 | 许可证 | star / 周下载 | 说明 |
| --- | --- | --- | --- | --- |
| **[rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react)** | React | MIT | **6,399★ / 32,552 次/周** | 生态绝对主流（`mode: standard\|polar\|prominent\|shader`、elasticity 弹性、色差）。**注意它属于 R2 而非 R1**（`filter: url(#id)` + `backdropFilter: blur()`，见附录 A.0 行号证据），代码里还对 Firefox 主动置 null。**README 明说 Safari/Firefox 位移不可见**；最后提交 2025-06-13，npm 停在 v1.1.1（2025-06-11），**已停更约 16 个月** |
| **[PallavAg/liquid-glass-web-react](https://github.com/PallavAg/liquid-glass-web-react)** | React | MIT | 86★ / 3,910 次/周 | **跨浏览器**（`filter: url()` 弯实时 DOM）；~5KB；把 iOS 的 `objectBoundingBox` 单位 bug 自动切成 `userSpaceOnUse`；移动透镜只改 filter 子区域，不掉帧 |
| **[samasante/liquid-glass](https://github.com/samasante/liquid-glass)** | React（headless） | MIT | 637★ | headless 透镜，折射**实时 DOM**；WebKit 专属修正最细（`BROWSERS.md`：filter 按 id 缓存 → 每次更新重铸新 id、只按形状重生成贴图、1× filter 尺寸限制）；`<video>` 在 Safari 走 WebGL 后端 |
| **[huozhi/vaso](https://github.com/huozhi/vaso)** | React | **NONE（无 license）** | 373★ / 744 次/周 | `depth/dispersion/specular` 参数干净；**Safari/Firefox 自动克隆最近的有内容祖先并逐帧对齐**，无需配置（>400 元素不克隆）⚠️ 商用前必须确认授权 |
| **[Oliverrr2424/webgl-apple-liquid-glass](https://github.com/Oliverrr2424/webgl-apple-liquid-glass)** | 无框架（React/Vue/Svelte 可包） | MIT | 137★ | 含 `LiquidGlassNavbar` / `LiquidGlassSwitch` 现成控件；支持中文文档 |
| **[WXperia/liquid-glass-vue](https://github.com/WXperia/liquid-glass-vue)** | Vue 3 | **NONE** | 290★ | rdev 版的 Vue 移植（同一套 `displacementScale/aberrationIntensity/mode`），5 种 shader 效果 |
| **[leefanv/liqui-design](https://github.com/leefanv/liqui-design)**（[liqui.design](https://liqui.design)） | React（Base UI） | MIT | 167★ | 通过 **shadcn CLI 分发源码**，真折射组件 |
| **[lucaperullo/simple-liquid-glass](https://github.com/lucaperullo/simple-liquid-glass)** | React 16.8–19 + **Web Component** | MIT | 22★ / **2,132 次/周** | 零依赖 ~6.5KB；**iOS 自动切 WebGL 折射**（不是磨砂降级），Android/桌面可 `renderer="webgl"` 开启；含 `prefers-reduced-transparency` 等无障碍；适合"手机端必须真折射"的场景 |
| **[Tsdsj/liquid-glass-react](https://github.com/Tsdsj/liquid-glass-react)**（`@ttqtt/liquid-glass-react`） | React 18/19 | MIT | 8★ | 中文项目，**42 个组件**共享同一玻璃材质（Button/Switch/Table/DatePicker/⌘K…），Chromium 真折射 + 其余磨砂；SSR 安全 |
| **[YanAndFish/liquid-glass](https://github.com/YanAndFish/liquid-glass)**（`@yafh/liquid-glass`） | Vue 3 + **Web Component** | MIT | — | 中文项目；位移贴图动态生成 + SVG `feDisplacementMap`；中心区与**边缘环参数分离**；自带 **`GlassDebugPanel` 调参面板**，可直视位移贴图调试 |
| **[Simonstorms/lore-glass](https://github.com/Simonstorms/lore-glass)** | React（shadcn registry） | MIT | 10★ | 以 shadcn registry 分发的透镜组件，`feDisplacementMap` + 边缘衰减 + chroma + 烘焙高光 |
| **[@glass-sdk/liquid-glass](https://github.com/Glass-HQ/liquid-glass)** | React 19 | MIT | 411★ / 2,161 次/周 | vgpu/WGSL 实现，Clear/Regular 双材质，折射实时内容；**需要 WebGPU + HTTPS/localhost，Safari 有已知渲染问题** |
| **[AndrewPrifer/liquid-dom](https://github.com/AndrewPrifer/liquid-dom)** | React / Three / R3F | MIT | **2,546★** | WebGPU 场景图 + `@liquid-dom/three`；**渲染 DOM 内容需要 Chrome 的 `chrome://flags/#canvas-draw-element`**（HTML-in-Canvas），当前不适合面向公众的产品 |

### 3.3 T2 — 调参工具 / 在线 Demo（拿来学原理、抄参数）

- **CodePen / 在线 Demo**：`chakachuk` 的玻璃扭曲原始 demo（最早一批，archisvaze 就是从它起步）、`archisvaze/liquid-glass`（[在线 demo](https://liquid-glass-eta.vercel.app)，SVG 与 WebGL 双引擎可切换、带完整调参面板）、[liquidglass.dev/#playground](https://liquidglass.dev/#playground)（改光学参数实时重绘位移图并可复制 markup）、`Oliverrr2424` 的 playground、`iyinchao/liquid-glass-studio`。
- **生成器**：`css.glass`（[miketromba/css.glass](https://github.com/miketromba/css.glass)，453★，**纯毛玻璃**，无折射）、`glassmorphism.com`（同上，注意其 "Refraction" 滑块是假的）。
- **权威文章**（详见附录 C，共 17 篇）：
  - Aave Labs — [Building glass for the web](https://aave.com/design/building-glass-for-the-web)（**R2 架构原典**，必读）
  - kube.io — [Liquid Glass in the browser](https://kube.io/blog/liquid-glass-css-svg/)（用 Snell 定律 + 射线追踪算位移向量场，给出完整归一化数学与 SVG filter 代码）
  - Apple WWDC25 **Session 219** *Meet Liquid Glass*（官方口径：只称 **Lensing**，未公开任何光学参数）
  - 中文：掘金 [《HTML + CSS 实现 Liquid Glass 液态玻璃效果》](https://juejin.cn/post/7514618352829448244)（3.3 万阅读，横向评测了 5 个方案并给出"只在边缘 5px 用置换滤镜"的自制方案）、掘金 [kube.io 译文](https://juejin.cn/post/7559780920733483060)、[sunai.net 的 SDF 实作帖](https://www.sunai.net/t/topic/1381)

### 3.4 中文生态补充

除上表的 `Tsdsj`、`YanAndFish`、`liquid-glass-vue` 外，还有：
- **[lollipopkit/liquid-glass](https://github.com/lollipopkit/liquid-glass)**：monorepo，同时出 **React / Vue / Svelte** 三套包 + 可选 Vite 插件预生成位移图；组件含 `LiquidSwitch`/`LiquidSlider`/`LiquidMagnifyingGlass`/`LiquidParallaxHero`；中文 README。
- **[DuDuStudio/glassheart-ui](https://github.com/DuDuStudio/glassheart-ui)**：繁体中文文档，原生 JS + React/Vue/Svelte/Angular 五套包，`LiquidGlass` 基于 SVG 位移映射，含 debug 模式可视化位移图。

---

## 4. 全量数据附表

### 4.1 GitHub 仓库（按 star 降序，2026-10-15 实抓）

见附录 **E.1** 的完整表（87 条）；此处列出纯前端（Web）相关的全部条目中 star ≥ 80 的部分：

| 仓库 | ★ | 语言 | License | 最后提交 | 路线 |
| --- | ---: | --- | --- | --- | --- |
| rdev/liquid-glass-react | 6,399 | TypeScript | MIT | 2025-06-13 | **R2**（非 R1，见附录 A.0） |
| AndrewPrifer/liquid-dom | 2,546 | TypeScript | MIT | 2026-09-06 | R3(WebGPU) |
| dashersw/liquid-glass-js | 1,444 | JavaScript | MIT | 2025-06-12 | R4 |
| shuding/liquid-glass | 1,196 | JavaScript | MIT | 2026-03-26 | R1 |
| naughtyduk/liquidGL | 974 | JavaScript | Other（与 npm 标 MIT 不一致） | 2026-10-01 | R3 |
| lucasromerodb/liquid-glass-effect-macos | 826 | HTML | NONE | 2025-06-10 | **R2**（非 R1） |
| archisvaze/liquid-glass | 799 | HTML | MIT | 2026-10-14 | R1+R3 |
| iyinchao/liquid-glass-studio | 743 | TypeScript | MIT | 2026-09-11 | R3(WebGL2/WebGPU) |
| samasante/liquid-glass | 637 | TypeScript | MIT | 2026-06-23 | R2 |
| ybouane/liquidglass | 547 | TypeScript | NONE | 2026-09-30 | R2/R4 |
| Glass-HQ/liquid-glass | 411 | TypeScript | MIT | 2026-10-10 | R3(WebGPU) |
| huozhi/vaso | 373 | TypeScript | NONE | 2026-10-13 | R1+R2 |
| CruxGarden/plasma-ui | 295 | TypeScript | MIT | 2026-10-08 | R1 |
| WXperia/liquid-glass-vue | 290 | TypeScript | NONE | 2025-07-04 | **R2**（rdev 的 Vue 移植） |
| deepika-builds/liquid-glass | 270 | JavaScript | MIT | 2026-07-09 | R1 |
| amarnath3003/quickLiquid | 245 | TypeScript | MIT | 2026-09-13 | R1 |
| VII-Cae/hyalite--liquid-glass | 234 | JavaScript | MIT | 2026-09-11 | R1 |
| leefanv/liqui-design | 167 | TypeScript | MIT | 2026-10-14 | R1(shadcn) |
| Muggleee/liquid-glass | 161 | Vue | NONE | 2025-06-25 | R3(webgl) |
| einui/einui | 154 | TypeScript | MIT | 2026-10-11 | 🔴假玻璃 |
| Oliverrr2424/webgl-apple-liquid-glass | 137 | JavaScript | MIT | 2026-09-29 | R3(WebGL2) |
| nikdelvin/liquid-glass | 111 | Astro | MIT | 2025-12-24 | R1 |
| PallavAg/liquid-glass-web-react | 86 | TypeScript | MIT | 2026-06-10 | R2 |
| jeantimex/glass-effect-webgpu | 65 | TypeScript | NONE | 2026-06-05 | R3(WebGPU) |
| srdavo/liquid-glass | 52 | JavaScript | **NONE** | 2025-11-22 | R1(Web Component) |
| borabiricik/liquid-glass | 17 | TypeScript | **NONE** | 2025-06-18 | R1（带在线生成器） |
| eirasmx/webglass | 2 | HTML | MIT | 2026-09-21 | R1（Snell + SDF 倒角） |
| nachiket0310/glass-ui | 1 | HTML | **NONE** | 2026-07-08 | R1（交互式 build log） |
| vantezzen/cupertinocn | 0 | TypeScript | **NONE** | 2026-09-18 | R1（shadcn 注册表；**feImage 限制的出处**） |

> 另有若干 **star 很高但并非"库"** 的项目容易误入结果：`KuekHaoYang/KVideo`(4,179★) 是用液态玻璃设计语言的视频站、`deeplethe/solid-glass`(904★) 是设计系统、`LerSent001/orb`(733★) 是 WebGPU 玻璃球编辑器、`Kyant0/AndroidLiquidGlass`(4,169★) 是 Compose 原生实现、`QmDeve/AndroidLiquidGlassView`(323★) 是 Android 原生实现。

### 4.2 npm 包（周下载量 2026-10-06 ~ 10-12 实抓）

| 包 | 版本（发布日） | License | 依赖 | 周下载 |
| --- | --- | --- | ---: | ---: |
| `liquid-glass-react` | 1.1.1 (2025-06-11) | MIT | 0 | **32,552** |
| `liquid-glass-web-react` | 0.1.1 (2026-06-10) | MIT | — | 3,910 |
| `quick-liquid` | 0.1.2 (2026-09-13) | MIT | 0 | **894** |
| `@ybouane/liquidglass` | 1.0.3 (2026-04-10) | 未核实 | — | 3,093 |
| `@glass-sdk/liquid-glass` | 0.0.2 (2026-10-10) | MIT | 3 | 2,161 |
| `simple-liquid-glass` | 5.4.0 (2026-10-10) | MIT | 0 | 2,132 |
| `@liquid-dom/core` | 0.1.1 (2026-05-29) | MIT | — | 1,810 |
| `@liquid-dom/react` | 0.1.1 (2026-05-29) | MIT | — | 1,623 |
| `@liquidglass/react` | 0.1.3 (2025-06-18) | — | — | 1,494 |
| `vitrium` | 0.8.1 (2026-10-14) | MIT | 1 | 888 |
| `vaso` | 1.0.2 (2026-10-12) | MIT（仓库无 license 字段） | — | 744 |
| `@liquidglassjs/core` | 0.6.1 (2026-10-14) | MIT | 0 | 513 |
| `@vitreajs/vitrea` | 0.28.1 (2026-10-07) | Apache-2.0 | 0 | 415 |
| `apple-liquid-glass-webgl` | 2.6.0 (2026-10-05) | MIT | 0 | 299 |
| `liquidglass-tailwind` | 0.1.0 (2026-02-10) | 未核实 | — | 277 |
| `@sohumsuthar/liquid-glass` | 2.x | MIT | — | 259 |
| `@aqualens/react` | 3.0.1 (2026-05-01) | 未核实 | — | 235 |
| `@liquidlens/core` | 2.0.0 (2026-10-08) | 未核实 | — | 228 |
| `liquid-glass-js` | 0.1.0 (2026-06-10) | 未核实 | — | 196 |
| `aura-glass` | 5.0.2 (2026-10-13) | 未核实 | — | 136 |
| `@dpawlikowski/liquid-glass` | 0.3.0 (2026-07-02) | 未核实 | — | 130 |
| `tw-glass` | 0.0.5 (2026-04-24) | MIT | 0 | 105 |
| `@liquefy-ui/react` | 1.2.0 (2026-10-14) | 未核实 | — | 92 |
| `webgl-liquid-glass` | 0.2.0 (2026-03-29) | 未核实 | — | 67 |
| `@ttqtt/liquid-glass-react` | 0.0.2 (2026-09-22) | MIT | 0 | 未核实 |
| `@yafh/liquid-glass` | 1.0.3 (2025-12-19) | MIT | 0 | 10 |
| `@lollipopkit/liquid-glass` | 0.2.1 (2026-04-13) | MIT | 0 | 16 |
| `@mizuui/liquid-glass-core` | 0.1.4 (2026-09-30) | MIT | 0 | 26 |
| `@tomagranate/liquid-glass` | 0.0.2 | — | — | 24 |
| `glassheart-ui` | 1.1.6 (2025-09-26) | MIT | 0 | 1 |
| `@longzai-intelligence-liquid-glass/svg-filter` | 0.0.1 (2026-08-31) | ⚠️ **UNLICENSED** | 1 | 6 |

> ⚠️ **许可证风险清单**（GitHub 的 `license` 字段实抓为 NONE，或 npm 标为未授权，商用前必须确认）：`lucasromerodb/liquid-glass-effect-macos`(826★)、`ybouane/liquidglass`(547★)、`huozhi/vaso`(373★)、`WXperia/liquid-glass-vue`(290★)、`srdavo/liquid-glass`(52★)、`borabiricik/liquid-glass`(17★)、`vantezzen/cupertinocn`、`nachiket0310/glass-ui`、`jeantimex/glass-effect-webgpu`、`archisvaze/liquid-glass`、`Muggleee/liquid-glass`、`ektogamat/apple-liquid-glass`、`naughtyduk/liquidGL`（GitHub 标 Other 但 npm 标 MIT，**不一致**）、npm 包 `@longzai-intelligence-liquid-glass/svg-filter`（明确 **UNLICENSED**）。

---

## 5. 浏览器现状与实战坑（移植前必读）

**能力矩阵（实测与规范状态）**

| | Chrome · Edge | Safari · iOS | Firefox |
| --- | --- | --- | --- |
| `backdrop-filter: url(#svg)` | ⚠️ 能渲染，但**读不到 `feImage` 位图** | ❌ 什么都不画 | ❌ 解析但不画 |
| `filter: url(#svg)`（弯自身像素） | ✅ | ✅ | ✅ |
| `backdrop-filter: blur()` | ✅ | ✅ | ✅ |
| WebGL2 采样纹理折射 | ✅ | ✅（Safari 15+） | ✅ |
| WebGPU | ✅ | 部分 | 部分 |

**移植前必踩的 9 类坑（节选，完整版见附录 B / C；第 1、2、9 条是本次调研新增的硬发现）**

1. `backdrop-filter: url()` 完全不生效（WebKit 245510），且 **`@supports` / `CSS.supports` 会误报 true**——**没有可靠特性探测**，只能用引擎探测或「纯 blur 声明写在含 url() 那条前面」的声明顺序。
2. **Chromium 的 backdrop 路径读不到 `feImage` 位图**（`vantezzen/cupertinocn` README 实证）：走 backdrop 的位移图必须是 `feFlood`/`feGaussianBlur`/`feComponentTransfer`/`feConvolveMatrix`(Sobel) 这类**自生成像素的原语**，否则可能只得到整块斜向平移。
3. **filter 输出按 `id` 缓存** → 更新位移图后画面不刷新，必须每次重铸新的 filter id。
4. **filter 源图有尺寸上限**，超限会碎块或静默无输出 → 只对透镜大小区域做 filter。
5. `feImage` 能否在 Safari 用存在**互相矛盾的社区报告**：有实现称「任何源都不渲染」，有实现称「只有 `data:` URI 被静默拒绝，`blob:` 可用」；而 liquidglass.dev / samasante / tomagranate 均声称 Safari 正常。**建议对 `data:` / `blob:` / 内联 SVG `<image>` 三种喂法各做一次真机实测。**
6. **`<video>` 永远进不了 SVG filter 管线**（WebKit 限制），要折射视频必须走 WebGL。
7. SVG filter 在 WebKit 是 **CPU 光栅化**，大面积使用会掉帧。
8. 嵌套 filter、`transform: scale()` 子树、`foreignObject` 内 HTML（WebKit 313914）都会静默放弃。
9. **Safari 会把含 `url()` 声明旁边写的 `blur()` 一起丢掉**；**Firefox 不支持 `-webkit-backdrop-filter` 别名**，需用 `@supports (-moz-appearance: none)` 单独补一条 blur 声明。

**其它必知**

- **`color-interpolation-filters="sRGB"` 必须显式设置**：SVG filter 默认 linearRGB 会重新映射位移图的中性灰（128），导致**整块元素被恒定位移**（deepika-builds 的 README 专门警告）。
- **`feImage` 不能用外部 URL**，必须 base64 内联或 blob。
- **位移图用 `preserveAspectRatio="none"` + `devicePixelRatio` 倍率渲染**，否则 Retina 上过渡发抖。
- **性能**：位移图生成是 O(w×h)，只在**形状/尺寸变化**时重算；移动只改 filter 子区域（subregion），可以 60fps。避免单边 >800px 的大面积玻璃；优先"少数大玻璃"而不是"几十个小玻璃"。
- **无障碍**：`prefers-reduced-transparency` 全球支持率仅 **74.16%**（Firefox 113+ 至今默认关闭、Safari 完全不支持），必须自带高不透明度降级；`prefers-reduced-motion` 要冻结高光动画；Apple 官方口径也是这三者（Reduced Transparency / Increased Contrast / Reduced Motion）自动生效。
- **纯色背景上没有折射可言**——折射本质是"扭曲背景纹理"。本项目背景是全屏随机图，属于最理想的情况。

---

## 6. 针对本项目的选型建议

**现状**：`public/` 下是**无构建的静态前端**（`index.html` + 原生 ES module），已经有一套自研的 **WebGL2 着色器玻璃**（`liquid-glass.js`：片元着色器折射背景图 + `classifySurfaceTone` 按背景亮度自适应玻璃色调 + `MAX_SURFACES = 8` 上限 + 上下文丢失兜底），背景是 `crossorigin="anonymous"` 的 `<img class="scene-image">`。

**关键判断**：现有实现**已经在做真折射**，而且路线（R3）是跨浏览器最稳的那条。所以：

| 目标 | 建议 |
| --- | --- |
| **只想"更像 Apple"** | 不要换库。把现有 WebGL2 的折射曲线升级为**物理模型**：边缘用 convex-squircle 超椭圆厚度剖面 + Snell 定律（空气 n=1.0 → 玻璃 n=1.5）算每像素偏折，再叠 3 通道色散。可直接对照 `Oliverrr2424/webgl-apple-liquid-glass`（MIT）与 `sohumsuthar/liquid-glass` 的 `glass-optics.mjs`（含 `fresnelReflectance` / `rimReflectanceProfile`，MIT）抄公式。 |
| **想验证/对拍一个"参考实现"** | 把 `apple-liquid-glass-webgl`（MIT、0 依赖、WebGL2、Safari 15+、`new LiquidGlass('.navbar')` 一行）挂到同页面做 A/B，看它的边缘收拢、色散、镜面高光与你现有实现的差距。 |
| **想少写代码、快速换皮** | `liquidglass.dev`（gentpan/liquidglass，MIT，Web Components，一行 `<script type="module">`）。因为背景是**已知的 `<img>`**，用 `data-lg-backdrop="img"` 即可在 Chrome/Safari/Firefox 三端都拿到真实折射，且它是零构建、可自托管两个文件。 |
| **想同时用 React 重写** | `PallavAg/liquid-glass-web-react`（跨浏览器）或 `samasante/liquid-glass`（WebKit 修正最细）；如果只面向 Chromium 用户且要最省事，`liquid-glass-react` 生态最大但要接受 Safari 无折射。 |
| **绝对不要用的** | 一切标 🔴 假玻璃的组件库（`einui`、`shadcn-glass-ui`、`@crenspire/glass-ui`、`liquidcn` 等"组件面很全"的库，全部只是 blur + 描边）；以及需要 Chrome flag 的 `liquid-dom`（HTML-in-Canvas）。 |

**若引入第三方库，务必检查**：① 许可证（`vaso`/`liquidglass-vue`/`ybouane`/`srdavo`/`cupertinocn` 等无 license 字段，npm 上 `@longzai-intelligence-liquid-glass/svg-filter` 明确 UNLICENSED）；② 是否仍在维护（`rdev` 已停更 16 个月但下载量仍第一）；③ **拿浏览器真跑一遍**——Safari 行为以真机为准（§5 第 5 条的矛盾报告），Chromium 上更要确认位移图到底生效没有（§5 第 2 条）；④ 与现有 `MAX_SURFACES`、上下文丢失恢复、`prefers-reduced-*` 逻辑的兼容。

---

## 7. 附录结构

`LIQUID_GLASS_SURVEY_APPENDIX.md`（约 300KB）合并了本次调研的全部分项明细与数据：

- **附录 A**：Chromium `backdrop-filter: url()` 路线的 **3 条关键修正（含行号级源码证据）** + 分组总览 + 项目/npm 清单 + 工程坑 + 无证项目与停更风险
- **附录 B**：跨浏览器（R2 克隆副本 / R3 WebGL·WebGPU / R4 快照）60 条实现明细 + Safari 失效原因 12 条 + 许可证风险清单 + 诚实标注的「未能核实」清单
- **附录 C**：在线 Demo 31 条 / 生成器 8 个 / 权威文章 17 篇 / Web 规范现状（WebKit bug 245510、313914 等），含证据等级标记（✅直抓 🔶Exa ⚠️403 ❌未核实）
- **附录 D**：组件生态 45 条 + 纯 CSS glassmorphism 12 条 + 原生·跨端参照 9 条 + 光学模型对照表
- **附录 E**：全量数据表 —— GitHub Web 相关仓库 **87 条**（star / 语言 / license / 最后提交）+ npm 包 **288 条**（版本 / 发布日 / 周下载量）+ 可复现的 API 调用命令
- **附录 F**：R1 路线的**原始分组调研报告**（527 行 / 74 个项目，A·B·C·D 四组）+ 交叉验证得到的工程结论与自研可直接抄的参数

---

## 8. 修订记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| v1.0 | 2026-10-15 | 首版：4 条技术路线、精选清单、全量数据表 |
| **v1.1** | 2026-10-15 | 补入第 4 路调研（Chromium `backdrop-filter: url()` 明细）后的三处**结论级修正**：① `rdev/liquid-glass-react` 与 `lucasromerodb/liquid-glass-effect-macos` 从 R1 改判为 **R2**（附 `src/index.tsx` L191-192 行号证据）；② 新增「**Chromium backdrop 路径读不到 `feImage` 位图**」警示（出处 `vantezzen/cupertinocn` README L93），并据此下调 R1 的推荐力度；③ 新增「`backdrop-filter: url()` 无可靠特性探测」与 Safari 连带丢弃 `blur()`、Firefox 不认 `-webkit-` 别名的两条工程坑。同时补入 5 个新仓库与 2 个 npm 包（`quick-liquid`、`@longzai-intelligence-liquid-glass/svg-filter`），并扩充许可证风险清单。 |

> 三处修正均已由本报告作者**重新拉取源码逐行验证**，非采信单一来源。凡是与 v1.0 冲突之处，**以 v1.1 为准**。

> 采集过程中的临时脚本与中间产物目录（`.glass-research/`）已在合并完成后清除；所有可复现的接口命令见附录 E.3。
