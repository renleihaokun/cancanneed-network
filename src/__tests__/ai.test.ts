/**
 * AI 分析接口测试
 * 测试 /api/analyze 接口的正常和异常情况
 *
 * 全部通过 stubGlobal('fetch') 隔离智谱上游，离线也能稳定运行。
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../app';
import { AI_MODEL, AI_REQUEST_MAX_BYTES } from '../handlers/ai';
import type { Env } from '../../types/env';

const ENV: Env = { ZHIPU_API_KEY: 'test-key' };

function postJson(body: string, headers: Record<string, string> = {}) {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  };
}

/** 构造一个模拟智谱 SSE 流式响应。 */
function sseResponse(chunks: string[]) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
}

function stubFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(handler);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AI API', () => {
  describe('POST /api/analyze', () => {
    it('应拒绝非 POST 请求', async () => {
      const res = await app.request('/api/analyze', { method: 'GET' });

      expect(res.status).toBe(404);
    });

    it('应拒绝无效的 JSON 格式', async () => {
      const res = await app.request('/api/analyze', postJson('invalid json'), ENV);

      expect(res.status).toBe(400);
      const data = await res.json() as { error: { code: string; message: string } };
      expect(data.error.code).toBe('INVALID_JSON');
      expect(data.error.message).toContain('JSON');
    });

    it('应拒绝空请求体', async () => {
      const res = await app.request('/api/analyze', postJson(''), ENV);

      expect(res.status).toBe(400);
    });

    it('应拒绝非对象类型的请求体', async () => {
      const res = await app.request('/api/analyze', postJson(JSON.stringify('string value')), ENV);

      expect(res.status).toBe(400);
      const data = await res.json() as { error: { code: string; message: string } };
      expect(data.error.code).toBe('INVALID_PAYLOAD');
      expect(data.error.message).toContain('无效的请求数据格式');
    });

    it('应拒绝数组类型的请求体', async () => {
      const res = await app.request('/api/analyze', postJson(JSON.stringify([1, 2, 3])), ENV);

      expect(res.status).toBe(400);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('INVALID_PAYLOAD');
    });

    it('应拒绝超过上限一个字节的请求体', async () => {
      const fetchMock = stubFetch(async () => sseResponse(['data: [DONE]\n\n']));
      const base = JSON.stringify({ padding: '' });
      const padding = 'x'.repeat(AI_REQUEST_MAX_BYTES + 1 - new TextEncoder().encode(base).byteLength);
      const huge = JSON.stringify({ padding });
      expect(new TextEncoder().encode(huge).byteLength).toBe(AI_REQUEST_MAX_BYTES + 1);

      const res = await app.request('/api/analyze', postJson(huge, { Origin: 'https://example.com' }), ENV);

      expect(res.status).toBe(413);
      expect(res.headers.get('access-control-allow-origin')).toBe('*');
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('PAYLOAD_TOO_LARGE');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('应拒绝布尔值和 null 请求体', async () => {
      const fetchMock = stubFetch(async () => sseResponse(['data: [DONE]\n\n']));
      const boolRes = await app.request('/api/analyze', postJson('true'), ENV);
      const nullRes = await app.request('/api/analyze', postJson('null'), ENV);
      expect(boolRes.status).toBe(400);
      expect(nullRes.status).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    });
    it('Content-Length 未提供时也拒绝超大请求体', async () => {
      const fetchMock = stubFetch(async () => sseResponse(['data: [DONE]\n\n']));
      const huge = JSON.stringify({ padding: 'x'.repeat(20_000) });
      const res = await app.request('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: huge,
      }, ENV);
      expect(res.status).toBe(413);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('PAYLOAD_TOO_LARGE');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('请求体恰好达到上限时应继续处理', async () => {
      const fetchMock = stubFetch(async () => sseResponse(['data: [DONE]\n\n']));
      const base = JSON.stringify({ padding: '' });
      const padding = 'x'.repeat(AI_REQUEST_MAX_BYTES - new TextEncoder().encode(base).byteLength);
      const body = JSON.stringify({ padding });
      expect(new TextEncoder().encode(body).byteLength).toBe(AI_REQUEST_MAX_BYTES);

      const res = await app.request('/api/analyze', postJson(body), ENV);

      expect(res.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('未配置 ZHIPU_API_KEY 时应返回 500', async () => {
      const fetchMock = stubFetch(async () => sseResponse(['data: [DONE]\n\n']));

      const res = await app.request('/api/analyze', postJson(JSON.stringify({ isp: '测试' })), {});

      expect(res.status).toBe(500);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('AI_UNAVAILABLE');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('应把上游错误映射为 502 且不泄露细节', async () => {
      stubFetch(async () => new Response('{"error":"invalid api key"}', { status: 401 }));

      const res = await app.request('/api/analyze', postJson(JSON.stringify({ isp: '测试' })), ENV);

      expect(res.status).toBe(502);
      const data = await res.json() as { error: { code: string; message: string } };
      expect(data.error.code).toBe('AI_UPSTREAM_ERROR');
      expect(data.error.message).not.toContain('invalid api key');
    });

    it('应转发流式文本并过滤 SSE 协议帧', async () => {
      const fetchMock = stubFetch(async () => sseResponse([
        'data: {"choices":[{"delta":{"content":"你好"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"，网络"}}]}\n\n',
        'data: [DONE]\n\n',
      ]));

      const res = await app.request('/api/analyze', postJson(JSON.stringify({ isp: '测试' })), ENV);

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/plain');
      expect(res.headers.get('cache-control')).toContain('no-store');
      const text = await res.text();
      expect(text).toBe('你好，网络');
      expect(text).not.toContain('data:');
      expect(text).not.toContain('[DONE]');
      const [, init] = fetchMock.mock.calls[0] as [RequestInfo | URL, RequestInit | undefined];
      expect(JSON.parse(String(init?.body)).model).toBe(AI_MODEL);
    });

    it('应忽略无法解析的 SSE 数据块', async () => {
      stubFetch(async () => sseResponse([
        'data: not-json\n\n',
        'data: {"choices":[{"delta":{"content":"正常"}}]}\n\n',
      ]));

      const res = await app.request('/api/analyze', postJson(JSON.stringify({ isp: '测试' })), ENV);

      expect(res.status).toBe(200);
      expect(await res.text()).toBe('正常');
    });

    it('旧 POST /api/legacy?act=analyze 应保持流式响应', async () => {
      stubFetch(async () => sseResponse([
        'data: {"choices":[{"delta":{"content":"旧接口"}}]}' + String.fromCharCode(10,10),
        'data: [DONE]' + String.fromCharCode(10,10),
      ]));

      const res = await app.request('/api/legacy?act=analyze', postJson(JSON.stringify({ isp: '测试' })), ENV);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('旧接口');
    });

    it('旧 POST /api/legacy?act=analyze 应拒绝超大请求体', async () => {
      const fetchMock = stubFetch(async () => sseResponse(['data: [DONE]\n\n']));
      const huge = JSON.stringify({ padding: 'x'.repeat(20_000) });

      const res = await app.request('/api/legacy?act=analyze', postJson(huge, { Origin: 'https://example.com' }), ENV);

      expect(res.status).toBe(413);
      expect(res.headers.get('access-control-allow-origin')).toBe('*');
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('PAYLOAD_TOO_LARGE');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('旧 POST /?act=analyze 应保持流式响应', async () => {
      stubFetch(async () => sseResponse([
        'data: {"choices":[{"delta":{"content":"根路径旧接口"}}]}' + String.fromCharCode(10,10),
        'data: [DONE]' + String.fromCharCode(10,10),
      ]));

      const res = await app.request('/?act=analyze', postJson(JSON.stringify({ isp: '测试' })), ENV);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('根路径旧接口');
    });

    it('旧 POST /?act=analyze 应拒绝超大请求体', async () => {
      const fetchMock = stubFetch(async () => sseResponse(['data: [DONE]\n\n']));
      const huge = JSON.stringify({ padding: 'x'.repeat(20_000) });

      const res = await app.request('/?act=analyze', postJson(huge), ENV);

      expect(res.status).toBe(413);
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('PAYLOAD_TOO_LARGE');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('上游请求中断时应返回 500', async () => {
      stubFetch(async () => {
        throw new DOMException('The operation was aborted', 'AbortError');
      });

      const res = await app.request('/api/analyze', postJson(JSON.stringify({ isp: '测试' })), ENV);

      expect(res.status).toBe(500);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('AI_INTERNAL_ERROR');
    });

    it('上游返回空 body 时应返回 502', async () => {
      stubFetch(async () => new Response(null, { status: 200 }));

      const res = await app.request('/api/analyze', postJson(JSON.stringify({ isp: '测试' })), ENV);

      expect(res.status).toBe(502);
      const data = await res.json() as { error: { code: string } };
      expect(data.error.code).toBe('AI_EMPTY_STREAM');
    });
  });
});
