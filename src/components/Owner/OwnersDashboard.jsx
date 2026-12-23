import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { RoleLayout } from "../RoleLayout";
import { BusinessSectionBoundary } from "../ui/business-section-boundary";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "../ui/tabs";

import {
  LayoutDashboard,
  BookOpen,
  Package,
  Users,
  Factory,
  Settings,
  LogOut,
  RefreshCcw,
  Sparkles,
} from "lucide-react";

import { useAuth } from "../../utils/authContext";
import { usePageRefresh } from "../../utils/pageRefreshContext";

/* SECTIONS */
import DashboardOverview from "./DashboardOverview";
// import OwnerDashboard from "./OwnerDashboard";
import { DailyDataBook } from "./DailyDataBook";
import { RokadiUpdate } from "./RokadiUpdate";
import MaalIn from "./MaalIn";
import { FeriwalaSection } from "./FeriwalaSection";
import KabadiwalaSection from "./KabadiwalaSection";
import { LabourSection } from "./LabourSection";
import { MillSection } from "./MillSection";
import RatesUpdate from "./RatesUpdate";

export function OwnersDashboard() {
  const { user, logout, setRole } = useAuth();
  const { refresh, hasHandler } = usePageRefresh();

  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("dashboard");

  /* merged sub-tabs */
  const [maalTab, setMaalTab] = useState("maalin");
  const [dailyTab, setDailyTab] = useState("daily");
  const [millTab, setMillTab] = useState("mill");

  const navigationItems = [
    { value: "labour", label: "Labour", icon: <Users className="h-5 w-5" /> },
    { value: "maal", label: "Stock", icon: <Package className="h-5 w-5" /> },
    { value: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-6 w-6" /> },
    { value: "daily", label: "Daily", icon: <BookOpen className="h-5 w-5" /> },
    { value: "mill", label: "Mills", icon: <Factory className="h-5 w-5" /> },
  ];

  const headerActions = (
    <>
      <Button
        size="sm"
        variant="outline"
        className="role-switch-button"
        onClick={() => setRole("manager")}
        aria-label="Switch to Manager role"
        title="Switch to Manager role"
      >
        <span className="role-switch-button__full">Switch to Manager</span>
        <span className="role-switch-button__compact" aria-hidden="true">Manager</span>
      </Button>
      <Button
        size="icon"
        variant="ghost"
        onClick={() => navigate("/ai-bot")}
        aria-label="AI Scan"
        title="AI Scan"
      >
        <Sparkles />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        onClick={refresh}
        disabled={!hasHandler}
        aria-label="Refresh"
      >
        <RefreshCcw />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        onClick={() => setActiveTab("settings")}
        aria-label="Settings"
      >
        <Settings />
      </Button>
    </>
  );

  return (
    <RoleLayout
      role="owner"
      headerActions={headerActions}
      navItems={navigationItems}
      activeNav={activeTab}
      onNavigate={setActiveTab}
      contentWidth="full"
      sectionKey={`owner:${activeTab}`}
    >

        {/* DASHBOARD */}
        {activeTab === "dashboard" && <DashboardOverview />}

        {/* DAILY BOOK + ROKADI */}
        {activeTab === "daily" && (
          <>
            <Tabs
              value={dailyTab}
              onValueChange={setDailyTab}
              className="mb-4"
            >
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="rokadi">Cash Book</TabsTrigger>
                <TabsTrigger value="daily">Daily Book</TabsTrigger>
              </TabsList>
            </Tabs>

            <BusinessSectionBoundary
              resetKey={`owner:daily:${dailyTab}`}
              sectionName={dailyTab === "daily" ? "Daily Book" : "Cash Book"}
            >
              {dailyTab === "daily" && <DailyDataBook />}
              {dailyTab === "rokadi" && <RokadiUpdate />}
            </BusinessSectionBoundary>
          </>
        )}

        {/* MAAL + FERIWALA + KABADIWALA */}
        {activeTab === "maal" && (
          <>
            <Tabs
              value={maalTab}
              onValueChange={setMaalTab}
              className="mb-4"
            >
              <TabsList className="grid grid-cols-3 w-full">
                <TabsTrigger value="maalin">Stock In</TabsTrigger>
                <TabsTrigger value="feriwala">Feriwala</TabsTrigger>
                <TabsTrigger value="kabadiwala">Kabadiwala</TabsTrigger>
              </TabsList>
            </Tabs>

            <BusinessSectionBoundary
              resetKey={`owner:maal:${maalTab}`}
              sectionName={maalTab === "maalin" ? "Stock In" : maalTab === "feriwala" ? "Feriwala" : "Kabadiwala"}
            >
              {maalTab === "maalin" && <MaalIn />}
              {maalTab === "feriwala" && <FeriwalaSection />}
              {maalTab === "kabadiwala" && <KabadiwalaSection />}
            </BusinessSectionBoundary>
          </>
        )}

        {/* LABOUR */}
        {activeTab === "labour" && <LabourSection />}

        {/* MILL + RATES */}
        {activeTab === "mill" && (
          <>
            <Tabs
              value={millTab}
              onValueChange={setMillTab}
              className="mb-4"
            >
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="mill">Party / Mill</TabsTrigger>
                <TabsTrigger value="rates">Rates</TabsTrigger>
              </TabsList>
            </Tabs>

            <BusinessSectionBoundary
              resetKey={`owner:mill:${millTab}`}
              sectionName={millTab === "mill" ? "Party / Mill" : "Rates"}
            >
              {millTab === "mill" && <MillSection />}
              {millTab === "rates" && <RatesUpdate />}
            </BusinessSectionBoundary>
          </>
        )}

        {/* SETTINGS */}
        {activeTab === "settings" && (
          <Card>
            <CardContent className="space-y-4 p-4">
              <div>
                <p className="text-sm text-muted-foreground">Name</p>
                <p className="font-semibold">{user?.name}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Email</p>
                <p className="font-semibold">{user?.email}</p>
              </div>

              <Button
                variant="destructive"
                className="w-full"
                onClick={logout}
              >
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </CardContent>
          </Card>
        )}
    </RoleLayout>
  );
}

export default OwnersDashboard;
