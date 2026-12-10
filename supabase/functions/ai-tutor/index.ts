import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { logEvent } from '../_shared/logger.ts';
import { callOpenAiText } from '../_shared/openai.ts';
import { AiTutorRequestSchema } from '../_shared/schemas.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';
import { checkDailyRateLimit, estimateOpenAiCostUsd, recordAiUsage } from '../_shared/usage.ts';

const MODE_INSTRUCTIONS: Record<string, string> = {
  meaning: 'Giải thích rõ sắc thái nghĩa trong ngữ cảnh thương mại TOEIC và các nghĩa phụ phổ biến.',
  grammar: 'Phân tích cấu trúc ngữ pháp, giới từ đi kèm và bẫy thường gặp trong TOEIC Part 5 & Part 6.',
  compare: 'So sánh chi tiết sự khác biệt giữa các từ dễ nhầm lẫn (từ đồng nghĩa gần, ngữ cảnh dùng).',
  examples: 'Cung cấp các câu ví dụ chuẩn TOEIC Part 5/6/7 kèm dịch tiếng Việt sát nghĩa.',
  mistake_explain: 'Phân tích lý do sai đáp án và mẹo loại trừ đáp án nhiễu trong đề thi TOEIC.',
  dialogue: 'Tạo đoạn hội thoại TOEIC Part 3 ngắn gọn, thực tế nơi công sở kèm bản dịch.',
  general: 'Trả lời chính xác, súc tích và mang tính sư phạm cho người luyện thi TOEIC.',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: buildCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return errorResponse(req, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ POST.', 405);
  }

  const startedAt = Date.now();
  try {
    const { user, userClient, adminClient } = await requireAuthenticatedUser(req);
    const body = await req.json();
    const parsed = AiTutorRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(req, 'VALIDATION_ERROR', 'Nội dung yêu cầu AI Tutor không hợp lệ.', 400, parsed.error.flatten());
    }

    const dailyLimit = Number(Deno.env.get('AI_DAILY_TUTOR_LIMIT') ?? 50);
    const quota = await checkDailyRateLimit(adminClient, user.id, 'ai-tutor', dailyLimit);
    if (!quota.allowed) {
      await recordAiUsage(adminClient, {
        userId: user.id,
        feature: 'ai-tutor',
        provider: 'openai',
        modelOrVoice: Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini',
        status: 'rate_limited',
        latencyMs: Date.now() - startedAt,
        errorMessage: `Đã đạt giới hạn ${quota.limit} lượt/ngày.`,
      });
      return errorResponse(
        req,
        'RATE_LIMITED',
        `Bạn đã dùng hết ${quota.limit} lượt AI Tutor hôm nay. Vui lòng quay lại vào ngày mai.`,
        429,
        quota,
      );
    }

    let threadId = parsed.data.thread_id;
    if (!threadId) {
      const { data: newThread, error: threadErr } = await userClient
        .from('ai_tutor_threads')
        .insert({
          user_id: user.id,
          title: parsed.data.message.slice(0, 80),
          vocabulary_id: parsed.data.vocabulary_id ?? null,
          mode: parsed.data.mode,
        })
        .select('id')
        .single();

      if (threadErr || !newThread) {
        return errorResponse(req, 'DB_ERROR', threadErr?.message ?? 'Không thể tạo hội thoại AI Tutor.', 500);
      }
      threadId = newThread.id;
    }

    const { data: historyRows } = await userClient
      .from('ai_tutor_messages')
      .select('role, content')
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true })
      .limit(12);

    await userClient.from('ai_tutor_messages').insert({
      thread_id: threadId,
      user_id: user.id,
      role: 'user',
      content: parsed.data.message,
    });

    const systemPrompt = [
      'Bạn là Gia sư AI chuyên luyện thi TOEIC dành cho học viên Việt Nam.',
      `Chế độ hiện tại: ${parsed.data.mode}. ${MODE_INSTRUCTIONS[parsed.data.mode] ?? ''}`,
      parsed.data.context_word ? `Từ vựng trọng tâm: ${parsed.data.context_word}` : '',
      'Trả lời bằng tiếng Việt rõ ràng, có ví dụ tiếng Anh chuẩn TOEIC kèm phiên âm/dịch nghĩa khi hữu ích.',
    ]
      .filter(Boolean)
      .join('\n');

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
      ...((historyRows ?? []) as Array<{ role: 'user' | 'assistant'; content: string }>),
      { role: 'user', content: parsed.data.message },
    ];

    const aiRes = await callOpenAiText({ messages, temperature: 0.4, maxTokens: 900 });

    const { data: savedAssistant } = await userClient
      .from('ai_tutor_messages')
      .insert({
        thread_id: threadId,
        user_id: user.id,
        role: 'assistant',
        content: aiRes.data,
        tokens_used: aiRes.totalTokens,
      })
      .select('*')
      .single();

    await recordAiUsage(adminClient, {
      userId: user.id,
      feature: 'ai-tutor',
      provider: 'openai',
      modelOrVoice: aiRes.model,
      promptTokens: aiRes.promptTokens,
      completionTokens: aiRes.completionTokens,
      totalTokens: aiRes.totalTokens,
      estimatedCostUsd: estimateOpenAiCostUsd(aiRes.model, aiRes.promptTokens, aiRes.completionTokens),
      status: 'success',
      latencyMs: Date.now() - startedAt,
      metadata: { mode: parsed.data.mode, thread_id: threadId },
    });

    return jsonResponse(req, {
      ok: true,
      thread_id: threadId,
      message: savedAssistant,
      quota: { used: quota.used + 1, limit: quota.limit, remaining: Math.max(0, quota.limit - quota.used - 1) },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.startsWith('UNAUTHORIZED') ? 401 : msg.startsWith('PROVIDER_UNCONFIGURED') ? 503 : 500;
    logEvent('ai-tutor', 'error', 'unhandled_error', { message: msg });
    return errorResponse(req, 'AI_TUTOR_ERROR', msg, status);
  }
});
