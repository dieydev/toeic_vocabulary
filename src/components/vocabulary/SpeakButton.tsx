import { useRef, useState } from 'react';
import { Loader2, Repeat, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { speechService } from '@/services/speechService';
import { useAppStore } from '@/stores/appStore';
import type { AccentType } from '@/types/database';

interface SpeakButtonProps {
  text: string;
  vocabularyId?: string;
  partOfSpeech?: string;
  accent?: AccentType;
  speechRate?: number;
  label?: string;
  allowLoop?: boolean;
  size?: 'sm' | 'default';
}

export function SpeakButton({
  text,
  vocabularyId,
  partOfSpeech,
  accent,
  speechRate,
  label = 'Nghe mẫu',
  allowLoop = false,
  size = 'sm',
}: SpeakButtonProps) {
  const defaultAccent = useAppStore((s) => s.preferredAccent);
  const defaultRate = useAppStore((s) => s.speechRate);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeAccent = accent ?? defaultAccent;
  const activeRate = speechRate ?? defaultRate;

  const handlePlay = async () => {
    if (!text.trim()) return;
    if (playing && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
      return;
    }

    setLoading(true);
    try {
      const res = await speechService.generateSpeech({
        vocabularyId,
        text,
        accent: activeAccent,
        speechRate: activeRate,
        partOfSpeech,
      });
      const audio = new Audio(res.audio_url);
      audio.loop = loop;
      audioRef.current = audio;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => {
        setPlaying(false);
        toast.error('Không thể phát tệp âm thanh trả về từ Azure TTS.');
      };
      await audio.play();
      setPlaying(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi phát âm thanh Azure TTS.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1">
      <Button
        variant="outline"
        size={size}
        onClick={handlePlay}
        disabled={loading}
        aria-label={`${label} (${activeAccent})`}
      >
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Volume2 className="h-3.5 w-3.5" />}
        <span>{playing ? 'Đang phát' : label}</span>
      </Button>
      {allowLoop && (
        <Button
          variant={loop ? 'accent' : 'ghost'}
          size="icon"
          className="h-8 w-8"
          onClick={() => {
            const next = !loop;
            setLoop(next);
            if (audioRef.current) audioRef.current.loop = next;
          }}
          aria-label="Lặp lại âm thanh"
          title="Bật/tắt phát lặp lại"
        >
          <Repeat className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
