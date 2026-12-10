/**
 * Cloudflare Workers 环境变量类型定义。
 *
 * 绑定字段来自 wrangler 生成的 CloudflareBindings；
 * ASSETS 保留为可选，便于不依赖真实边缘绑定的单元测试。
 */
export type Env = Omit<CloudflareBindings, 'ASSETS'> & {
  /** 智谱 AI API Key */
  ZHIPU_API_KEY?: string;

  /** Cloudflare Workers 静态资源绑定（由 wrangler.toml 的 [assets] 自动提供） */
  ASSETS?: Fetcher;
};

/**
 * Cloudflare 请求对象中的 cf 属性类型
 */
export interface CfProperties {
  /** 数据中心代码 */
  colo?: string;
  /** 国家代码 */
  country?: string;
  /** 城市 */
  city?: string;
  /** 地区 */
  region?: string;
  /** ASN 编号 */
  asn?: number;
  /** ISP 组织名称 */
  asOrganization?: string;
  /** 客户端 TCP RTT */
  clientTcpRtt?: number;
  /** HTTP 协议版本 */
  httpProtocol?: string;
  /** TLS 协议版本，如 TLSv1.3 */
  tlsVersion?: string;
  /** TLS 加密套件名称，如 AEAD-AES128-GCM-SHA256 */
  tlsCipher?: string;
}

/**
 * L3 修复：定义包含 cf 属性的请求类型
 * 使用类型别名而不是接口继承，避免与 Cloudflare Workers 类型冲突
 */
export type RequestWithCf = Request & {
  cf?: CfProperties;
};

/**
 * IP 信息响应数据
 */
export interface IPInfo {
  ip: string;
  location: {
    country: string;
    region: string;
    city: string;
  };
  node: {
    code: string;
    name: string;
    iso: string | null;
  };
  asn: number;
  isp: {
    name: string;
    raw: string;
  };
  rtt: number;
}

/**
 * ISP 识别结果
 */
export interface ISPInfo {
  name: string;
  color: string;
  bg: string;
}

/**
 * 节点信息
 */
export interface ColoInfo {
  name: string;
  iso: string | null;
}
