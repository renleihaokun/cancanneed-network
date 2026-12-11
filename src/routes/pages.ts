/**
 * 页面与旧版查询参数兼容路由。
 * 实际 UI 由 Workers Assets 提供，避免在 HTML 中缓存访问者信息。
 */

import { Hono, type Context } from 'hono';
import type { Env } from '../../types/env';
import { analyzeWithBodyLimit } from '../handlers/ai';

const pages = new Hono<{ Bindings: Env }>();

function serveAsset(c: Context<{ Bindings: Env }>) {
  if (!c.env?.ASSETS) {
    return c.json({ error: { code: 'ASSETS_UNAVAILABLE', message: '静态资源服务不可用' } }, 503);
  }
  return c.env.ASSETS.fetch(c.req.raw);
}

pages.get('/', async (c) => {
  const action = c.req.query('act');
  if (action) {
    const url = new URL(c.req.url);
    url.pathname = '/api/legacy';
    return c.redirect(url.toString(), 302);
  }

  return serveAsset(c);
});

pages.post('/', async (c) => {
  if (c.req.query('act') === 'analyze') {
    return analyzeWithBodyLimit(c);
  }

  return c.json({ error: { code: 'UNKNOWN_ACTION', message: 'Unknown action' } }, 400);
});

export default pages;
