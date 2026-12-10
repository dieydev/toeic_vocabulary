export interface OpenAiJsonCallResult<T> {
  data: T;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  model: string;
}

export async function callOpenAiJson<T>(options: {
  systemPrompt: string;
  userPrompt: string;
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  temperature?: number;
  timeoutMs?: number;
}): Promise<OpenAiJsonCallResult<T>> {
  const apiKey = Deno.env.get('OPENAI_API_KEY');
  const model = Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini';

  if (!apiKey || apiKey === 'your-openai-api-key') {
    throw new Error('PROVIDER_UNCONFIGURED: OPENAI_API_KEY chưa được cấu hình trên Supabase Secrets.');
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(options.timeoutMs ?? 28_000),
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: options.temperature ?? 0.2,
      messages: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.userPrompt },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: options.schemaName,
          strict: true,
          schema: options.jsonSchema,
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OPENAI_API_ERROR (${res.status}): ${errText.slice(0, 400)}`);
  }

  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error('OPENAI_INVALID_RESPONSE: Không nhận được nội dung JSON từ OpenAI.');
  }

  let parsed: T;
  try {
    parsed = JSON.parse(content) as T;
  } catch {
    throw new Error('OPENAI_JSON_PARSE_ERROR: OpenAI trả về dữ liệu không phải JSON hợp lệ.');
  }

  return {
    data: parsed,
    promptTokens: Number(json?.usage?.prompt_tokens ?? 0),
    completionTokens: Number(json?.usage?.completion_tokens ?? 0),
    totalTokens: Number(json?.usage?.total_tokens ?? 0),
    model,
  };
}

export async function callOpenAiText(options: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<OpenAiJsonCallResult<string>> {
  const apiKey = Deno.env.get('OPENAI_API_KEY');
  const model = Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini';

  if (!apiKey || apiKey === 'your-openai-api-key') {
    throw new Error('PROVIDER_UNCONFIGURED: OPENAI_API_KEY chưa được cấu hình trên Supabase Secrets.');
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(options.timeoutMs ?? 25_000),
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: options.temperature ?? 0.4,
      max_tokens: options.maxTokens ?? 900,
      messages: options.messages,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OPENAI_API_ERROR (${res.status}): ${errText.slice(0, 400)}`);
  }

  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error('OPENAI_INVALID_RESPONSE: Không nhận được phản hồi văn bản từ OpenAI.');
  }

  return {
    data: content,
    promptTokens: Number(json?.usage?.prompt_tokens ?? 0),
    completionTokens: Number(json?.usage?.completion_tokens ?? 0),
    totalTokens: Number(json?.usage?.total_tokens ?? 0),
    model,
  };
}
