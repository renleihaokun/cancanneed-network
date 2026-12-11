/**
 * 测速接口测试
 * 测试 /api/speed/download 和 /api/speed/locations 接口
 *
 * 全部通过 stubGlobal('fetch') 隔离外网，离线也能稳定运行。
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../app';

const SPEED_UPSTREAM = 'https://speed.cloudflare.com/__down';
const LOCATIONS_UPSTREAM = 'https://speed.cloudflare.com/locations';

/** 记录 fetch 调用的桩，便于断言参数是否被正确转发。 */
function stubFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(handler);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function okDownloadResponse() {
  const body = new Uint8Array(16);
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': 'application/octet-stream',
      'content-length': String(body.byteLength),
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Speed API', () => {
  // 测试下载测速接口
  describe('GET /api/speed/download', () => {
    it('应拒绝非 GET 请求', async () => {
      const fetchMock = stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download', { method: 'POST' });

      // Hono 路由未注册 POST，返回 404；处理器自身的 405 分支是兜底。
      expect([404, 405]).toContain(res.status);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('应处理 OPTIONS 预检请求', async () => {
      const fetchMock = stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download', { method: 'OPTIONS' });

      expect(res.status).toBe(204);
      expect(res.headers.get('access-control-allow-methods')).toContain('GET');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('应拒绝无效的 bytes 参数', async () => {
      const fetchMock = stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download?bytes=-100', { method: 'GET' });

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data).toHaveProperty('error');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('应拒绝带非数字后缀的 bytes 参数', async () => {
      const fetchMock = stubFetch(async () => okDownloadResponse());

      // 旧实现用 parseInt 会把 100abc 静默当成 100，这里必须 400。
      const res = await app.request('/api/speed/download?bytes=100abc', { method: 'GET' });

      expect(res.status).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('应拒绝超出安全整数范围的 bytes 参数', async () => {
      const fetchMock = stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download?bytes=99999999999999999999', {
        method: 'GET',
      });

      expect(res.status).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('应拒绝无效的 size 参数', async () => {
      const fetchMock = stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download?size=invalid', { method: 'GET' });

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data).toHaveProperty('error');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('应接受有效的 size 参数并转发给上游', async () => {
      const fetchMock = stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download?size=10m', { method: 'GET' });

      expect(res.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain(SPEED_UPSTREAM);
      expect(url).toContain('bytes=10000000');
      expect(new Headers(init.headers).get('referer')).toBe('https://speed.cloudflare.com/');
    });

    it('应接受有效的 bytes 参数', async () => {
      const fetchMock = stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download?bytes=1000000', { method: 'GET' });

      expect(res.status).toBe(200);
      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url).toContain('bytes=1000000');
    });

    it('应把上游错误映射为 502', async () => {
      stubFetch(async () => new Response('upstream boom', { status: 503 }));

      const res = await app.request('/api/speed/download?bytes=1000000', { method: 'GET' });

      expect(res.status).toBe(502);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('SPEED_UPSTREAM_ERROR');
    });

    it('应透传上游的 Content-Type 并禁止缓存', async () => {
      stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download?bytes=1000000', { method: 'GET' });

      expect(res.headers.get('content-type')).toContain('application/octet-stream');
      expect(res.headers.get('cache-control')).toContain('no-store');
    });

    it('应设置正确的 CORS 头', async () => {
      stubFetch(async () => okDownloadResponse());

      const res = await app.request('/api/speed/download', { method: 'GET' });

      expect(res.headers.get('access-control-allow-origin')).toBe('*');
    });
  });

  // 测试测速点列表接口
  describe('GET /api/speed/locations', () => {
    it('应返回并中文化测速点列表', async () => {
      stubFetch(async () => new Response(
        JSON.stringify([
          { iata: 'NRT', lat: 35.772, lon: 140.393, cca2: 'JP', region: 'Asia Pacific', city: 'Tokyo' },
          { iata: 'FRA', lat: 50.026, lon: 8.543, cca2: 'DE', region: 'Europe', city: 'Frankfurt' },
          { iata: 'MTY', lat: 25.7785, lon: -100.107002, cca2: 'MX', region: 'North America', city: 'Monterrey' },
        ]),
        { headers: { 'content-type': 'application/json' } }
      ));

      const res = await app.request('/api/speed/locations', { method: 'GET' });

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('application/json');
      const data = await res.json() as Array<Record<string, unknown>>;
      expect(data).toEqual([
        { iata: 'NRT', lat: 35.772, lon: 140.393, cca2: 'JP', region: '亚洲', city: '东京' },
        { iata: 'FRA', lat: 50.026, lon: 8.543, cca2: 'DE', region: '欧洲', city: '法兰克福' },
        { iata: 'MTY', lat: 25.7785, lon: -100.107002, cca2: 'MX', region: '北美洲', city: '蒙特雷' },
      ]);
    });


    it('应保留完整的测速点字段', async () => {
      stubFetch(async () => new Response(
        JSON.stringify([{ iata: 'WLG', lat: -41.327, lon: 174.806, cca2: 'NZ', region: 'Oceania', city: 'Wellington' }]),
        { headers: { 'content-type': 'application/json' } }
      ));

      const res = await app.request('/api/speed/locations', { method: 'GET' });
      const data = await res.json() as Array<Record<string, unknown>>;
      expect(data[0]).toMatchObject({ iata: 'WLG', lat: -41.327, lon: 174.806, cca2: 'NZ', region: '大洋洲', city: 'Wellington' });
    });
    it('未命中中文化映射时保留上游城市原文', async () => {
      stubFetch(async () => new Response(
        JSON.stringify([{ iata: 'WLG', region: 'Oceania', city: 'Wellington' }]),
        { headers: { 'content-type': 'application/json' } }
      ));

      const res = await app.request('/api/speed/locations', { method: 'GET' });
      const data = await res.json() as Array<Record<string, unknown>>;
      expect(data[0].city).toBe('Wellington');
    });

    it('应接受缺少响应头 content-type 的上游响应', async () => {
      stubFetch(async () => new Response('[]'));

      const res = await app.request('/api/speed/locations', { method: 'GET' });

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('application/json');
    });
    it('应设置正确的缓存控制头', async () => {
      stubFetch(async () => new Response('[]', { headers: { 'content-type': 'application/json' } }));

      const res = await app.request('/api/speed/locations', { method: 'GET' });

      const cacheControl = res.headers.get('cache-control');
      expect(cacheControl).toContain('public');
      expect(cacheControl).toContain('max-age=3600');
    });

    it('应在上游失败时返回 502', async () => {
      stubFetch(async () => new Response('nope', { status: 500 }));

      const res = await app.request('/api/speed/locations', { method: 'GET' });

      expect(res.status).toBe(502);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('LOCATIONS_UPSTREAM_ERROR');
    });

    it('应在上游网络异常时返回 500', async () => {
      stubFetch(async () => {
        throw new TypeError('network down');
      });

      const res = await app.request('/api/speed/locations', { method: 'GET' });

      expect(res.status).toBe(500);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('LOCATIONS_INTERNAL_ERROR');
    });

    it('应调用 Cloudflare 测速点接口', async () => {
      const fetchMock = stubFetch(async () => new Response('[]', {
        headers: { 'content-type': 'application/json' },
      }));

      await app.request('/api/speed/locations', { method: 'GET' });

      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url).toBe(LOCATIONS_UPSTREAM);
    });
  });
});
