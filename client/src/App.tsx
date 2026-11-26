import { Navigate, Route, Routes } from "react-router-dom";
import { TreePine } from "lucide-react";
import { useAuth } from "./state/AuthContext";
import { AppShell } from "./components/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { PeoplePage } from "./pages/PeoplePage";
import { PersonPage } from "./pages/PersonPage";
import { TreePage } from "./pages/TreePage";
import { CalendarPage } from "./pages/CalendarPage";
import { EventsPage } from "./pages/EventsPage";
import { StatsPage } from "./pages/StatsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { AdminPage } from "./pages/AdminPage";

function Splash() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-cream">
      <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-primary text-white">
        <TreePine size={28} />
      </div>
      <p className="text-sm font-bold text-ink-faint">Family Tree</p>
    </div>
  );
}

export function App() {
  const { me, loading, isAdmin } = useAuth();

  if (loading) return <Splash />;

  return (
    <Routes>
      <Route path="/login" element={me ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route element={me ? <AppShell /> : <Navigate to="/login" replace />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/people" element={<PeoplePage />} />
        <Route path="/people/:id" element={<PersonPage />} />
        <Route path="/tree" element={<TreePage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/events" element={isAdmin ? <EventsPage /> : <Navigate to="/" replace />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/settings" element={isAdmin ? <SettingsPage /> : <Navigate to="/" replace />} />
        <Route path="/admins" element={isAdmin ? <AdminPage /> : <Navigate to="/" replace />} />
      </Route>
      <Route path="*" element={<Navigate to={me ? "/" : "/login"} replace />} />
    </Routes>
  );
}
