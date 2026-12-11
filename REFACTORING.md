# 项目架构说明

## 当前结构

项目采用 Hono 5 + TypeScript 7 的 Cloudflare Worker 提供 API，界面由 Cloudflare Workers Assets 提供。静态页面不会嵌入访问者 IP，因此可以安全地由边缘网络缓存。

`run_worker_first = true` 是刻意保留的配置：所有请求先经过 Worker，从而让 CSP、安全响应头和 API 路由使用同一套中间件。关闭该选项后，直接命中的静态资源会绕过 Worker；如果未来为了静态资源性能改为 `false`，必须用 Workers `_headers` 或等效机制重新保证 CSP 与安全头，并重新验证两套域名。

```text
cancanneed-network/
├── public/
│   ├── index.html          # Bento 仪表盘语义结构
│   ├── styles.css          # 设计 token、主题与响应式布局
│   ├── app.js              # IP、Ping、测速和 AI 前端逻辑
│   ├── liquid-app.js       # Liquid Glass 交互入口
│   ├── liquid-glass.js     # Liquid Glass 渲染与纯函数
│   ├── liquid-glass.css    # Liquid Glass 表面样式
│   └── favicon.svg
├── src/
│   ├── index.ts            # Worker 入口
│   ├── app.ts              # Hono、中间件、Assets 回退
│   ├── routes/             # API 与旧查询参数兼容路由
│   ├── handlers/           # IP、Ping、测速和 AI 处理器
│   ├── services/           # ISP 与 Cloudflare 节点识别
│   ├── utils/              # 响应及测速点本地化
│   └── __tests__/          # Vitest 5 测试
├── types/env.ts            # 在生成的 CloudflareBindings 上合并项目类型
├── worker-configuration.d.ts # wrangler types 生成的绑定与运行时类型
└── wrangler.toml           # Worker 和 Assets 配置
```

## 请求流

1. `/api/*` 由 Hono API 路由处理。
2. 根路径上的 `?act=` 请求重定向到 `/api/legacy`，保持旧接口兼容。
3. 其余请求通过 `env.ASSETS.fetch()` 交给 Workers Assets。
4. 页面加载后调用 `/api/ip` 获取当前访问者数据；动态接口均使用 `no-store`。
5. `run_worker_first = true` 让 Worker、API 和 Assets 响应都经过同一套安全头中间件。
6. AI 的 `/api/analyze`、`/api/legacy?act=analyze` 和 `/?act=analyze` 在解析 JSON 前统一执行 16 KiB `bodyLimit`。

## 前端约束

- 使用原生 HTML、CSS 和 ES Modules，不依赖 UI 框架、图标库或外部字体。
- 不使用内联事件、`innerHTML` 或重叠的 `setInterval` 网络请求。
- AI 响应按 `text/plain` 读取并通过文本节点增量写入。
- 随机背景属于非关键装饰资源，失败时保留渐变背景，不阻塞网络数据。
- 所有主要控件支持键盘焦点，动画遵循 `prefers-reduced-motion`。

## 开发与验证

```bash
npm ci
npm run dev
npm run typecheck
npm test
npm run lint
npm run types:check
npm run test:coverage
npm run deploy:dry-run
```

部署前需要在 Cloudflare 中配置 `ZHIPU_API_KEY`。AI 当前调用智谱免费模型 `GLM-4-Flash-250414`，没有付费模型兜底；`ASSETS` binding 由 `wrangler.toml` 的 `[assets]` 自动提供。

## 添加功能

- 新 API：在 `src/handlers/` 添加处理器，并在 `src/routes/api.ts` 注册。
- 新网络字段：更新 `types/env.ts`、IP handler 和 `public/app.js`。
- 新视觉组件：修改 `public/index.html` 与 `public/styles.css`。
- 新 ISP/节点规则：修改对应 service，并添加单元测试。
