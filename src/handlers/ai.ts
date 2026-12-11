/**
 * AI 分析处理器
 * 调用智谱 AI 对用户网络信息进行分析
 */

import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { Env } from '../../types/env';
import { errorResponse } from '../utils/response';

/** AI API 超时时间（毫秒） */
const AI_API_TIMEOUT = 30000;

/** 当前使用的智谱免费模型 */
export const AI_MODEL = 'GLM-4-Flash-250414';

/** AI 请求体最大字节数 */
export const AI_REQUEST_MAX_BYTES = 16_384;

const aiBodyLimit = bodyLimit({
  maxSize: AI_REQUEST_MAX_BYTES,
  onError: (c) => errorResponse(c, '请求数据过大', 413, 'PAYLOAD_TOO_LARGE'),
});

/**
 * 处理 AI 分析请求
 * 接收用户网络信息，调用智谱 AI 生成分析报告
 * @param c - Hono Context
 * @returns 流式响应，包含 AI 分析结果
 */
export async function analyze(c: Context<{ Bindings: Env }>) {
  try {
    const contentLength = Number(c.req.header('content-length') || 0);
    if (contentLength > AI_REQUEST_MAX_BYTES) {
      return errorResponse(c, '请求数据过大', 413, 'PAYLOAD_TOO_LARGE');
    }

    // 校验 JSON 请求体
    let userInfo: Record<string, unknown>;
    try {
      userInfo = await c.req.json<Record<string, unknown>>();
      if (!userInfo || typeof userInfo !== 'object' || Array.isArray(userInfo)) {
        return errorResponse(c, '无效的请求数据格式', 400, 'INVALID_PAYLOAD');
      }
    } catch {
      return errorResponse(c, '无效的 JSON 格式', 400, 'INVALID_JSON');
    }

    if (new TextEncoder().encode(JSON.stringify(userInfo)).byteLength > AI_REQUEST_MAX_BYTES) {
      return errorResponse(c, '请求数据过大', 413, 'PAYLOAD_TOO_LARGE');
    }

    const apiKey = c.env?.ZHIPU_API_KEY;

    if (!apiKey) {
      console.error('[AI] ZHIPU_API_KEY not configured');
      return errorResponse(c, 'AI 服务暂时不可用', 500, 'AI_UNAVAILABLE');
    }

    // 构建智谱 AI 请求
    const zhipuRequest = {
      model: AI_MODEL,
      messages: [
        {
          role: 'user',
          content: `你是一个非常"有梗"的网络分析助手。请根据以下JSON信息，用通俗易懂、极其俏皮的语言，对用户的网络情况进行一段简短的分析和总结。
          你的分析要"有态度"，可以根据用户的运营商（ISP）给出一些有趣的吐槽。不要使用markdown语法。
          信息如下：\n\n${JSON.stringify(userInfo, null, 2)}`,
        },
      ],
      stream: true,
      temperature: 1.0,
    };

    // 限制上游请求时长
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AI_API_TIMEOUT);

    let zhipuResponse: Response;
    try {
      zhipuResponse = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(zhipuRequest),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!zhipuResponse.ok) {
      // 详细错误仅写入日志，响应中不暴露上游信息
      const errorText = await zhipuResponse.text();
      console.error(`[AI] Zhipu API error: ${zhipuResponse.status} ${errorText}`);
      return errorResponse(c, 'AI 服务暂时不可用，请稍后重试', 502, 'AI_UPSTREAM_ERROR');
    }

    if (!zhipuResponse.body) {
      return errorResponse(c, 'AI 服务暂时不可用，请稍后重试', 502, 'AI_EMPTY_STREAM');
    }

    // 创建流式响应
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const writer = writable.getWriter();
    const reader = zhipuResponse.body.getReader();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    // 转发循环必须挂到 waitUntil：否则客户端断开或 Worker 提前回收时，
    // writer 会抛未处理的 rejection，响应也可能被截断。
    const pump = (async () => {
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          let boundary;
          while ((boundary = buffer.indexOf('\n')) !== -1) {
            const line = buffer.substring(0, boundary).trim();
            buffer = buffer.substring(boundary + 1);

            if (line.startsWith('data: ')) {
              const jsonStr = line.substring(6);
              if (jsonStr.trim() === '[DONE]') continue;

              try {
                const data = JSON.parse(jsonStr);
                const content = data.choices?.[0]?.delta?.content || '';
                if (content) {
                  await writer.write(encoder.encode(content));
                }
              } catch {
                // 忽略解析错误，继续处理下一个数据块
              }
            }
          }
        }
        await writer.close();
      } catch (error) {
        // 客户端提前关闭或上游中断：终止写入端并释放上游连接。
        console.warn('[AI] Stream interrupted:', error);
        await writer.abort(error).catch(() => undefined);
      } finally {
        // 上游未读完时主动取消，避免占用 Worker 的子请求配额。
        await reader.cancel().catch(() => undefined);
      }
    })();

    try {
      // 测试环境（app.request 无 ExecutionContext）会抛错，此时退化为普通的游离 Promise。
      c.executionCtx.waitUntil(pump);
    } catch {
      // 忽略：pump 自身已捕获全部异常，不会产生未处理的 rejection。
    }

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error: unknown) {
    // 对外隐藏内部错误细节
    console.error(`[AI] Error: ${error instanceof Error ? error.message : String(error)}`);
    return errorResponse(c, 'AI 分析服务出现异常', 500, 'AI_INTERNAL_ERROR');
  }
}

export async function analyzeWithBodyLimit(c: Context<{ Bindings: Env }>) {
  const limited = await aiBodyLimit(c, async () => {
    c.res = await analyze(c);
  });
  return limited ?? c.res;
}
