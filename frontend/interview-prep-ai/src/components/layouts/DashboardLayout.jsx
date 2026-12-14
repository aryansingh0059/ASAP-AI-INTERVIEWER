import React from "react";
import AppShell from "../layout/AppShell";

const DashboardLayout = ({ children, pageTitle = "", compact = false, backTo = "/dashboard" }) => {
  return (
    <AppShell pageTitle={pageTitle} compact={compact} backTo={backTo}>
      {children}
    </AppShell>
  );
};

export default DashboardLayout;
