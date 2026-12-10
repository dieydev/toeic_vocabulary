import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartOff } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { vocabularyService } from '@/services/vocabularyService';
import { SpeakButton } from '@/components/vocabulary/SpeakButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function FavoriteWordsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: favorites = [], isLoading } = useQuery({
    queryKey: ['favorites', user?.id],
    queryFn: () => vocabularyService.listFavorites(),
    enabled: Boolean(user?.id),
  });

  const handleRemove = async (vocabId: string) => {
    if (!user?.id) return;
    try {
      await vocabularyService.toggleFavorite(user.id, vocabId, true);
      await queryClient.invalidateQueries({ queryKey: ['favorites', user.id] });
      toast.success('Đã bỏ khỏi danh sách yêu thích.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Từ vựng yêu thích</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Danh sách các từ quan trọng hoặc cần ghi nhớ kỹ bạn đã đánh dấu sao.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-[var(--muted)]">Đang tải danh sách...</p>
      ) : favorites.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <p className="text-sm text-[var(--muted)]">
              Bạn chưa đánh dấu từ yêu thích nào.
            </p>
            <Link to="/collections">
              <Button variant="accent" size="sm">
                Khám phá bộ từ vựng
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {favorites.map((fav) => {
            const entry = fav.vocabulary_entries;
            if (!entry) return null;
            return (
              <Card key={fav.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/vocabulary/${entry.id}`}
                        className="text-lg font-semibold text-[var(--accent)] hover:underline"
                      >
                        {entry.word}
                      </Link>
                      <CardDescription className="font-ipa">
                        {entry.ipa_us} · {entry.part_of_speech}
                      </CardDescription>
                    </div>
                    <Badge variant="neutral">{entry.toeic_topic}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm font-medium">{entry.meaning_vi}</p>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--rule)]">
                    <SpeakButton text={entry.word} vocabularyId={entry.id} label="Nghe" />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleRemove(entry.id)}
                    >
                      <HeartOff className="h-3.5 w-3.5" />
                      Bỏ thích
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
