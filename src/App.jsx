import { lazy, Suspense, useEffect, useState } from "react";
import { Toaster } from "./components/ui/sonner";

import { Login } from "./components/Owner/Login";
import { ApplicationStatus } from "./components/Owner/ApplicationStatus";
import { BrandMark } from "./components/BrandMark";
import { Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider, useAuth } from "./utils/authContext";
import { TemporaryLocalPartnershipProvider } from "./utils/temporaryLocalPartnershipContext";
import { PageRefreshProvider } from "./utils/pageRefreshContext";
import { AppConfigProvider } from "./utils/appConfigContext";

const OwnersDashboard = lazy(() =>
  import("./components/Owner/OwnersDashboard").then((module) => ({
    default: module.OwnersDashboard,
  }))
);
const ManagerDashboard = lazy(() =>
  import("./components/manager/ManagerDashboard").then((module) => ({
    default: module.ManagerDashboard,
  }))
);
const VendorDashboard = lazy(() =>
  import("./components/vendor/VendorDashboard").then((module) => ({
    default: module.VendorDashboard,
  }))
);
const AdminDashboard = lazy(() =>
  import("./components/admin/AdminDashboard").then((module) => ({
    default: module.AdminDashboard,
  }))
);
const AiBotPage = lazy(() => import("./components/ai/AiBotPage"));

function SplashScreen() {
  return (
    <div className="app-auth-shell gt-splash bg-muted" role="status" aria-label="Loading">
      <BrandMark size="lg" />
      <span className="gt-spinner" aria-hidden="true" />
    </div>
  );
}

function AppContent() {
  const { role, loading, session, disableDevAdminBypass } = useAuth();
  const [loginMode, setLoginMode] = useState("user");
  const [activeSection, setActiveSection] = useState("dashboard");

  // A leftover development bypass must never skip the sign-in form.
  useEffect(() => {
    if (!session) disableDevAdminBypass();
  }, [session, disableDevAdminBypass]);

  // Wait for the stored session to be read, so a signed-in user goes straight
  // to their dashboard after a refresh.
  if (loading) return <SplashScreen />;

  if (!session) {
    return (
      <Login
        expectedRole={loginMode === "admin" ? "admin" : null}
        onSwitchMode={() => setLoginMode((mode) => (mode === "admin" ? "user" : "admin"))}
      />
    );
  }
  if (role === "applicant") return <ApplicationStatus />;
  if (role === "vendor") return <VendorDashboard />;
  if (role === "admin") return <AdminDashboard />;

  if (role === "manager") {
    return (
      <Routes>
        <Route path="/" element={<ManagerDashboard />} />
        <Route path="/ai-bot" element={<AiBotPage role="manager" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  if (role === "owner") {
    return (
      <Routes>
        <Route
          path="/"
          element={
            <OwnersDashboard
              activeSection={activeSection}
              setActiveSection={setActiveSection}
            />
          }
        />
        <Route path="/ai-bot" element={<AiBotPage role="owner" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return null;
}

export default function App() {
  return (
    <AppConfigProvider>
      <AuthProvider>
        <TemporaryLocalPartnershipProvider>
          <PageRefreshProvider>
            <Suspense fallback={null}>
              <AppContent />
            </Suspense>
            <Toaster />
          </PageRefreshProvider>
        </TemporaryLocalPartnershipProvider>
      </AuthProvider>
    </AppConfigProvider>
  );
}
