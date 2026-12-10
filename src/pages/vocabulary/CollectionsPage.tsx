import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, FolderPlus, Loader2, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { vocabularyService } from '@/services/vocabularyService';
import { SpeakButton } from '@/components/vocabulary/SpeakButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { SelectNative } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn, DIFFICULTY_LABELS, WORD_STATUS_LABELS } from '@/lib/utils';

export function CollectionsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const selectedCollectionId = searchParams.get('id') || '';
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('TOEIC Business');
  const [newLevel, setNewLevel] = useState('650+');
  const [creating, setCreating] = useState(false);

  const { data: collections = [], isLoading: colsLoading } = useQuery({
    queryKey: ['collections', user?.id],
    queryFn: () => vocabularyService.listCollections(),
    enabled: Boolean(user?.id),
  });

  const { data: words = [], isLoading: wordsLoading } = useQuery({
    queryKey: ['vocabulary', user?.id, selectedCollectionId, search, difficulty],
    queryFn: () =>
      vocabularyService.listVocabulary({
        collectionId: selectedCollectionId || undefined,
        search,
        difficulty,
        limit: 500,
      }),
    enabled: Boolean(user?.id),
  });

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !newTitle.trim()) return;
    setCreating(true);
    try {
      const created = await vocabularyService.createCollection({
        userId: user.id,
        title: newTitle.trim(),
        category: newCategory.trim(),
        targetLevel: newLevel,
      });
      await queryClient.invalidateQueries({ queryKey: ['collections', user.id] });
      setSearchParams({ id: created.id });
      setNewTitle('');
      setCreateOpen(false);
      toast.success('Đã tạo bộ từ vựng mới.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo bộ từ.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteCollection = async (id: string) => {
    try {
      await vocabularyService.deleteCollection(id);
      if (selectedCollectionId === id) setSearchParams({});
      await queryClient.invalidateQueries({ queryKey: ['collections', user?.id] });
      toast.success('Đã xóa bộ từ vựng.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa bộ từ.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Bộ từ vựng TOEIC</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Quản lý các bộ từ đã tải lên và tra cứu chi tiết nghĩa, ngữ pháp, phát âm từng từ.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/upload">
            <Button variant="outline">Tải lên tài liệu mới</Button>
          </Link>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button variant="accent">
                <FolderPlus className="h-4 w-4" />
                Tạo bộ từ thủ công
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Tạo bộ từ vựng mới</DialogTitle>
                <DialogDescription>
                  Tổ chức danh sách từ vựng TOEIC theo chủ đề hoặc mục tiêu điểm.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateCollection} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="new-col-title">Tên bộ từ</Label>
                  <Input
                    id="new-col-title"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ví dụ: Tài chính - Kế toán Part 7"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-col-cat">Chủ đề</Label>
                    <Input
                      id="new-col-cat"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-col-lvl">Mục tiêu</Label>
                    <SelectNative
                      id="new-col-lvl"
                      value={newLevel}
                      onChange={(e) => setNewLevel(e.target.value)}
                    >
                      <option value="450+">450+</option>
                      <option value="650+">650+</option>
                      <option value="800+">800+</option>
                    </SelectNative>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Hủy
                  </Button>
                  <Button type="submit" variant="accent" disabled={creating}>
                    {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                    Lưu bộ từ
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Collections grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setSearchParams({})}
          className={cn(
            'text-left rounded-[var(--radius-card)] border p-4 transition-colors cursor-pointer',
            !selectedCollectionId
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30'
              : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--raised)]',
          )}
        >
          <p className="text-sm font-semibold">Tất cả từ vựng của bạn</p>
          <p className="text-xs text-[var(--muted)] mt-1">Xem toàn bộ kho từ đã lưu trên Supabase</p>
        </button>

        {!colsLoading &&
          collections.map((col) => (
            <div
              key={col.id}
              className={cn(
                'rounded-[var(--radius-card)] border p-4 transition-colors flex flex-col justify-between gap-2',
                selectedCollectionId === col.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30'
                  : 'border-[var(--border)] bg-[var(--surface)]',
              )}
            >
              <button
                type="button"
                className="text-left cursor-pointer"
                onClick={() => setSearchParams({ id: col.id })}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold truncate">{col.title}</p>
                  {col.is_system && <Badge variant="accent">Hệ thống</Badge>}
                </div>
                <p className="text-xs text-[var(--muted)] mt-1">
                  {col.category} · <span className="num font-medium">{col.word_count} từ</span>
                </p>
              </button>
              {!col.is_system && col.user_id === user?.id && (
                <div className="flex items-center justify-between pt-2 border-t border-[var(--rule)] text-xs">
                  <Link
                    to={`/learn?collectionId=${col.id}`}
                    className="text-[var(--accent)] font-medium hover:underline inline-flex items-center gap-1"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Học bộ này
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCollection(col.id)}
                    className="text-[var(--muted)] hover:text-[var(--negative)] cursor-pointer"
                    aria-label={`Xóa bộ từ ${col.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
      </div>

      {/* Word list */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base">Danh sách từ vựng ({words.length})</CardTitle>
            <CardDescription>Nhấn vào từng từ để mở chi tiết ngữ pháp, Word Family và phát âm</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-[var(--muted)] absolute left-3 top-3" />
              <Input
                placeholder="Tìm từ, nghĩa hoặc chủ đề..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 w-60 h-9"
              />
            </div>
            <SelectNative
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-44 h-9"
              aria-label="Lọc theo độ khó"
            >
              <option value="all">Tất cả độ khó</option>
              <option value="beginner">Cơ bản (300–450)</option>
              <option value="intermediate">Trung cấp (450–650)</option>
              <option value="upper_intermediate">Khá (650–800)</option>
              <option value="advanced">Nâng cao (800–990)</option>
            </SelectNative>
          </div>
        </CardHeader>
        <CardContent>
          {wordsLoading ? (
            <p className="py-6 text-sm text-[var(--muted)] text-center">Đang tải danh sách từ...</p>
          ) : words.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-[var(--muted)]">
                Chưa có từ vựng nào phù hợp bộ lọc hiện tại.
              </p>
              <Link to="/upload">
                <Button variant="accent" size="sm">
                  Tải lên file từ vựng ngay
                </Button>
              </Link>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Từ tiếng Anh</TableHead>
                  <TableHead>IPA</TableHead>
                  <TableHead>Loại từ</TableHead>
                  <TableHead>Nghĩa tiếng Việt</TableHead>
                  <TableHead>Chủ đề / Độ khó</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Nghe</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {words.map((entry) => {
                  const status = entry.user_word_progress?.[0]?.status ?? 'new';
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <Link
                          to={`/vocabulary/${entry.id}`}
                          className="font-semibold text-[var(--accent)] hover:underline"
                        >
                          {entry.word}
                        </Link>
                      </TableCell>
                      <TableCell className="font-ipa text-xs text-[var(--muted)]">
                        {entry.ipa_us || '—'}
                      </TableCell>
                      <TableCell className="text-xs text-[var(--muted)]">{entry.part_of_speech}</TableCell>
                      <TableCell className="max-w-xs">{entry.meaning_vi}</TableCell>
                      <TableCell className="text-xs">
                        <span className="block font-medium">{entry.toeic_topic}</span>
                        <span className="text-[var(--faint)]">{DIFFICULTY_LABELS[entry.difficulty_level]}</span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            status === 'mastered'
                              ? 'positive'
                              : status === 'difficult'
                              ? 'negative'
                              : 'neutral'
                          }
                        >
                          {WORD_STATUS_LABELS[status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <SpeakButton
                          text={entry.word}
                          vocabularyId={entry.id}
                          partOfSpeech={entry.part_of_speech}
                          label="Nghe"
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
