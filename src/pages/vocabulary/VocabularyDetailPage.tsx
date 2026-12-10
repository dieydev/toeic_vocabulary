import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Heart, Loader2, RefreshCw, Save, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { vocabularyService } from '@/services/vocabularyService';
import { importService } from '@/services/importService';
import { SpeakButton } from '@/components/vocabulary/SpeakButton';
import { PronunciationRecorder } from '@/components/pronunciation/PronunciationRecorder';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/progress';
import { Alert } from '@/components/ui/alert';
import { useAppStore } from '@/stores/appStore';
import { DIFFICULTY_LABELS } from '@/lib/utils';

export function VocabularyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const preferredAccent = useAppStore((s) => s.preferredAccent);

  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [generatingEx, setGeneratingEx] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['vocabulary-detail', id],
    queryFn: () => vocabularyService.getVocabularyDetail(id!),
    enabled: Boolean(id),
  });

  const noteText = noteDraft ?? data?.note?.note_content ?? '';

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Alert variant="error">
          {error instanceof Error ? error.message : 'Không tải được chi tiết từ vựng.'}
        </Alert>
        <Link to="/collections">
          <Button variant="outline">Quay lại bộ từ</Button>
        </Link>
      </div>
    );
  }

  const { entry, isFavorite } = data;

  const handleToggleFavorite = async () => {
    if (!user?.id) return;
    try {
      const next = await vocabularyService.toggleFavorite(user.id, entry.id, isFavorite);
      await queryClient.invalidateQueries({ queryKey: ['vocabulary-detail', id] });
      toast.success(next ? 'Đã thêm vào từ yêu thích.' : 'Đã bỏ khỏi từ yêu thích.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật yêu thích.');
    }
  };

  const handleSaveNote = async () => {
    if (!user?.id) return;
    setSavingNote(true);
    try {
      await vocabularyService.saveUserNote(user.id, entry.id, noteText);
      toast.success('Đã lưu ghi chú cá nhân.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu ghi chú.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleReanalyze = async () => {
    setReanalyzing(true);
    try {
      await importService.reanalyzeWord(entry.word, entry.meaning_vi, entry.part_of_speech);
      await queryClient.invalidateQueries({ queryKey: ['vocabulary-detail', id] });
      toast.success('AI đã cập nhật lại phân tích chi tiết cho từ vựng.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tái phân tích.');
    } finally {
      setReanalyzing(false);
    }
  };

  const handleGenerateExamples = async () => {
    setGeneratingEx(true);
    try {
      await vocabularyService.generateMoreExamples(entry.id, 2);
      await queryClient.invalidateQueries({ queryKey: ['vocabulary-detail', id] });
      toast.success('Đã tạo thêm 2 ví dụ TOEIC mới.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo thêm ví dụ.');
    } finally {
      setGeneratingEx(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <Link
          to="/collections"
          className="inline-flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--text)] mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại bộ từ vựng
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-semibold tracking-tight">{entry.word}</h1>
              <Badge variant="accent">{entry.part_of_speech}</Badge>
              <Badge variant="neutral">{entry.toeic_topic}</Badge>
              <Badge variant="outline">{DIFFICULTY_LABELS[entry.difficulty_level]}</Badge>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm font-ipa text-[var(--muted)]">
              <span>US: {entry.ipa_us || '—'}</span>
              <span>UK: {entry.ipa_uk || '—'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SpeakButton
              text={entry.word}
              vocabularyId={entry.id}
              partOfSpeech={entry.part_of_speech}
              accent="en-US"
              label="Anh-Mỹ"
              allowLoop
            />
            <SpeakButton
              text={entry.word}
              vocabularyId={entry.id}
              partOfSpeech={entry.part_of_speech}
              accent="en-GB"
              label="Anh-Anh"
            />
            <Button
              variant={isFavorite ? 'accent' : 'outline'}
              size="sm"
              onClick={() => void handleToggleFavorite()}
            >
              <Heart className="h-3.5 w-3.5" />
              {isFavorite ? 'Đã thích' : 'Yêu thích'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleReanalyze()} disabled={reanalyzing}>
              {reanalyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Tái phân tích AI
            </Button>
          </div>
        </div>
      </div>

      {/* Main meaning & definition */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nghĩa &amp; Cách sử dụng</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-[var(--muted)]">Nghĩa tiếng Việt</p>
              <p className="text-base font-semibold mt-0.5">{entry.meaning_vi}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--muted)]">Định nghĩa tiếng Anh</p>
              <p className="mt-0.5">{entry.definition_en || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--muted)]">Lưu ý sử dụng trong TOEIC</p>
              <p className="mt-0.5 text-[var(--muted)]">{entry.usage_notes || '—'}</p>
            </div>
            {entry.common_mistakes && (
              <Alert variant="warning" title="Lỗi thường gặp cần tránh">
                {entry.common_mistakes}
              </Alert>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ngữ pháp, Collocations &amp; Từ liên quan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-[var(--muted)] mb-1">Cấu trúc ngữ pháp</p>
              <div className="flex flex-wrap gap-1.5">
                {entry.grammar_structures?.length ? (
                  entry.grammar_structures.map((g, i) => (
                    <Badge key={i} variant="neutral">
                      {g}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-[var(--faint)]">—</span>
                )}
              </div>
            </div>

            <div>
              <p className="text-xs text-[var(--muted)] mb-1">Collocations phổ biến</p>
              <div className="flex flex-wrap gap-1.5">
                {entry.collocations?.length ? (
                  entry.collocations.map((c, i) => (
                    <Badge key={i} variant="accent">
                      {c}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-[var(--faint)]">—</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <p className="text-xs text-[var(--muted)]">Từ đồng nghĩa</p>
                <p className="mt-0.5">{entry.synonyms?.join(', ') || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--muted)]">Từ trái nghĩa</p>
                <p className="mt-0.5">{entry.antonyms?.join(', ') || '—'}</p>
              </div>
            </div>

            {entry.word_family?.length > 0 && (
              <div>
                <p className="text-xs text-[var(--muted)] mb-1">Word Family</p>
                <div className="space-y-1">
                  {entry.word_family.map((wf, i) => (
                    <div key={i} className="text-xs flex items-center justify-between border-b border-[var(--rule)] py-1">
                      <span className="font-medium">
                        {wf.word} <span className="text-[var(--muted)]">({wf.part_of_speech})</span>
                      </span>
                      <span className="text-[var(--muted)]">{wf.meaning_vi}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Multiple meanings & pronunciation variants */}
      {((entry.word_meanings && entry.word_meanings.length > 0) ||
        (entry.pronunciation_variants && entry.pronunciation_variants.length > 0)) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Đa nghĩa, Đa loại từ &amp; Biến thể phát âm</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {entry.pronunciation_variants?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {entry.pronunciation_variants.map((pv, i) => (
                  <div key={i} className="rounded-md border border-[var(--border)] px-3 py-2 text-xs">
                    <span className="font-semibold">{pv.pos}</span> · US:{' '}
                    <span className="font-ipa">{pv.ipa_us}</span> · UK:{' '}
                    <span className="font-ipa">{pv.ipa_uk}</span>
                    {pv.note ? <p className="text-[var(--muted)] mt-0.5">{pv.note}</p> : null}
                  </div>
                ))}
              </div>
            )}

            {entry.word_meanings && entry.word_meanings.length > 0 && (
              <div className="divide-y divide-[var(--rule)]">
                {entry.word_meanings.map((m) => (
                  <div key={m.id} className="py-2.5 text-sm space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{m.part_of_speech}</Badge>
                      {m.ipa && <span className="font-ipa text-xs text-[var(--muted)]">{m.ipa}</span>}
                      <span className="font-medium">{m.meaning_vi}</span>
                    </div>
                    <p className="text-xs text-[var(--muted)]">{m.definition_en}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Examples */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Ví dụ ngữ cảnh TOEIC</CardTitle>
            <CardDescription>Nghe mẫu từng câu theo giọng chuẩn để luyện phản xạ</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void handleGenerateExamples()} disabled={generatingEx}>
            {generatingEx ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Tạo thêm ví dụ AI
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {!entry.word_examples?.length ? (
            <p className="text-sm text-[var(--muted)]">Chưa có câu ví dụ nào.</p>
          ) : (
            entry.word_examples.map((ex) => (
              <div key={ex.id} className="rounded-md border border-[var(--border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="neutral">{ex.toeic_part}</Badge>
                    <span className="text-xs text-[var(--faint)]">{ex.context_tag}</span>
                  </div>
                  <p className="text-sm font-medium">{ex.example_en}</p>
                  <p className="text-xs text-[var(--muted)]">{ex.translation_vi}</p>
                </div>
                <SpeakButton text={ex.example_en} vocabularyId={entry.id} label="Nghe câu" />
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Pronunciation Assessment */}
      <PronunciationRecorder
        referenceText={entry.word}
        vocabularyId={entry.id}
        accent={preferredAccent}
      />

      {/* Personal Notes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ghi chú cá nhân</CardTitle>
          <CardDescription>Lưu mẹo nhớ nhanh của riêng bạn về Supabase</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={noteText}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Ví dụ: Hay đi với giới từ with/for trong TOEIC Part 5..."
          />
          <Button variant="default" size="sm" onClick={() => void handleSaveNote()} disabled={savingNote}>
            {savingNote ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Lưu ghi chú
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
