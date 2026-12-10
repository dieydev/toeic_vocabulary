import { z } from 'https://esm.sh/zod@3.24.2';

export const VocabularyMeaningSchema = z.object({
  part_of_speech: z.string().min(1),
  ipa: z.string().default(''),
  meaning_vi: z.string().min(1),
  definition_en: z.string().min(1),
  usage_context: z.string().default(''),
  grammar_pattern: z.string().default(''),
});

export const VocabularyExampleSchema = z.object({
  example_en: z.string().min(3),
  translation_vi: z.string().min(3),
  toeic_part: z.enum(['Part 1', 'Part 2', 'Part 3', 'Part 4', 'Part 5', 'Part 6', 'Part 7']).default('Part 5'),
  context_tag: z.string().default('Business'),
});

export const WordFamilyItemSchema = z.object({
  word: z.string().min(1),
  part_of_speech: z.string().min(1),
  meaning_vi: z.string().min(1),
});

export const AiVocabularyAnalysisSchema = z.object({
  word: z.string().min(1),
  ipa_us: z.string().min(1),
  ipa_uk: z.string().min(1),
  pronunciation_variants: z.array(z.object({
    pos: z.string(),
    ipa_us: z.string(),
    ipa_uk: z.string(),
    note: z.string().default(''),
  })).default([]),
  part_of_speech: z.string().min(1),
  meaning_vi: z.string().min(1),
  definition_en: z.string().min(1),
  usage_notes: z.string().min(1),
  grammar_structures: z.array(z.string()).default([]),
  collocations: z.array(z.string()).default([]),
  synonyms: z.array(z.string()).default([]),
  antonyms: z.array(z.string()).default([]),
  word_family: z.array(WordFamilyItemSchema).default([]),
  toeic_topic: z.string().min(1),
  difficulty_level: z.enum(['beginner', 'intermediate', 'upper_intermediate', 'advanced']),
  toeic_score_band: z.number().int().min(300).max(990).default(600),
  common_mistakes: z.string().default(''),
  meanings: z.array(VocabularyMeaningSchema).min(1),
  examples: z.array(VocabularyExampleSchema).min(1),
});

export type AiVocabularyAnalysis = z.infer<typeof AiVocabularyAnalysisSchema>;

export const AnalyzeBatchRequestSchema = z.object({
  words: z.array(z.object({
    word: z.string().trim().min(1).max(100),
    raw_meaning: z.string().optional(),
    raw_pos: z.string().optional(),
    raw_example: z.string().optional(),
  })).min(1).max(25),
  force_reanalyze: z.boolean().optional().default(false),
});

export const ProcessImportRequestSchema = z.object({
  job_id: z.string().uuid(),
  batch_size: z.number().int().min(1).max(25).optional().default(15),
  retry_failed_only: z.boolean().optional().default(false),
});

export const GenerateSpeechRequestSchema = z.object({
  vocabulary_id: z.string().uuid().optional(),
  text: z.string().trim().min(1).max(1000),
  accent: z.enum(['en-US', 'en-GB']).default('en-US'),
  speech_rate: z.number().min(0.6).max(1.5).default(1.0),
  part_of_speech: z.string().optional().default(''),
});

export const AiTutorRequestSchema = z.object({
  thread_id: z.string().uuid().optional(),
  vocabulary_id: z.string().uuid().optional(),
  mode: z.enum(['meaning', 'grammar', 'compare', 'examples', 'mistake_explain', 'dialogue', 'general']).default('general'),
  message: z.string().trim().min(1).max(2000),
  context_word: z.string().optional(),
});

export const GenerateQuizRequestSchema = z.object({
  collection_id: z.string().uuid().optional(),
  quiz_type: z.enum([
    'multiple_choice',
    'listening',
    'fill_blank',
    'matching',
    'sentence_completion',
    'dictation',
    'grammar_vocab',
    'synonym',
    'toeic_context',
    'mixed',
  ]),
  question_count: z.number().int().min(3).max(40).default(10),
  period_scope: z.enum(['custom', 'daily', 'weekly']).default('custom'),
  title: z.string().trim().max(160).optional(),
  use_ai: z.boolean().optional().default(true),
});
