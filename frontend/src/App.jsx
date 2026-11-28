import React, { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';

import ApplicationGate from './components/Auth_Component/ApplicationGate/ApplicationGate';
import ProtectedRoute from './components/Auth_Component/ProtectedRoute/ProtectedRoute';
import AdminRoute from './components/Auth_Component/AdminRoute/AdminRoute';
import VerificationScreen from './components/Auth_Component/VerificationScreen/VerificationScreen';
import { PreferencesProvider } from './context/PreferencesContext';

const Auth = lazy(() => import('./pages/Auth/Auth'));
const Home = lazy(() => import('./pages/Home/Home'));
const AdminPage = lazy(() => import('./pages/Admin/AdminPage'));

function App() {
  return (
    <PreferencesProvider>
      <Suspense fallback={<VerificationScreen message="Đang kiểm tra tài khoản..." />}>
        <Routes>
          <Route element={<ApplicationGate />}>
            <Route path="/login" element={<Auth />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/*" element={<Home />} />
              <Route path="/dashboard" element={<AdminRoute><AdminPage /></AdminRoute>} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </PreferencesProvider>

  );
}

export default App;
