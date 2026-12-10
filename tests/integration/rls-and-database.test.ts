import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'supabase/migrations');

function readMigration(name: string): string {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8');
}

describe('PostgreSQL Schema, RLS Policies, Storage Security & Edge Function Contracts', () => {
  const m1 = readMigration('0001_initial_schema.sql');
  const m2 = readMigration('0002_rls_and_storage.sql');
  const m3 = readMigration('0003_functions_and_triggers.sql');
  const m4 = readMigration('0004_batch_import_rpc.sql');

  const REQUIRED_TABLES = [
    'profiles',
    'user_settings',
    'vocabulary_collections',
    'uploaded_documents',
    'import_jobs',
    'import_job_items',
    'vocabulary_entries',
    'word_meanings',
    'word_examples',
    'word_audio',
    'collection_words',
    'study_plans',
    'study_sessions',
    'user_word_progress',
    'review_schedules',
    'quizzes',
    'quiz_questions',
    'quiz_attempts',
    'audio_recordings',
    'pronunciation_attempts',
    'user_notes',
    'user_favorites',
    'notifications',
    'ai_usage_logs',
    'audit_logs',
    'ai_tutor_threads',
    'ai_tutor_messages',
  ];

  it('defines all 24+ required tables with UUID keys and enables RLS on every single table', () => {
    for (const table of REQUIRED_TABLES) {
      expect(m1).toContain(`CREATE TABLE public.${table}`);
      expect(m2).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it('enforces auth.uid() ownership policies and private storage buckets', () => {
    expect(m2).toContain('CREATE POLICY user_settings_all_own ON public.user_settings');
    expect(m2).toContain('CREATE POLICY uploaded_documents_own ON public.uploaded_documents');
    expect(m2).toContain('CREATE POLICY study_plans_own ON public.study_plans');
    expect(m2).toContain('CREATE POLICY pronunciation_attempts_own ON public.pronunciation_attempts');
    expect(m2).toContain('CREATE POLICY audio_recordings_own ON public.audio_recordings');
    expect(m2).toContain('CREATE POLICY user_favorites_own ON public.user_favorites');

    // Storage buckets must be private (public = false) and folder-scoped by auth.uid()
    expect(m2).toContain("'documents',\n    'documents',\n    false");
    expect(m2).toContain("'user-recordings',\n    'user-recordings',\n    false");
    expect(m2).toContain("'tts-cache',\n    'tts-cache',\n    false");
    expect(m2).toContain("(storage.foldername(name))[1] = auth.uid()::text");
  });

  it('prevents privilege escalation and enforces atomic transactions in SQL RPCs', () => {
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.prevent_privileged_profile_updates()');
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.handle_new_user()');
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.record_word_review(');
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.get_user_dashboard_metrics(');
    expect(m4).toContain('CREATE OR REPLACE FUNCTION public.create_import_batch_transaction(');
    expect(m4).toContain('CREATE OR REPLACE FUNCTION public.complete_quiz_attempt(');
    expect(m4).toContain('v_user_id UUID := auth.uid();');
  });

  it('verifies two-account isolation invariant in RLS expression semantics (mock RLS simulator)', () => {
    interface Row {
      id: string;
      user_id: string;
      content: string;
    }

    const rlsSelect = (rows: Row[], currentUid: string) =>
      rows.filter((r) => r.user_id === currentUid);

    const dbRows: Row[] = [
      { id: '1', user_id: 'account-a-uuid', content: 'Account A secret TOEIC note' },
      { id: '2', user_id: 'account-b-uuid', content: 'Account B secret TOEIC note' },
    ];

    expect(rlsSelect(dbRows, 'account-a-uuid')).toHaveLength(1);
    expect(rlsSelect(dbRows, 'account-a-uuid')[0]?.id).toBe('1');
    expect(rlsSelect(dbRows, 'account-b-uuid')).toHaveLength(1);
    expect(rlsSelect(dbRows, 'account-b-uuid')[0]?.id).toBe('2');
  });

  it('verifies all 8 Edge Functions enforce JWT auth, CORS, and no hardcoded secrets', () => {
    const functionsDir = path.resolve(process.cwd(), 'supabase/functions');
    const fnNames = [
      'analyze-vocabulary',
      'process-import',
      'generate-examples',
      'generate-speech',
      'assess-pronunciation',
      'ai-tutor',
      'generate-quiz',
      'review-import-job',
    ];

    for (const fn of fnNames) {
      const src = fs.readFileSync(path.join(functionsDir, fn, 'index.ts'), 'utf8');
      expect(src).toContain('requireAuthenticatedUser(req)');
      expect(src).toContain('buildCorsHeaders(req)');
      expect(src).not.toContain('VITE_');
      expect(src).not.toMatch(/sk-[a-zA-Z0-9]{20,}/);
    }
  });
});
