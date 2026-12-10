/**
 * 测速处理器
 * 处理下载带宽测速和测速点列表查询
 */

import type { Context } from 'hono';
import { errorResponse } from '../utils/response';
import { localizeSpeedLocations } from '../utils/speed-locale-maps';

/** 测速下载最小字节数 */
const SPEED_MIN_BYTES = 1_000_000;

/** 测速下载最大字节数 */
const SPEED_MAX_BYTES = 200_000_000;

/**
 * 解析测速大小参数
 * @param param - 大小参数（如 "10m", "50mb", "1g"）
 * @returns 字节数，无效返回 null
 */
function parseSpeedSizeParam(param: string): number | null {
  const s = String(param || '').trim();
  if (!s) return 10_000_000;

  const match = s.match(/^(\d+)([a-z]{0,2})$/i);
  if (!match) return null;

  const size = parseInt(match[1], 10);
  if (!Number.isFinite(size) || size <= 0) return null;

  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    k: 1000,
    kb: 1000,
    m: 1_000_000,
    mb: 1_000_000,
    g: 1_000_000_000,
    gb: 1_000_000_000,
  };

  return size * (multipliers[unit] ?? 1);
}

/**
 * 处理下载测速请求
 * 代理 Cloudflare 的 __down 接口进行带宽测速
 * @param c - Hono Context
 * @returns 测速数据流响应
 */
export async function download(c: Context) {
  const request = c.req.raw;

  // CORS 统一由 app.ts 的 /api/* 中间件处理，这里不再重复设置响应头。
  // 仅允许 GET 请求
  if (request.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const url = new URL(request.url);
  const rawBytes = url.searchParams.get('bytes');
  let bytes: number;

  // 解析下载字节数：必须是纯正整数，避免 parseInt("100abc") 被静默当成 100
  if (rawBytes != null && rawBytes !== '') {
    const trimmedBytes = rawBytes.trim();
    if (!/^\d+$/.test(trimmedBytes)) {
      return errorResponse(c, 'bytes 需为正整数', 400, 'INVALID_BYTES');
    }
    bytes = Number(trimmedBytes);
    if (!Number.isSafeInteger(bytes) || bytes <= 0) {
      return errorResponse(c, 'bytes 无效', 400, 'INVALID_BYTES');
    }
  } else {
    const sizeParam = url.searchParams.get('size') || '10mb';
    const parsed = parseSpeedSizeParam(sizeParam);
    if (parsed == null) {
      return errorResponse(c, 'size 格式不正确，例如 10m、50mb、1g', 400, 'INVALID_SIZE');
    }
    bytes = parsed;
  }

  // 限制字节数范围
  bytes = Math.min(Math.max(bytes, SPEED_MIN_BYTES), SPEED_MAX_BYTES);

  // 代理 Cloudflare 测速接口
  const targetUrl = `https://speed.cloudflare.com/__down?bytes=${bytes}`;
  const headers = new Headers();
  headers.set('referer', 'https://speed.cloudflare.com/');

  const upstream = await fetch(targetUrl, { method: 'GET', headers, redirect: 'follow' });

  if (!upstream.ok) {
    await upstream.body?.cancel();
    console.error(`[Speed] Upstream error: ${upstream.status}`);
    return errorResponse(c, '上游测速源错误', 502, 'SPEED_UPSTREAM_ERROR');
  }

  // 构建响应头
  const out = new Headers();
  const ct = upstream.headers.get('content-type');
  if (ct) out.set('content-type', ct);
  const contentLength = upstream.headers.get('content-length');
  if (contentLength) out.set('content-length', contentLength);
  out.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  return new Response(upstream.body, { status: upstream.status, headers: out });
}

/**
 * 获取测速点列表
 * 从 Cloudflare 获取测速点并翻译为中文
 * @param c - Hono Context
 * @returns 测速点列表 JSON 响应
 */
export async function locations(c: Context) {
  try {
    const response = await fetch('https://speed.cloudflare.com/locations', {
      headers: { referer: 'https://speed.cloudflare.com/' },
    });

    if (!response.ok) {
      console.error(`[Speed] Locations fetch failed: ${response.status}`);
      return errorResponse(c, '上游 locations 失败', 502, 'LOCATIONS_UPSTREAM_ERROR');
    }

    const locations = await response.json() as Array<{ region?: string; city?: string }>;
    localizeSpeedLocations(locations);

    return new Response(JSON.stringify(locations, null, 2), {
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (e: unknown) {
    console.error(`[Speed] Locations error: ${e instanceof Error ? e.message : String(e)}`);
    return errorResponse(c, '测速节点服务暂时不可用', 500, 'LOCATIONS_INTERNAL_ERROR');
  }
}
