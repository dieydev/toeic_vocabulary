import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { ThemeProvider } from '@/components/layout/ThemeProvider';
import { AuthProvider } from '@/features/auth/AuthContext';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';

import { LandingPage } from '@/pages/public/LandingPage';
import { NotFoundPage } from '@/pages/public/NotFoundPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { OnboardingPage } from '@/pages/auth/OnboardingPage';

import { DashboardPage } from '@/pages/app/DashboardPage';
import { UploadDocumentPage } from '@/pages/imports/UploadDocumentPage';
import { ImportPreviewPage } from '@/pages/imports/ImportPreviewPage';
import { CollectionsPage } from '@/pages/vocabulary/CollectionsPage';
import { VocabularyDetailPage } from '@/pages/vocabulary/VocabularyDetailPage';
import { FavoriteWordsPage } from '@/pages/vocabulary/FavoriteWordsPage';
import { DailyLearningPage } from '@/pages/learning/DailyLearningPage';
import { FlashcardsPage } from '@/pages/learning/FlashcardsPage';
import { ListeningPracticePage } from '@/pages/learning/ListeningPracticePage';
import { PronunciationPracticePage } from '@/pages/learning/PronunciationPracticePage';
import { SmartReviewPage } from '@/pages/learning/SmartReviewPage';
import { QuizCenterPage } from '@/pages/quiz/QuizCenterPage';
import { AiTutorPage } from '@/pages/tutor/AiTutorPage';
import { AnalyticsPage } from '@/pages/analytics/AnalyticsPage';
import { LearningCalendarPage } from '@/pages/analytics/LearningCalendarPage';
import { ProfileSettingsPage } from '@/pages/settings/ProfileSettingsPage';

import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminVocabularyPage } from '@/pages/admin/AdminVocabularyPage';
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { AiUsageMonitoringPage } from '@/pages/admin/AiUsageMonitoringPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppRoutes() {
  return (
    <Routes>
      {/* Public & Auth */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      {/* Authenticated App */}
      <Route element={<ProtectedRoute />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/upload" element={<UploadDocumentPage />} />
          <Route path="/import-preview" element={<ImportPreviewPage />} />
          <Route path="/collections" element={<CollectionsPage />} />
          <Route path="/vocabulary/:id" element={<VocabularyDetailPage />} />
          <Route path="/learn" element={<DailyLearningPage />} />
          <Route path="/flashcards" element={<FlashcardsPage />} />
          <Route path="/listening" element={<ListeningPracticePage />} />
          <Route path="/pronunciation" element={<PronunciationPracticePage />} />
          <Route path="/quiz" element={<QuizCenterPage />} />
          <Route path="/reviews" element={<SmartReviewPage />} />
          <Route path="/ai-tutor" element={<AiTutorPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/calendar" element={<LearningCalendarPage />} />
          <Route path="/favorites" element={<FavoriteWordsPage />} />
          <Route path="/settings" element={<ProfileSettingsPage />} />
        </Route>
      </Route>

      {/* Admin Routes */}
      <Route element={<ProtectedRoute requireAdmin />}>
        <Route element={<AppShell />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/vocabulary" element={<AdminVocabularyPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/ai-usage" element={<AiUsageMonitoringPage />} />
        </Route>
      </Route>

      {/* Fallback 404 */}
      <Route path="/error" element={<NotFoundPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
              <Toaster richColors position="top-right" />
            </BrowserRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
