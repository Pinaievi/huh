import { Route, Routes } from "react-router-dom";
import { GuestOnly, RequireAuth } from "./auth/routes";
import { BoardsPage } from "./pages/BoardsPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RegisterPage } from "./pages/RegisterPage";
import { BoardLayout } from "./pages/board/BoardLayout";
import { GitView } from "./pages/board/GitView";
import { KanbanView } from "./pages/board/KanbanView";
import { ListView } from "./pages/board/ListView";
import { MembersView } from "./pages/board/MembersView";
import { SprintsView } from "./pages/board/SprintsView";

export function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route path="/" element={<BoardsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/boards/:boardId" element={<BoardLayout />}>
          <Route index element={<KanbanView />} />
          <Route path="list" element={<ListView />} />
          <Route path="sprints" element={<SprintsView />} />
          <Route path="git" element={<GitView />} />
          <Route path="members" element={<MembersView />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
