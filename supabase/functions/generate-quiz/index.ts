import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { logEvent } from '../_shared/logger.ts';
import { callOpenAiJson } from '../_shared/openai.ts';
import { GenerateQuizRequestSchema } from '../_shared/schemas.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';
import { estimateOpenAiCostUsd, recordAiUsage } from '../_shared/usage.ts';
import { z } from 'https://esm.sh/zod@3.24.2';

const AiQuizSchema = z.object({
  questions: z.array(
    z.object({
      vocabulary_id: z.string(),
      question_type: z.enum([
        'multiple_choice',
        'listening',
        'fill_blank',
        'matching',
        'sentence_completion',
        'dictation',
        'grammar_vocab',
        'synonym',
        'toeic_context',
      ]),
      prompt: z.string().min(3),
      audio_text: z.string().default(''),
      options: z.array(z.string()).default([]),
      correct_answer: z.string().min(1),
      accepted_answers: z.array(z.string()).default([]),
      explanation: z.string().min(3),
      grading_rule: z.string().default('exact_case_insensitive'),
    }),
  ),
});

interface VocabCandidate {
  id: string;
  word: string;
  meaning_vi: string;
  part_of_speech: string;
  synonyms: string[];
  usage_notes: string;
  word_examples?: Array<{ example_en: string; translation_vi: string }>;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildDeterministicQuestions(
  candidates: VocabCandidate[],
  quizType: string,
  count: number,
) {
  const pool = shuffle(candidates).slice(0, count);
  const allMeanings = candidates.map((c) => c.meaning_vi).filter(Boolean);
  const allWords = candidates.map((c) => c.word).filter(Boolean);

  return pool.map((item, idx) => {
    const concreteType =
      quizType === 'mixed'
        ? (
            [
              'multiple_choice',
              'listening',
              'fill_blank',
              'matching',
              'sentence_completion',
              'dictation',
              'grammar_vocab',
              'synonym',
              'toeic_context',
            ] as const
          )[idx % 9]
        : quizType;

    const example = item.word_examples?.[0]?.example_en ?? `The team reviewed the ${item.word} before the meeting.`;
    const distractorsMeanings = shuffle(allMeanings.filter((m) => m !== item.meaning_vi)).slice(0, 3);
    const distractorsWords = shuffle(allWords.filter((w) => w.toLowerCase() !== item.word.toLowerCase())).slice(0, 3);

    if (concreteType === 'dictation') {
      return {
        vocabulary_id: item.id,
        question_type: 'dictation' as const,
        prompt: 'Nghe và gõ chính xác từ/cụm từ tiếng Anh bạn nghe được.',
        audio_text: item.word,
        options: [],
        correct_answer: item.word,
        accepted_answers: [item.word.toLowerCase()],
        explanation: `"${item.word}" (${item.part_of_speech}) nghĩa là "${item.meaning_vi}".`,
        grading_rule: 'exact_case_insensitive',
      };
    }

    if (concreteType === 'fill_blank' || concreteType === 'sentence_completion' || concreteType === 'grammar_vocab') {
      const regex = new RegExp(`\\b${item.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      const blanked = regex.test(example) ? example.replace(regex, '______') : `Please check the ______ (${item.meaning_vi}) carefully.`;
      const options = concreteType === 'fill_blank' ? [] : shuffle([item.word, ...distractorsWords]);
      return {
        vocabulary_id: item.id,
        question_type: concreteType,
        prompt: `Hoàn thành câu TOEIC sau:\n"${blanked}"`,
        audio_text: example,
        options,
        correct_answer: item.word,
        accepted_answers: [item.word.toLowerCase()],
        explanation: `Đáp án "${item.word}" (${item.meaning_vi}). ${item.usage_notes || ''}`.trim(),
        grading_rule: 'exact_case_insensitive',
      };
    }

    if (concreteType === 'synonym' && Array.isArray(item.synonyms) && item.synonyms.length > 0) {
      const syn = String(item.synonyms[0]);
      const options = shuffle([syn, ...distractorsWords]);
      return {
        vocabulary_id: item.id,
        question_type: 'synonym' as const,
        prompt: `Chọn từ đồng nghĩa gần nhất với "${item.word}" (${item.meaning_vi}):`,
        audio_text: item.word,
        options,
        correct_answer: syn,
        accepted_answers: item.synonyms.map((s) => String(s).toLowerCase()),
        explanation: `"${syn}" là từ đồng nghĩa của "${item.word}".`,
        grading_rule: 'exact_case_insensitive',
      };
    }

    if (concreteType === 'listening') {
      const options = shuffle([item.meaning_vi, ...distractorsMeanings]);
      return {
        vocabulary_id: item.id,
        question_type: 'listening' as const,
        prompt: 'Nghe phát âm và chọn nghĩa tiếng Việt đúng nhất:',
        audio_text: item.word,
        options,
        correct_answer: item.meaning_vi,
        accepted_answers: [item.meaning_vi],
        explanation: `Từ được đọc là "${item.word}" — nghĩa tiếng Việt: "${item.meaning_vi}".`,
        grading_rule: 'exact_case_insensitive',
      };
    }

    // Default multiple_choice / matching / toeic_context
    const options = shuffle([item.meaning_vi, ...distractorsMeanings]);
    return {
      vocabulary_id: item.id,
      question_type: concreteType,
      prompt:
        concreteType === 'toeic_context'
          ? `Trong ngữ cảnh công sở TOEIC: "${example}", từ "${item.word}" mang nghĩa nào?`
          : `Chọn nghĩa tiếng Việt đúng của từ "${item.word}" (${item.part_of_speech}):`,
      audio_text: item.word,
      options,
      correct_answer: item.meaning_vi,
      accepted_answers: [item.meaning_vi],
      explanation: `"${item.word}" (${item.part_of_speech}): ${item.meaning_vi}. Ví dụ: ${example}`,
      grading_rule: 'exact_case_insensitive',
    };
  });
}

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
    const parsed = GenerateQuizRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(req, 'VALIDATION_ERROR', 'Tham số tạo quiz không hợp lệ.', 400, parsed.error.flatten());
    }

    let candidates: VocabCandidate[] = [];
    if (parsed.data.collection_id) {
      const { data: colRows } = await userClient
        .from('collection_words')
        .select('vocabulary_entries(id, word, meaning_vi, part_of_speech, synonyms, usage_notes, word_examples(example_en, translation_vi))')
        .eq('collection_id', parsed.data.collection_id)
        .limit(80);
      candidates = (colRows ?? [])
        .map((r) => (r as unknown as { vocabulary_entries: VocabCandidate }).vocabulary_entries)
        .filter(Boolean);
    } else {
      const { data: ownRows } = await userClient
        .from('vocabulary_entries')
        .select('id, word, meaning_vi, part_of_speech, synonyms, usage_notes, word_examples(example_en, translation_vi)')
        .limit(80);
      candidates = (ownRows ?? []) as unknown as VocabCandidate[];
    }

    if (candidates.length < 3) {
      return errorResponse(
        req,
        'INSUFFICIENT_VOCABULARY',
        'Cần ít nhất 3 từ vựng trong bộ từ để tạo bài kiểm tra.',
        400,
      );
    }

    const count = Math.min(parsed.data.question_count, candidates.length);
    let questions = buildDeterministicQuestions(candidates, parsed.data.quiz_type, count);

    const openAiKey = Deno.env.get('OPENAI_API_KEY');
    if (parsed.data.use_ai && openAiKey && openAiKey !== 'your-openai-api-key') {
      try {
        const subset = shuffle(candidates).slice(0, count);
        const aiCall = await callOpenAiJson<z.infer<typeof AiQuizSchema>>({
          schemaName: 'toeic_quiz_generation',
          jsonSchema: {
            type: 'object',
            additionalProperties: false,
            required: ['questions'],
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: [
                    'vocabulary_id',
                    'question_type',
                    'prompt',
                    'audio_text',
                    'options',
                    'correct_answer',
                    'accepted_answers',
                    'explanation',
                    'grading_rule',
                  ],
                  properties: {
                    vocabulary_id: { type: 'string' },
                    question_type: {
                      type: 'string',
                      enum: [
                        'multiple_choice',
                        'listening',
                        'fill_blank',
                        'matching',
                        'sentence_completion',
                        'dictation',
                        'grammar_vocab',
                        'synonym',
                        'toeic_context',
                      ],
                    },
                    prompt: { type: 'string' },
                    audio_text: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correct_answer: { type: 'string' },
                    accepted_answers: { type: 'array', items: { type: 'string' } },
                    explanation: { type: 'string' },
                    grading_rule: { type: 'string' },
                  },
                },
              },
            },
          },
          systemPrompt:
            'Tạo câu hỏi trắc nghiệm/điền từ TOEIC chất lượng cao từ danh sách từ vựng cung cấp. Giữ nguyên vocabulary_id của mỗi từ. Giải thích đáp án bằng tiếng Việt.',
          userPrompt: JSON.stringify({
            quiz_type: parsed.data.quiz_type,
            question_count: count,
            vocabulary: subset.map((s) => ({
              id: s.id,
              word: s.word,
              meaning_vi: s.meaning_vi,
              part_of_speech: s.part_of_speech,
              synonyms: s.synonyms,
            })),
          }),
        });

        const validated = AiQuizSchema.safeParse(aiCall.data);
        if (validated.success && validated.data.questions.length > 0) {
          questions = validated.data.questions;
          await recordAiUsage(adminClient, {
            userId: user.id,
            feature: 'generate-quiz',
            provider: 'openai',
            modelOrVoice: aiCall.model,
            promptTokens: aiCall.promptTokens,
            completionTokens: aiCall.completionTokens,
            estimatedCostUsd: estimateOpenAiCostUsd(aiCall.model, aiCall.promptTokens, aiCall.completionTokens),
            status: 'success',
            latencyMs: Date.now() - startedAt,
          });
        }
      } catch (aiErr) {
        logEvent('generate-quiz', 'warn', 'ai_fallback_used', {
          reason: aiErr instanceof Error ? aiErr.message : String(aiErr),
        });
      }
    }

    const quizTitle =
      parsed.data.title ||
      `Bài kiểm tra ${parsed.data.quiz_type.replace('_', ' ')} (${questions.length} câu)`;

    const { data: quizRow, error: quizErr } = await userClient
      .from('quizzes')
      .insert({
        user_id: user.id,
        collection_id: parsed.data.collection_id ?? null,
        title: quizTitle,
        quiz_type: parsed.data.quiz_type,
        question_count: questions.length,
        period_scope: parsed.data.period_scope,
      })
      .select('*')
      .single();

    if (quizErr || !quizRow) {
      return errorResponse(req, 'DB_ERROR', quizErr?.message ?? 'Không thể lưu quiz.', 500);
    }

    const { data: insertedQuestions, error: qErr } = await userClient
      .from('quiz_questions')
      .insert(
        questions.map((q, index) => ({
          quiz_id: quizRow.id,
          vocabulary_id: q.vocabulary_id,
          question_order: index + 1,
          question_type: q.question_type,
          prompt: q.prompt,
          audio_text: q.audio_text,
          options: q.options,
          correct_answer: q.correct_answer,
          accepted_answers: q.accepted_answers,
          explanation: q.explanation,
          grading_rule: q.grading_rule,
        })),
      )
      .select('*')
      .order('question_order', { ascending: true });

    if (qErr) {
      return errorResponse(req, 'DB_ERROR', qErr.message, 500);
    }

    return jsonResponse(req, {
      ok: true,
      quiz: quizRow,
      questions: insertedQuestions ?? [],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.startsWith('UNAUTHORIZED') ? 401 : 500;
    logEvent('generate-quiz', 'error', 'unhandled_error', { message: msg });
    return errorResponse(req, 'GENERATE_QUIZ_ERROR', msg, status);
  }
});
