import { Route, Routes } from 'react-router-dom';
import { Layout, ProtectedRoute } from './components/Layout.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import HomePage from './pages/HomePage.jsx';
import SpacesPage from './pages/SpacesPage.jsx';
import SpaceDetailPage from './pages/SpaceDetailPage.jsx';
import MonitorPage from './pages/MonitorPage.jsx';
import EntryPage from './pages/EntryPage.jsx';
import BillingPage from './pages/BillingPage.jsx';
import ClientsPage from './pages/ClientsPage.jsx';
import ClientDetailPage from './pages/ClientDetailPage.jsx';
import CarsPage from './pages/CarsPage.jsx';
import EventsPage from './pages/EventsPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

const guard = (element) => <ProtectedRoute>{element}</ProtectedRoute>;

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="spaces" element={<SpacesPage />} />
          <Route path="spaces/:id" element={<SpaceDetailPage />} />
          <Route path="monitor" element={<MonitorPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="entry" element={guard(<EntryPage />)} />
          <Route path="billing" element={guard(<BillingPage />)} />
          <Route path="clients" element={guard(<ClientsPage />)} />
          <Route path="clients/:id" element={guard(<ClientDetailPage />)} />
          <Route path="cars" element={guard(<CarsPage />)} />
          <Route path="events" element={guard(<EventsPage />)} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
