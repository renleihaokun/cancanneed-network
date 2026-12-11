# 测试指南

## 📋 测试概述

本项目使用 [Vitest 5](https://vitest.dev/) 作为测试框架，为核心 API 接口编写了单元测试。测试和覆盖率命令会通过 `scripts/run-vitest.mjs` 使用工作区内的 `.test-temp`，避免 Windows 受限环境下的 rename `EPERM`。

### 测试覆盖范围

| 测试文件 | 测试数量 | 测试内容 |
|----------|----------|----------|
| `ip.test.ts` | 9 | IP 信息查询接口 |
| `ping.test.ts` | 4 | Ping 健康检查接口 |
| `speed.test.ts` | 19 | 测速相关接口（上游 fetch 已 mock，覆盖完整字段与未翻译回退） |
| `ai.test.ts` | 19 | AI 分析接口（上游 fetch 已 mock，覆盖新/旧 POST 入口、限长边界和更多非法请求体） |
| `routes.test.ts` | 19 | 路由兼容性、双域名、Assets 回退、Analytics CSP 与错误处理 |
| `isp.test.ts` | 14 | ISP 识别与误判回归 |
| `liquid-glass.test.ts` | 6 | 前端布局/色调纯函数与静态资源引用 |
| **总计** | **90** | - |

> 所有测试都通过 `vi.stubGlobal('fetch', ...)` 隔离外网，断网环境也能稳定跑完。

---

## 🧱 工具链与 CI

- Node.js 24
- npm `10.9.2`（由 `packageManager` 固定）
- Vitest `5.1.2`；覆盖率 provider 为 `@vitest/coverage-v8`
- CI 在 PR 和 `main` push 时运行 `npm ci`、生产依赖审计、lint、typecheck、类型生成检查、测试、覆盖率与 Wrangler dry-run
- 生产部署后运行 `npm run smoke:production`，分别检查 `ip.nemui.cn` 与 `ipv4.4848488.xyz`

### 生产巡检记录要求

- 记录开始时间、最后成功轮次、轮询间隔、失败次数和覆盖范围。
- 如果最后成功轮次距离截止时间超过两个轮询间隔，任务只能标记为 `paused` 或 `failed`，不能标记为 `complete`。
- 截止时间之后的补检只能记录为 `post-deadline verification`，不能替代截止前的监控覆盖。

---

## 🚀 运行测试

### 运行所有测试

```bash
npm test
```

### 监听模式（文件变化时自动运行）

```bash
npm run test:watch
```

### 生成覆盖率报告

```bash
npm run test:coverage
```

### 审计生产依赖

```bash
npm run audit:prod
```

---

## 📁 测试文件结构

```
src/
├── __tests__/
│   ├── ip.test.ts           # IP 接口测试
│   ├── ping.test.ts         # Ping 接口测试
│   ├── speed.test.ts        # 测速接口测试（mock 上游）
│   ├── ai.test.ts           # AI 分析接口测试（mock 上游）
│   ├── routes.test.ts       # 路由兼容性与安全头测试
│   ├── isp.test.ts          # ISP 识别测试
│   └── liquid-glass.test.ts # 前端纯函数测试
├── handlers/
├── services/
├── routes/
└── ...
```

---

## 🧪 测试用例说明

### IP 接口测试 (`ip.test.ts`)

**正常情况测试：**
- ✅ 应返回 IP 信息
- ✅ 应返回正确的 IP 地址
- ✅ 应返回正确的 location 结构
- ✅ 应返回正确的 node 结构
- ✅ 应返回正确的 isp 结构
- ✅ rtt 应为数字类型

**异常情况测试：**
- ✅ 当没有 CF-Connecting-IP 时应返回默认 IP
- ✅ 应正确处理空的 CF-Connecting-IP
- ✅ 动态 IP 信息不应被公共缓存

### Ping 接口测试 (`ping.test.ts`)

- ✅ 应返回 pong
- ✅ 应返回正确的 Content-Type
- ✅ 应设置正确的缓存控制头
- ✅ 应设置 CORS 头（由 `/api/*` 中间件统一注入）

### 测速接口测试 (`speed.test.ts`)

- ✅ 保留 `iata`、`lat`、`lon`、`cca2` 字段
- ✅ 未命中城市映射时保留上游原文
- ✅ 上游缺少 `content-type` 时仍返回 JSON 媒体类型

**下载测速测试（上游 fetch 全部 mock）：**
- ✅ 应拒绝非 GET 请求
- ✅ 应处理 OPTIONS 预检请求
- ✅ 应拒绝无效的 bytes 参数
- ✅ 应拒绝带非数字后缀的 bytes 参数（`100abc` → 400）
- ✅ 应拒绝超出安全整数范围的 bytes 参数
- ✅ 应拒绝无效的 size 参数
- ✅ 应接受有效的 size 参数并转发给上游
- ✅ 应接受有效的 bytes 参数
- ✅ 应把上游错误映射为 502
- ✅ 应透传上游的 Content-Type 并禁止缓存
- ✅ 应设置正确的 CORS 头

**测速点列表测试：**
- ✅ 应返回并中文化测速点列表
- ✅ 应设置正确的缓存控制头
- ✅ 应在上游失败时返回 502
- ✅ 应在上游网络异常时返回 500
- ✅ 应调用 Cloudflare 测速点接口

### AI 分析接口测试 (`ai.test.ts`)

- ✅ `/api/analyze`、`/api/legacy?act=analyze` 和 `/?act=analyze` 的新旧 POST 入口兼容
- ✅ 16 KiB 边界值可通过，超过上限返回 413
- ✅ 无 `Content-Length` 的分块超大请求也被拒绝
- ✅ 布尔值、null、数组和超大请求体拒绝
- ✅ Hono 5 下非法 JSON 与流中断回归
- ✅ 请求使用 `GLM-4-Flash-250414` 免费模型

**正常情况测试：**
- ✅ 应转发流式文本并过滤 SSE 协议帧
- ✅ 应忽略无法解析的 SSE 数据块
- ✅ 应拒绝非 POST 请求

**异常情况测试：**
- ✅ 应拒绝无效的 JSON 格式
- ✅ 应拒绝空请求体
- ✅ 应拒绝非对象类型的请求体
- ✅ 应拒绝数组类型的请求体
- ✅ 应拒绝超大请求体（413）
- ✅ Content-Length 缺失时仍拒绝超大请求体
- ✅ 未配置 ZHIPU_API_KEY 时应返回 500
- ✅ 应把上游错误映射为 502 且不泄露细节
- ✅ 上游请求中断时应返回 500
- ✅ 上游返回空 body 时应返回 502

### Liquid Glass 静态资源测试 (`liquid-glass.test.ts`)

- ✅ CSS 中不存在指向缺失 SVG filter 定义的悬空引用
- ✅ 布局 UV、坐标归一化、移动面板可见性、色调分类与背景复杂度回归

### ISP 识别测试 (`isp.test.ts`)

- ✅ ASN 优先：中国电信 / 联通 / 移动
- ✅ 名称匹配：CHINANET、中国广电、教育网
- ✅ 回归：British Telecom / Telecom Italia 不会被判成中国电信
- ✅ 回归：Comcast Cable 不会被判成中国广电
- ✅ Google 与 Google Cloud、AWS、Azure、Cloudflare WARP
- ✅ 未命中规则时返回原始组织名

### 路由兼容性测试 (`routes.test.ts`)

**旧路由兼容测试：**
- ✅ 应重定向 /?act=get_ip_info 到 /api/legacy
- ✅ 应重定向 /?act=ping 到 /api/legacy
- ✅ 应重定向 /?act=speed_down 到 /api/legacy
- ✅ 应重定向 /?act=speed_locations 到 /api/legacy
- ✅ 应重定向 /?act=analyze 到 /api/legacy

**新路由与静态资源测试：**
- ✅ 应正确处理 /api/ip
- ✅ 应正确处理 /api/ping
- ✅ 两个公开域名均可直接访问完整 API 且不重定向
- ✅ 首页应交给 Workers Assets 且不包含动态 IP，并包含 Analytics CSP 来源
- ✅ 非 API 静态路径应回退到 Workers Assets

**错误处理测试：**
- ✅ 非 Error 异常能提取消息
- ✅ 独立应用的顶层错误返回统一 JSON 500

**404 处理测试：**
- ✅ 应返回 404 对于未知路由
- ✅ 应返回 404 对于不存在的页面

**安全响应头测试：**

- ✅ CSP 包含 `https://static.cloudflareinsights.com`
- ✅ CSP 的 `connect-src` 包含 `https://cloudflareinsights.com`
- ✅ 应设置 X-Content-Type-Options
- ✅ 应设置 X-Frame-Options
- ✅ 不应设置过时的 X-XSS-Protection
- ✅ 应设置 Referrer-Policy
- ✅ 应设置 CSP 与 Permissions-Policy

---

## 🔧 测试配置

### vitest.config.ts

```typescript
import { defineConfig } from 'vitest/config';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export default defineConfig({
  cacheDir: join(tmpdir(), 'cancanneed-network-vite'),
  test: {
    include: ['**/*.test.ts'],
    exclude: ['node_modules', 'dist'],
    environment: 'node',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
```

---

## 📝 编写新测试

### 测试文件命名规范

- 测试文件应放在 `src/__tests__/` 目录下
- 文件名格式：`<模块名>.test.ts`
- 例如：`ip.test.ts`、`ping.test.ts`

### 测试用例编写规范

```typescript
import { describe, it, expect } from 'vitest';
import app from '../app';

describe('模块名称', () => {
  describe('接口路径', () => {
    it('测试描述', async () => {
      // 1. 准备测试数据
      const res = await app.request('/api/xxx', {
        method: 'GET',
        headers: {
          'CF-Connecting-IP': '192.168.1.1',
        },
      });

      // 2. 验证响应状态码
      expect(res.status).toBe(200);

      // 3. 验证响应数据
      const data = await res.json();
      expect(data).toHaveProperty('ip');
    });
  });
});
```

### 常用断言方法

```typescript
// 相等比较
expect(value).toBe(expected);

// 包含属性
expect(object).toHaveProperty('key');

// 数组包含
expect(array).toContain(item);

// 类型检查
expect(typeof value).toBe('string');

// 数字比较
expect(number).toBeGreaterThanOrEqual(0);

// 响应状态码
expect(response.status).toBe(200);
```

---

## 🐛 调试测试

### 查看详细输出

```bash
npm test -- --reporter=verbose
```

### 运行特定测试文件

```bash
npm test -- ip.test.ts
```

### 运行特定测试用例

```bash
npm test -- -t "应返回 IP 信息"
```

### 测试临时目录与 Wrangler

`npm test`、`npm run test:watch` 和 `npm run test:coverage` 都会把 `TEMP`、`TMP`、`TMPDIR` 指向工作区内的 `.test-temp`。Wrangler 类型生成与 dry-run 通过 `scripts/run-wrangler.mjs` 使用隔离的工作区目录，不依赖用户主目录的写权限。

### 需要访问外网的接口怎么测

不要真的打外网。用 `vi.stubGlobal('fetch', ...)` 把上游换掉，断言我们自己的逻辑（参数校验、状态码映射、响应头、流式转发）：

```typescript
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../app';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('上游失败时应映射为 502', async () => {
  const fetchMock = vi.fn(async () => new Response('boom', { status: 503 }));
  vi.stubGlobal('fetch', fetchMock);

  const res = await app.request('/api/speed/download?bytes=1000000');
  expect(res.status).toBe(502);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
```

需要 bindings（比如 `ZHIPU_API_KEY`）时传给第三个参数：`app.request(path, init, { ZHIPU_API_KEY: 'test-key' })`。

---

## ✅ 最佳实践

1. **测试独立性**：每个测试用例应该独立运行，不依赖其他测试
2. **清晰的测试名称**：测试名称应该清楚地描述测试内容
3. **完整的断言**：验证响应状态码、响应头、响应数据
4. **边界条件**：测试正常情况和异常情况
5. **保持简单**：每个测试用例只测试一个功能点
6. **不碰外网**：任何 `fetch` 到第三方的逻辑都要 mock，保证离线可跑

---

## 📚 相关资源

- [Vitest 官方文档](https://vitest.dev/)
- [Hono 测试文档](https://hono.dev/docs/guides/testing)
- [Cloudflare Workers 测试](https://developers.cloudflare.com/workers/testing/)

---

**最后更新**: 2026-12-09
