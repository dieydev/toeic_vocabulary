import { create } from 'zustand';
import type { AccentType, ThemePreference } from '@/types/database';
import type { DocumentExtractionResult } from '@/lib/document-parser';

interface PendingImportState {
  file: File;
  extraction: DocumentExtractionResult;
}

interface AppStoreState {
  theme: ThemePreference;
  mobileSidebarOpen: boolean;
  preferredAccent: AccentType;
  speechRate: number;
  pendingImport: PendingImportState | null;
  activeImportJobId: string | null;
  setTheme: (theme: ThemePreference) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setPreferredAccent: (accent: AccentType) => void;
  setSpeechRate: (rate: number) => void;
  setPendingImport: (data: PendingImportState | null) => void;
  setActiveImportJobId: (jobId: string | null) => void;
}

export const useAppStore = create<AppStoreState>((set) => ({
  theme: 'system',
  mobileSidebarOpen: false,
  preferredAccent: 'en-US',
  speechRate: 1.0,
  pendingImport: null,
  activeImportJobId: null,
  setTheme: (theme) => set({ theme }),
  setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
  setPreferredAccent: (preferredAccent) => set({ preferredAccent }),
  setSpeechRate: (speechRate) => set({ speechRate }),
  setPendingImport: (pendingImport) => set({ pendingImport }),
  setActiveImportJobId: (activeImportJobId) => set({ activeImportJobId }),
}));
