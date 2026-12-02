import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { useAuth } from './lib/auth.jsx';
import Login from './pages/Login.jsx';
import Welcome from './pages/Welcome.jsx';
import Feed from './pages/Feed.jsx';
import { EditOuting, NewOuting } from './pages/OutingForm.jsx';
import OutingDetail from './pages/OutingDetail.jsx';
import Groups from './pages/Groups.jsx';
import GroupPage from './pages/GroupPage.jsx';
import JoinInvite from './pages/JoinInvite.jsx';
import Profile from './pages/Profile.jsx';
import Friends from './pages/Friends.jsx';

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen bg-page" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  // First sign-in: finish the profile (year, optional major) before using the app.
  if (!user.year && location.pathname !== '/welcome') {
    return <Navigate to="/welcome" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route path="/welcome" element={<Welcome />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Feed />} />
          <Route path="/new" element={<NewOuting />} />
          <Route path="/outings/:id" element={<OutingDetail />} />
          <Route path="/outings/:id/edit" element={<EditOuting />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/:id" element={<GroupPage />} />
          <Route path="/join/:code" element={<JoinInvite />} />
          <Route path="/profile/:id" element={<Profile />} />
          <Route path="/friends" element={<Friends />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
