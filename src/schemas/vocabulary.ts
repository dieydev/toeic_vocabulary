import { z } from 'zod';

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

export const AiVocabularyAnalysisSchema = z.object({
  word: z.string().min(1),
  ipa_us: z.string().min(1),
  ipa_uk: z.string().min(1),
  pronunciation_variants: z
    .array(
      z.object({
        pos: z.string(),
        ipa_us: z.string(),
        ipa_uk: z.string(),
        note: z.string().default(''),
      }),
    )
    .default([]),
  part_of_speech: z.string().min(1),
  meaning_vi: z.string().min(1),
  definition_en: z.string().min(1),
  usage_notes: z.string().min(1),
  grammar_structures: z.array(z.string()).default([]),
  collocations: z.array(z.string()).default([]),
  synonyms: z.array(z.string()).default([]),
  antonyms: z.array(z.string()).default([]),
  word_family: z
    .array(
      z.object({
        word: z.string().min(1),
        part_of_speech: z.string().min(1),
        meaning_vi: z.string().min(1),
      }),
    )
    .default([]),
  toeic_topic: z.string().min(1),
  difficulty_level: z.enum(['beginner', 'intermediate', 'upper_intermediate', 'advanced']),
  toeic_score_band: z.number().int().min(300).max(990).default(600),
  common_mistakes: z.string().default(''),
  meanings: z.array(VocabularyMeaningSchema).min(1),
  examples: z.array(VocabularyExampleSchema).min(1),
});

export const ParsedImportRowSchema = z.object({
  id: z.string(),
  row_index: z.number().int().positive(),
  word: z.string().trim().min(1, 'Từ tiếng Anh không được để trống').max(120),
  normalized_word: z.string().min(1),
  part_of_speech: z.string().optional().default(''),
  meaning_vi: z.string().optional().default(''),
  example_en: z.string().optional().default(''),
  is_duplicate_in_file: z.boolean().default(false),
  selected: z.boolean().default(true),
});

export type ParsedImportRow = z.infer<typeof ParsedImportRowSchema>;
export type AiVocabularyAnalysis = z.infer<typeof AiVocabularyAnalysisSchema>;
