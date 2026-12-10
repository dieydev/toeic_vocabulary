import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { adminService } from '@/services/adminService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { SelectNative } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { DifficultyLevel } from '@/types/database';

export function AdminVocabularyPage() {
  const queryClient = useQueryClient();
  const [word, setWord] = useState('');
  const [pos, setPos] = useState('noun');
  const [ipaUs, setIpaUs] = useState('');
  const [ipaUk, setIpaUk] = useState('');
  const [meaningVi, setMeaningVi] = useState('');
  const [definitionEn, setDefinitionEn] = useState('');
  const [topic, setTopic] = useState('Business Operations');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('intermediate');
  const [saving, setSaving] = useState(false);

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['admin-vocabulary'],
    queryFn: () => adminService.listSystemVocabulary(),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim() || !meaningVi.trim()) return;
    setSaving(true);
    try {
      await adminService.createSystemWord({
        word,
        part_of_speech: pos,
        ipa_us: ipaUs,
        ipa_uk: ipaUk,
        meaning_vi: meaningVi,
        definition_en: definitionEn,
        toeic_topic: topic,
        difficulty_level: difficulty,
      });
      setWord('');
      setIpaUs('');
      setIpaUk('');
      setMeaningVi('');
      setDefinitionEn('');
      await queryClient.invalidateQueries({ queryKey: ['admin-vocabulary'] });
      toast.success('Đã thêm từ vựng chuẩn vào hệ thống.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thêm từ vựng.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await adminService.deleteVocabularyEntry(id);
      await queryClient.invalidateQueries({ queryKey: ['admin-vocabulary'] });
      toast.success('Đã xóa mục từ vựng.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa từ vựng.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Quản lý từ vựng hệ thống</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Thêm từ vựng chuẩn chia sẻ cho toàn bộ học viên hoặc kiểm duyệt nội dung kho từ.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thêm từ vựng hệ thống mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-4 items-end">
            <div className="space-y-1">
              <Label htmlFor="av-word">Từ tiếng Anh</Label>
              <Input id="av-word" value={word} onChange={(e) => setWord(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="av-pos">Loại từ</Label>
              <Input id="av-pos" value={pos} onChange={(e) => setPos(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="av-ipa-us">IPA US</Label>
              <Input id="av-ipa-us" value={ipaUs} onChange={(e) => setIpaUs(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="av-ipa-uk">IPA UK</Label>
              <Input id="av-ipa-uk" value={ipaUk} onChange={(e) => setIpaUk(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="av-meaning">Nghĩa tiếng Việt</Label>
              <Input id="av-meaning" value={meaningVi} onChange={(e) => setMeaningVi(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="av-topic">Chủ đề TOEIC</Label>
              <Input id="av-topic" value={topic} onChange={(e) => setTopic(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="av-diff">Độ khó</Label>
              <SelectNative
                id="av-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              >
                <option value="beginner">Cơ bản</option>
                <option value="intermediate">Trung cấp</option>
                <option value="upper_intermediate">Khá</option>
                <option value="advanced">Nâng cao</option>
              </SelectNative>
            </div>
            <div className="sm:col-span-3 space-y-1">
              <Label htmlFor="av-def">Định nghĩa tiếng Anh</Label>
              <Input id="av-def" value={definitionEn} onChange={(e) => setDefinitionEn(e.target.value)} />
            </div>
            <Button type="submit" variant="accent" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Thêm từ hệ thống
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách từ vựng ({entries.length})</CardTitle>
          <CardDescription>Hiển thị các mục từ vựng trong phạm vi quản trị</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">Đang tải...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Từ vựng</TableHead>
                  <TableHead>Phạm vi</TableHead>
                  <TableHead>Loại từ</TableHead>
                  <TableHead>Nghĩa tiếng Việt</TableHead>
                  <TableHead>Chủ đề</TableHead>
                  <TableHead className="text-right">Xóa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-semibold">{item.word}</TableCell>
                    <TableCell>
                      <Badge variant={item.is_system ? 'accent' : 'neutral'}>
                        {item.is_system ? 'Hệ thống' : 'Cá nhân'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--muted)]">{item.part_of_speech}</TableCell>
                    <TableCell>{item.meaning_vi}</TableCell>
                    <TableCell className="text-xs text-[var(--muted)]">{item.toeic_topic}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleDelete(item.id)}
                        aria-label={`Xóa từ ${item.word}`}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--negative)]" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
