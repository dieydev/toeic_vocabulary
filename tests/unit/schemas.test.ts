import { describe, expect, it } from 'vitest';
import { AiVocabularyAnalysisSchema } from '@/schemas/vocabulary';

describe('AI Vocabulary Analysis Zod Schema Validation', () => {
  it('accepts complete multi-meaning TOEIC vocabulary AI output', () => {
    const payload = {
      word: 'contract',
      ipa_us: '/ˈkɑːn.trækt/',
      ipa_uk: '/ˈkɒn.trækt/',
      pronunciation_variants: [
        { pos: 'noun', ipa_us: '/ˈkɑːn.trækt/', ipa_uk: '/ˈkɒn.trækt/', note: 'Nhấn âm 1 khi là danh từ' },
        { pos: 'verb', ipa_us: '/kənˈtrækt/', ipa_uk: '/kənˈtrækt/', note: 'Nhấn âm 2 khi là động từ' },
      ],
      part_of_speech: 'noun / verb',
      meaning_vi: 'hợp đồng; ký kết hợp đồng',
      definition_en: 'A written legal agreement between parties.',
      usage_notes: 'Thường đi với động từ sign, renew, terminate trong TOEIC Part 5/7.',
      grammar_structures: ['enter into a contract with sb'],
      collocations: ['binding contract', 'breach of contract'],
      synonyms: ['agreement', 'pact'],
      antonyms: ['disagreement'],
      word_family: [{ word: 'contractor', part_of_speech: 'noun', meaning_vi: 'nhà thầu' }],
      toeic_topic: 'Contracts',
      difficulty_level: 'intermediate',
      toeic_score_band: 650,
      common_mistakes: 'Nhầm trọng âm danh từ và động từ.',
      meanings: [
        {
          part_of_speech: 'noun',
          ipa: '/ˈkɑːn.trækt/',
          meaning_vi: 'hợp đồng',
          definition_en: 'Legal agreement',
          usage_context: 'Business & Legal',
          grammar_pattern: 'sign a contract',
        },
      ],
      examples: [
        {
          example_en: 'Both firms signed the contract on Tuesday.',
          translation_vi: 'Cả hai công ty đã ký hợp đồng vào thứ Ba.',
          toeic_part: 'Part 5',
          context_tag: 'Contracts',
        },
      ],
    };

    const res = AiVocabularyAnalysisSchema.safeParse(payload);
    expect(res.success).toBe(true);
  });

  it('rejects invalid AI output missing required fields or wrong enums', () => {
    const invalidPayload = {
      word: 'negotiate',
      ipa_us: '',
      difficulty_level: 'expert_invalid',
      meanings: [],
      examples: [],
    };
    const res = AiVocabularyAnalysisSchema.safeParse(invalidPayload);
    expect(res.success).toBe(false);
  });
});
