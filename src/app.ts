/**
 * Hono 应用实例
 * 配置中间件和路由
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from '../types/env';
import apiRoutes from './routes/api';
import pageRoutes from './routes/pages';

const app = new Hono<{ Bindings: Env }>();

/** 统一提取 Error 或非 Error 异常的可读信息。 */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self'",
  "img-src 'self' data: https://elaina.haokun.me",
  "connect-src 'self' https://ipv4.icanhazip.com https://ipv6.icanhazip.com https://ipapi.co https://haokun.me https://www.bilibili.com https://www.microsoft.com https://www.visa.cn https://www.google.com https://store.steampowered.com https://www.cloudflare.com https://cloudflareinsights.com",
].join('; ');

// 所有 Worker 响应统一增加安全头。
app.use('/*', async (c, next) => {
  await next();
  // Workers Assets 返回的响应头是 immutable guard，先包装成可修改响应。
  c.res = new Response(c.res.body, c.res);
  c.res.headers.set('X-Content-Type-Options', 'nosniff');
  c.res.headers.set('X-Frame-Options', 'DENY');
  c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.res.headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  c.res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
});

// 公开 API 的跨域策略
app.use('/api/*', cors({
  origin: '*', // 保持通配符，因为是公开 API
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  allowHeaders: ['Content-Type'],
  maxAge: 86400,
  exposeHeaders: ['Content-Length'],
}));

// 仅记录慢请求，避免 ping 轮询产生日志噪音
app.use('/*', async (c, next) => {
  const start = Date.now();
  await next();
  const duration = Date.now() - start;
  // 只记录慢请求（超过 1 秒）
  if (duration > 1000) {
    console.warn(`[Slow] ${c.req.method} ${c.req.path} - ${duration}ms`);
  }
});

// API 路由
app.route('/api', apiRoutes);

// 根路由只处理旧查询参数兼容和首页静态资源。
app.route('/', pageRoutes);

// 未知 API 返回 JSON；其他路径交给 Workers Assets。
app.notFound(async (c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Not Found' } }, 404);
  }

  if (c.env?.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }

  return c.json({ error: { code: 'NOT_FOUND', message: 'Not Found' } }, 404);
});

// 对外隐藏内部错误细节
app.onError((err: unknown, c) => {
  console.error(`[Error] ${errorMessage(err)}`);
  return c.json({ error: { code: 'INTERNAL_ERROR', message: '服务器内部错误，请稍后重试' } }, 500);
});

export default app;
