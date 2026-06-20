import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/app/layout/AppLayout";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { CategoriesPage } from "@/features/categories/CategoriesPage";
import { CardsPage } from "@/features/cards/CardsPage";
import { ImportPage } from "@/features/import/ImportPage";
import { StudyPage } from "@/features/study/StudyPage";
import { StatsPage } from "@/features/stats/StatsPage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { WordListsPage } from "@/features/lists/WordListsPage";

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/study" element={<StudyPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/cards" element={<CardsPage />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/lists" element={<WordListsPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
