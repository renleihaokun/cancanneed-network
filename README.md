# cancanneed_network
看看你的  
网！

### 主站与备用站

- 主站：[https://ip.nemui.cn](https://ip.nemui.cn)
- 备用站：[https://ipv4.4848488.xyz](https://ipv4.4848488.xyz)

两个域名都直接提供完整页面和 API，不做互相跳转。

### 如需使用 AI 功能，请先在 Cloudflare Workers secrets 中配置 `ZHIPU_API_KEY="你的密钥"`

---

## 📚 API 文档

本工具提供了一套 RESTful API 接口，用于获取客户端连接的详细网络信息。

### 🔄 路由说明

**新路由（推荐）**：使用 RESTful 风格的路由，更加规范和清晰。

**旧路由兼容**：旧的 `/?act=xxx` 路由仍然可用。GET 请求先重定向到 `/api/legacy?act=xxx`，再由兼容处理器分发；`analyze` 旧接口必须使用 POST。

---

### 1️⃣ 获取 IP 信息

**接口地址**: `/api/ip`

**请求方式**: `GET`

**返回格式**: `JSON`

**示例请求**:
```bash
curl "https://ip.nemui.cn/api/ip"
```

**响应示例**:
```json
{
  "ip": "0.0.0.0",
  "location": {
    "country": "JP",
    "region": "Tokyo",
    "city": "Tokyo"
  },
  "node": {
    "code": "NRT",
    "name": "东京",
    "iso": "jp"
  },
  "asn": 45102,
  "isp": {
    "name": "Shiodome Sumitomo Blog 1-9-2 TOKYO",
    "raw": "Shiodome Sumitomo Blog 1-9-2 TOKYO"
  },
  "rtt": 50
}
```

| 字段 | 类型 | 描述 |
| :--- | :--- | :--- |
| `ip` | String | 客户端连接到 Cloudflare 的 IP 地址 |
| `location.country` | String | 客户端所属国家/地区代码 |
| `location.region` | String | 客户端所属区域/州/省 |
| `location.city` | String | 客户端所属城市 |
| `node.code` | String | Cloudflare 数据中心三字码 (如 LAX, NRT, HKG) |
| `node.name` | String | 数据中心所在城市中文名 |
| `node.iso` | String | 所在国家/地区 ISO 代码 (用于显示国旗) |
| `asn` | Number | 自治系统号 (ASN) |
| `isp.name` | String | 识别后的 ISP 中文名称 |
| `isp.raw` | String | 原始 ISP 组织名称 |
| `rtt` | Number | 客户端到 Cloudflare 边缘节点的连接往返延迟 (ms)(http/3会返回0且修不了一点) |

---

### 2️⃣ Ping 健康检查

**接口地址**: `/api/ping`

**请求方式**: `GET`

**返回格式**: `Text`

**示例请求**:
```bash
curl "https://ip.nemui.cn/api/ping"
```

**响应示例**:

```text
pong
```

**用途**: 用于检测服务是否正常运行，或测量延迟。

---

### 3️⃣ 下载带宽测速

**接口地址**: `/api/speed/download`

**请求方式**: `GET`

**参数说明**:

| 参数 | 类型 | 必填 | 默认值 | 描述 |
| :--- | :--- | :--- | :--- | :--- |
| `size` | String | 否 | `10m` | 下载大小，支持格式：`10m`、`50mb`、`1g` |
| `bytes` | Number | 否 | - | 下载字节数（优先级高于 size） |

**示例请求**:
```bash
# 使用 size 参数
curl "https://ip.nemui.cn/api/speed/download?size=50m"

# 使用 bytes 参数
curl "https://ip.nemui.cn/api/speed/download?bytes=50000000"
```

**响应**: 返回指定大小的随机数据流，用于测量下载速度。

**限制**:

- 最小下载量：1 MB
- 最大下载量：200 MB
- 这是公开代理端点，请勿用于持续压测或批量滥用

---

### 4️⃣ 获取测速点列表

**接口地址**: `/api/speed/locations`

**请求方式**: `GET`

**返回格式**: `JSON`

**示例请求**:
```bash
curl "https://ip.nemui.cn/api/speed/locations"
```

**响应示例**:
```json
[
  {
    "iata": "NRT",
    "lat": 35.772,
    "lon": 140.393,
    "cca2": "JP",
    "region": "亚洲",
    "city": "东京"
  },
  {
    "iata": "LAX",
    "lat": 33.9425,
    "lon": -118.408,
    "cca2": "US",
    "region": "北美洲",
    "city": "洛杉矶"
  }
]
```

**用途**: 获取 Cloudflare 全球测速点列表，保留 `iata`、经纬度、国家代码等字段，并尽可能把 `region`、`city` 翻译为中文；未命中映射时保留上游英文。

---

### 5️⃣ AI 分析

**接口地址**: `/api/analyze`

**请求方式**: `POST`

**请求头**: `Content-Type: application/json`

**请求体参数**:

| 参数 | 类型 | 必填 | 描述 |
| :--- | :--- | :--- | :--- |
| `connection_ip` | String | 是 | 客户端 IP 地址 |
| `ipv4_address` | String | 否 | IPv4 地址 |
| `ipv6_address` | String | 否 | IPv6 地址 |
| `isp` | String | 是 | 运营商名称 |
| `cf_location` | String | 否 | Cloudflare 归属地 |
| `api_location` | String | 否 | API 归属地 |
| `latency` | String | 否 | 连接延迟 |
| `node` | String | 否 | 接入节点信息 |

**示例请求**:
```bash
curl -X POST "https://ip.nemui.cn/api/analyze" \
  -H "Content-Type: application/json" \
  -d '{
    "connection_ip": "192.168.1.1",
    "isp": "中国电信",
    "cf_location": "上海, 中国",
    "latency": "50 ms",
    "node": "上海 (PVG)"
  }'
```

**响应**: 返回 `text/plain` 流式文本，包含 AI 分析结果。

**模型与费用**:
- 当前模型：`GLM-4-Flash-250414`。
- 当前配置使用智谱免费模型，没有付费模型兜底，也不需要为 AI 功能充值。
- 免费额度和模型策略由上游控制；如果智谱调整政策，项目需要同步更新代码与文档。

**前置条件**: 需要在 Cloudflare Workers 环境变量中配置 `ZHIPU_API_KEY`。

---

## 🔄 路由对照表

| 旧路由 | 新路由 | 说明 |
| :--- | :--- | :--- |
| `/?act=get_ip_info` | `/api/ip` | 经 `/api/legacy` 分发 |
| `/?act=ping` | `/api/ping` | 经 `/api/legacy` 分发 |
| `/?act=speed_down` | `/api/speed/download` | 经 `/api/legacy` 分发 |
| `/?act=speed_locations` | `/api/speed/locations` | 经 `/api/legacy` 分发 |
| `/?act=analyze` | `/api/analyze` | POST；经 `/api/legacy` 分发 |

**注意**: `/?act=xxx` 会先重定向到 `/api/legacy?act=xxx`，由兼容处理器分发。`analyze` 的旧接口必须使用 POST。新代码建议直接使用 `/api/*`。

---

## 🔒 运行与安全说明

- `/api/speed/download` 是公开代理端点，最大单次下载 200 MB；请勿用于持续压测或批量滥用。
- `/api/analyze` 使用 `GLM-4-Flash-250414` 免费模型，不设应用层限流；如果未来切换为付费模型，应先在 Cloudflare WAF/Rate Limiting 或 Worker 层增加配额保护。
- 页面会访问 icanhazip、ipapi.co 和 Cloudflare；详细数据流见 [`docs/PRIVACY.md`](docs/PRIVACY.md)。
- 线上部署后运行 `npm run smoke:production` 检查主站与备用站。

## 📚 仓库文档

- [架构说明](REFACTORING.md)
- [测试指南](TESTING.md)
- [贡献指南](CONTRIBUTING.md)
- [隐私说明](docs/PRIVACY.md)
- [故障排查](docs/TROUBLESHOOTING.md)
- [历史审查记录](CODE_REVIEW_FIXES.md)
- [Liquid Glass 调研](docs/research/LIQUID_GLASS_SURVEY.md)

---

## 🧰 工具链

- Node.js 24
- npm `10.9.2`（`packageManager` 固定）
- Hono `5.0.0`
- Vitest `5.1.2` + `@vitest/coverage-v8` `5.1.2`
- Wrangler `4.172.1`
- TypeScript `7.0.2`
- Worker 运行时类型由 `wrangler types` 生成到 `worker-configuration.d.ts`

## 🛠️ 本地开发

```bash
# 按 lockfile 安装依赖
npm ci

# 本地开发
npm run dev

# 轻量检查 + 测试
npm run lint
npm run typecheck
npm run types:check
npm test
npm run test:coverage
npm run audit:prod

# 部署前检查
npm run deploy:check

# 部署到 Cloudflare
npm run deploy
```

---

## 📝 更新日志

### 2026-12-11
- AI POST 入口统一增加 16 KiB 请求体上限，兼容新旧路由
- 补充免费 GLM 模型说明与无付费兜底策略
- 清理 Liquid Glass 未定义的 SVG 滤镜引用
- 补充 Monterrey 中文翻译与 CI 生产依赖审计

### 2026-12-09
- 升级 Hono 5、Vitest 5、Wrangler 4、TypeScript 7 与 Workers 类型
- 修复 Cloudflare Web Analytics 的 CSP 白名单
- 增加 CI、部署前检查与双域名生产 smoke test
- 统一文档、隐私说明、故障排查和测试覆盖

### 2026-11-14
- 修复 `package-lock.json` 与 `package.json` 不同步导致的 Cloudflare 构建失败
- 移除未使用的 `@cloudflare/vitest-pool-workers`

### 2026-07-31
- 前端迁移至 Cloudflare Workers Assets，页面与访问者数据彻底分离
- 全新响应式 Liquid Glass 三卡界面，保留全屏随机图背景
- 加入背景区域自适应玻璃材质、无障碍交互、串行 Ping 和测速进度
- AI 改为安全的纯文本流式渲染
- 清理误提交的 `.wrangler` 构建缓存与旧版 JavaScript
- 修复动态 IP 信息的公共缓存风险并增加 CSP

### 2026-06-10
- 重构项目架构，使用 Hono 框架
- 引入 TypeScript，提高代码质量
- 实现 RESTful API 路由
- 保持旧路由向后兼容
- 添加自动化测试
