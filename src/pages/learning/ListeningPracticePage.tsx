import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import { vocabularyService } from '@/services/vocabularyService';
import { SpeakButton } from '@/components/vocabulary/SpeakButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SelectNative } from '@/components/ui/alert';
import type { AccentType } from '@/types/database';

export function ListeningPracticePage() {
  const { user } = useAuth();
  const [accent, setAccent] = useState<AccentType>('en-US');
  const [speed, setSpeed] = useState<number>(1.0);
  const [collectionId, setCollectionId] = useState('');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [typedGuess, setTypedGuess] = useState('');
  const [checkedResult, setCheckedResult] = useState<'idle' | 'correct' | 'wrong'>('idle');

  const { data: collections = [] } = useQuery({
    queryKey: ['collections', user?.id],
    queryFn: () => vocabularyService.listCollections(),
    enabled: Boolean(user?.id),
  });

  const { data: words = [], isLoading } = useQuery({
    queryKey: ['listening-words', user?.id, collectionId],
    queryFn: () =>
      vocabularyService.listVocabulary({
        collectionId: collectionId || undefined,
        limit: 120,
      }),
    enabled: Boolean(user?.id),
  });

  const current = words[currentIdx];

  const handleCheckDictation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || !typedGuess.trim()) return;
    const isMatch = typedGuess.trim().toLowerCase() === current.word.trim().toLowerCase();
    setCheckedResult(isMatch ? 'correct' : 'wrong');
  };

  const handleNext = () => {
    setTypedGuess('');
    setCheckedResult('idle');
    setCurrentIdx((i) => (i + 1 < words.length ? i + 1 : 0));
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Luyện nghe TOEIC (Azure TTS)</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Nghe phát âm chuẩn Anh-Mỹ / Anh-Anh theo từng loại từ, điều chỉnh tốc độ và luyện chép
            chính tả.
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectNative
          value={accent}
          onChange={(e) => setAccent(e.target.value as AccentType)}
          aria-label="Chọn giọng đọc"
        >
          <option value="en-US">Giọng Anh - Mỹ (en-US)</option>
          <option value="en-GB">Giọng Anh - Anh (en-GB)</option>
        </SelectNative>

        <SelectNative
          value={String(speed)}
          onChange={(e) => setSpeed(Number(e.target.value))}
          aria-label="Chọn tốc độ đọc"
        >
          <option value="0.75">Tốc độ chậm (0.75x)</option>
          <option value="0.9">Tốc độ vừa (0.9x)</option>
          <option value="1">Tốc độ chuẩn (1.0x)</option>
          <option value="1.2">Tốc độ nhanh (1.2x)</option>
        </SelectNative>

        <SelectNative
          value={collectionId}
          onChange={(e) => {
            setCollectionId(e.target.value);
            setCurrentIdx(0);
            setCheckedResult('idle');
            setTypedGuess('');
          }}
          aria-label="Lọc bộ từ vựng"
        >
          <option value="">Tất cả bộ từ vựng</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </SelectNative>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[var(--muted)]">
            Đang tải danh sách luyện nghe...
          </CardContent>
        </Card>
      ) : !current ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[var(--muted)]">
            Chưa có từ vựng nào để luyện nghe. Hãy tải lên tài liệu từ vựng trước.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Nghe và gõ lại từ tiếng Anh</CardTitle>
                <CardDescription className="num">
                  Câu {currentIdx + 1} / {words.length} · Loại từ: {current.part_of_speech}
                </CardDescription>
              </div>
              <Badge variant="outline">{accent}</Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <SpeakButton
                text={current.word}
                vocabularyId={current.id}
                partOfSpeech={current.part_of_speech}
                accent={accent}
                speechRate={speed}
                label="Nghe từ vựng"
                allowLoop
                size="default"
              />
              {current.word_examples?.[0] && (
                <SpeakButton
                  text={current.word_examples[0].example_en}
                  vocabularyId={current.id}
                  accent={accent}
                  speechRate={speed}
                  label="Nghe câu ví dụ"
                  size="default"
                />
              )}
            </div>

            <form onSubmit={handleCheckDictation} className="flex flex-col sm:flex-row gap-2">
              <Input
                value={typedGuess}
                onChange={(e) => setTypedGuess(e.target.value)}
                placeholder="Nhập từ tiếng Anh bạn nghe được..."
                className="flex-1"
              />
              <Button type="submit" variant="accent">
                Kiểm tra
              </Button>
              <Button type="button" variant="outline" onClick={handleNext}>
                Từ tiếp theo
              </Button>
            </form>

            {checkedResult !== 'idle' && (
              <div className="rounded-md border border-[var(--border)] bg-[var(--raised)] p-4 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  {checkedResult === 'correct' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-[var(--positive)]" />
                      <span className="text-[var(--positive)]">Chính xác!</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-[var(--negative)]" />
                      <span className="text-[var(--negative)]">Chưa đúng</span>
                    </>
                  )}
                </div>
                <p className="text-base font-semibold">
                  {current.word}{' '}
                  <span className="font-ipa text-xs font-normal text-[var(--muted)]">
                    {accent === 'en-US' ? current.ipa_us : current.ipa_uk}
                  </span>
                </p>
                <p className="text-sm text-[var(--muted)]">{current.meaning_vi}</p>
                {current.word_examples?.[0] && (
                  <p className="text-xs text-[var(--muted)] pt-1">
                    Ví dụ: {current.word_examples[0].example_en}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
