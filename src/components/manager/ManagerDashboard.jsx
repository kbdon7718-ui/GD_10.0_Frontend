import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { RoleLayout } from "../RoleLayout";
import { BusinessSectionBoundary } from "../ui/business-section-boundary";

import {
  Receipt,
  Package,
  UserSquare,
  Settings,
  LogOut,
  Users,
  Handshake,
  RefreshCcw,
  Sparkles
} from "lucide-react";

import { useAuth } from "../../utils/authContext";
import { usePageRefresh } from "../../utils/pageRefreshContext";
import { ExpenseManager } from "./ExpenseManager";
import MaalInManager from "./MaalInManager";
import { LabourManager } from "./LabourManager";
import { FeriwalaManager } from "./FeriwalaManager";
import { KabadiwalaManager } from "./KabadiwalaManager";

export function ManagerDashboard() {
  const { user, logout, setRole } = useAuth();
  const { refresh, hasHandler } = usePageRefresh();

  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("expenses");
  const [maalSubTab, setMaalSubTab] = useState("maal-in");

  const SettingsTab = () => (
    <Card className="m-4">
      <CardContent className="space-y-4 p-4">
        <div>
          <p className="text-sm text-gray-500">Name</p>
          <p className="font-medium">{user?.name}</p>
        </div>
        <div>
          <p className="text-sm text-gray-500">Email</p>
          <p className="font-medium">{user?.email}</p>
        </div>
        <Button variant="destructive" onClick={logout} className="w-full">
          <LogOut className="h-4 w-4 mr-2" /> Logout
        </Button>
      </CardContent>
    </Card>
  );

  const navigationItems = [
    { value: "labour", label: "Labour", icon: <UserSquare className="h-5 w-5" /> },
    { value: "expenses", label: "Expense", icon: <Receipt className="h-5 w-5" /> },
    {
      value: "maal-in",
      label: "Stock In",
      icon: <Package className="h-5 w-5" />,
      onSelect: () => {
        setActiveTab("maal-in");
        setMaalSubTab("maal-in");
      },
    },
  ];

  const headerActions = (
    <>
      <Button
        size="sm"
        variant="outline"
        className="role-switch-button"
        onClick={() => setRole("owner")}
        aria-label="Switch to Owner role"
        title="Switch to Owner role"
      >
        <span className="role-switch-button__full">Switch to Owner</span>
        <span className="role-switch-button__compact" aria-hidden="true">Owner</span>
      </Button>
      <Button variant="ghost" size="icon" aria-label="AI Scan" title="AI Scan" onClick={() => navigate("/ai-bot")}>
        <Sparkles className="h-5 w-5" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Refresh" onClick={refresh} disabled={!hasHandler}>
        <RefreshCcw className="h-5 w-5" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Settings" onClick={() => setActiveTab("settings")}>
        <Settings className="h-5 w-5" />
      </Button>
    </>
  );

  return (
    <RoleLayout
      role="manager"
      headerActions={headerActions}
      navItems={navigationItems}
      activeNav={activeTab}
      onNavigate={setActiveTab}
      contentWidth="full"
      sectionKey={`manager:${activeTab}`}
    >

          {activeTab === "labour" && <LabourManager />}

          {activeTab === "expenses" && <ExpenseManager />}

          {/* ================= MAAL IN WITH 3 OPTIONS ================= */}
          {activeTab === "maal-in" && (
            <div className="space-y-4 p-3">

              {/* MINI TABS */}
              <div className="manager-subtabs bg-muted p-1 rounded-lg">
                <Button
                  size="sm"
                  variant={maalSubTab === "maal-in" ? "default" : "ghost"}
                  className="flex-1"
                  onClick={() => setMaalSubTab("maal-in")}
                >
                  <Package className="h-4 w-4 mr-1" />
                  Stock In
                </Button>

                <Button
                  size="sm"
                  variant={maalSubTab === "feriwala" ? "default" : "ghost"}
                  className="flex-1"
                  onClick={() => setMaalSubTab("feriwala")}
                >
                  <Users className="h-4 w-4 mr-1" />
                  Feriwala
                </Button>

                <Button
                  size="sm"
                  variant={maalSubTab === "kabadiwala" ? "default" : "ghost"}
                  className="flex-1"
                  onClick={() => setMaalSubTab("kabadiwala")}
                >
                  <Handshake className="h-4 w-4 mr-1" />
                  Kabadiwala
                </Button>
              </div>

              <BusinessSectionBoundary
                resetKey={`manager:maal-in:${maalSubTab}`}
                sectionName={maalSubTab === "maal-in" ? "Stock In" : maalSubTab === "feriwala" ? "Feriwala" : "Kabadiwala"}
              >
                {maalSubTab === "maal-in" && <MaalInManager />}
                {maalSubTab === "feriwala" && <FeriwalaManager />}
                {maalSubTab === "kabadiwala" && <KabadiwalaManager />}
              </BusinessSectionBoundary>
            </div>
          )}

          {activeTab === "settings" && <SettingsTab />}
    </RoleLayout>
  );
}
