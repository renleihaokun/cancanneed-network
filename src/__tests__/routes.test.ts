/**
 * 路由兼容性测试
 * 测试旧路由（/?act=xxx）的重定向功能
 */

import { describe, it, expect } from 'vitest';
import app, { errorMessage } from '../app';
import { Hono } from 'hono';

describe('路由兼容性', () => {
  // 测试旧路由重定向
  describe('旧路由兼容', () => {
    it('应重定向 /?act=get_ip_info 到 /api/legacy', async () => {
      const res = await app.request('/?act=get_ip_info', {
        method: 'GET',
      });

      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toContain('/api/legacy?act=get_ip_info');
    });

    it('应重定向 /?act=ping 到 /api/legacy', async () => {
      const res = await app.request('/?act=ping', {
        method: 'GET',
      });

      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toContain('/api/legacy?act=ping');
    });

    it('应重定向 /?act=speed_down 到 /api/legacy', async () => {
      const res = await app.request('/?act=speed_down', {
        method: 'GET',
      });

      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toContain('/api/legacy?act=speed_down');
    });

    it('应重定向 /?act=speed_locations 到 /api/legacy', async () => {
      const res = await app.request('/?act=speed_locations', {
        method: 'GET',
      });

      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toContain('/api/legacy?act=speed_locations');
    });

    it('应重定向 /?act=analyze 到 /api/legacy', async () => {
      const res = await app.request('/?act=analyze', {
        method: 'GET',
      });

      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toContain('/api/legacy?act=analyze');
    });
  });

  // 测试新路由
  describe('新路由', () => {
    it('应正确处理 /api/ip', async () => {
      const res = await app.request('/api/ip', {
        method: 'GET',
      });

      expect(res.status).toBe(200);
    });

    it('应正确处理 /api/ping', async () => {
      const res = await app.request('/api/ping', {
        method: 'GET',
      });

      expect(res.status).toBe(200);
    });

    it('两个公开域名均可直接访问完整 API 且不重定向', async () => {
      for (const origin of ['https://ip.nemui.cn', 'https://ipv4.4848488.xyz']) {
        const res = await app.request(origin + '/api/ip', {
          method: 'GET',
          headers: { host: new URL(origin).host },
        });
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('application/json');
        expect(res.headers.get('location')).toBeNull();
      }
    });

    it('首页应交给 Workers Assets 且不包含动态 IP', async () => {
      const assets = {
        fetch: async () => new Response('<!doctype html><title>静态首页</title>', {
          headers: { 'Content-Type': 'text/html;charset=UTF-8' },
        }),
      } as unknown as Fetcher;

      const res = await app.request('/', {}, { ASSETS: assets });
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('静态首页');
      const csp = res.headers.get('content-security-policy') || '';
      expect(csp).toContain("script-src 'self' https://static.cloudflareinsights.com");
      expect(csp).toContain('https://cloudflareinsights.com');
    });

    it('非 API 静态路径应回退到 Workers Assets', async () => {
      const assets = {
        fetch: async (request: Request) => new Response(new URL(request.url).pathname),
      } as unknown as Fetcher;

      const res = await app.request('/styles.css', {}, { ASSETS: assets });
      expect(await res.text()).toBe('/styles.css');
    });
  });

  // 测试 404 处理
  describe('404 处理', () => {
    it('应返回 404 对于未知路由', async () => {
      const res = await app.request('/api/unknown', {
        method: 'GET',
      });

      expect(res.status).toBe(404);
      const data = await res.json() as { error: { code: string; message: string } };
      expect(data).toHaveProperty('error');
      expect(data.error.code).toBe('NOT_FOUND');
    });

    it('应返回 404 对于不存在的页面', async () => {
      const res = await app.request('/nonexistent', {
        method: 'GET',
      });

      expect(res.status).toBe(404);
    });
  });

  // 测试安全响应头
  describe('错误处理', () => {
    it('非 Error 异常也能正确提取消息', () => {
      expect(errorMessage('non-error failure')).toBe('non-error failure');
      expect(errorMessage(42)).toBe('42');
      expect(errorMessage(new Error('normal failure'))).toBe('normal failure');
    });

    it('独立应用的非 Error 异常返回统一 JSON 500', async () => {
      const isolated = new Hono();
      isolated.get('/boom', () => {
        throw 'non-error failure';
      });
      isolated.onError((err: unknown, c) => {
        expect(errorMessage(err)).toBe('non-error failure');
        return c.json({ error: { code: 'INTERNAL_ERROR' } }, 500);
      });
      const res = await isolated.request('/boom');
      expect(res.status).toBe(500);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('INTERNAL_ERROR');
    });
  });

  describe('安全响应头', () => {
    it('应设置 X-Content-Type-Options', async () => {
      const res = await app.request('/api/ping', {
        method: 'GET',
      });

      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    });

    it('应设置 X-Frame-Options', async () => {
      const res = await app.request('/api/ping', {
        method: 'GET',
      });

      expect(res.headers.get('x-frame-options')).toBe('DENY');
    });

    it('不应设置过时的 X-XSS-Protection', async () => {
      const res = await app.request('/api/ping', {
        method: 'GET',
      });

      expect(res.headers.get('x-xss-protection')).toBeNull();
    });

    it('应设置 Referrer-Policy', async () => {
      const res = await app.request('/api/ping', {
        method: 'GET',
      });

      expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    });

    it('应设置完整的安全响应头', async () => {
      const res = await app.request('/api/ping');
      const csp = res.headers.get('content-security-policy') || '';
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain('https://static.cloudflareinsights.com');
      expect(csp).toContain("script-src 'self' https://static.cloudflareinsights.com");
      expect(csp).toContain('connect-src');
      expect(csp).toContain('https://cloudflareinsights.com');
      expect(res.headers.get('permissions-policy')).toContain('geolocation=()');
    });
  });
});
