import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.50.0';

export interface UsageLogInput {
  userId: string;
  feature: string;
  provider: 'openai' | 'azure_tts' | 'azure_pronunciation';
  modelOrVoice: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  audioSeconds?: number;
  charactersCount?: number;
  estimatedCostUsd?: number;
  status: 'success' | 'error' | 'rate_limited' | 'unconfigured';
  latencyMs: number;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}

export async function recordAiUsage(adminClient: SupabaseClient, input: UsageLogInput): Promise<void> {
  await adminClient.from('ai_usage_logs').insert({
    user_id: input.userId,
    feature: input.feature,
    provider: input.provider,
    model_or_voice: input.modelOrVoice,
    prompt_tokens: input.promptTokens ?? 0,
    completion_tokens: input.completionTokens ?? 0,
    total_tokens: input.totalTokens ?? (input.promptTokens ?? 0) + (input.completionTokens ?? 0),
    audio_seconds: input.audioSeconds ?? 0,
    characters_count: input.charactersCount ?? 0,
    estimated_cost_usd: input.estimatedCostUsd ?? 0,
    status: input.status,
    latency_ms: input.latencyMs,
    error_message: input.errorMessage ?? null,
    metadata: input.metadata ?? {},
  });
}

export async function checkDailyRateLimit(
  adminClient: SupabaseClient,
  userId: string,
  feature: string,
  dailyLimit: number,
): Promise<{ allowed: boolean; used: number; limit: number }> {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);

  const { count, error } = await adminClient
    .from('ai_usage_logs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('feature', feature)
    .eq('status', 'success')
    .gte('created_at', since.toISOString());

  if (error) {
    return { allowed: true, used: 0, limit: dailyLimit };
  }

  const used = count ?? 0;
  return { allowed: used < dailyLimit, used, limit: dailyLimit };
}

export function estimateOpenAiCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  const isMini = model.includes('mini');
  const inputRate = isMini ? 0.00000015 : 0.0000025;
  const outputRate = isMini ? 0.0000006 : 0.00001;
  return Number((promptTokens * inputRate + completionTokens * outputRate).toFixed(6));
}
