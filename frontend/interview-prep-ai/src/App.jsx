import React, { Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import UserProvider from "./context/userContext";

const LandingPage = lazy(() => import("./pages/LandingPage"));
const ContactUs = lazy(() => import("./pages/ContactUs"));
const Dashboard = lazy(() => import("./pages/Home/Dashboard"));
const DomainPractice = lazy(() => import("./pages/DomainPrep/DomainPractice"));
const InterviewPrep = lazy(() => import("./pages/InterviewPrep/InterviewPrep"));
const PracticeSessions = lazy(() => import("./pages/Sessions/PracticeSessions"));
const ResumeManagement = lazy(() => import("./pages/ResumePrep/ResumeManagement"));
const ResumeInterviewConfig = lazy(() => import("./pages/ResumePrep/ResumeInterviewConfig"));
const MockInterviewSetup = lazy(() => import("./pages/MockInterview/MockInterviewSetup"));
const MockInterviewSession = lazy(() => import("./pages/MockInterview/MockInterviewSession"));
const AssessmentReport = lazy(() => import("./pages/MockInterview/AssessmentReport"));
const InterviewHistory = lazy(() => import("./pages/History/InterviewHistory"));
const PerformanceAnalytics = lazy(() => import("./pages/Analytics/PerformanceAnalytics"));
const AccountPage = lazy(() => import("./pages/Account/AccountPage"));
const DesignPreview = lazy(() => import("./pages/DesignPreview/DesignPreview"));

const RouteFallback = () => (
  <div
    role="status"
    aria-label="Loading page"
    className="min-h-screen bg-[#F5F4F0] flex items-center justify-center p-6"
  >
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 rounded-full border-2 border-[#D8D6D0] border-t-[#1C1C1C] animate-spin" />
      <p className="text-xs font-semibold text-[#5E5C58]">Loading workspace...</p>
    </div>
  </div>
);

const App = () => {
  return (
    <UserProvider>
      <div>
        <Router>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/contact" element={<ContactUs />} />
              <Route path="/design-preview" element={<DesignPreview />} />

              {/* Authenticated Workspace */}
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/domain-practice" element={<DomainPractice />} />
              <Route path="/resume-prep/new" element={<ResumeInterviewConfig />} />
              <Route path="/mock-interview/new" element={<MockInterviewSetup />} />
              <Route path="/mock-interview/:interviewId" element={<MockInterviewSession />} />
              <Route path="/interview-prep/:sessionId" element={<InterviewPrep />} />

              {/* Authenticated Activity & Reports */}
              <Route path="/resumes" element={<ResumeManagement />} />
              <Route path="/sessions" element={<PracticeSessions />} />
              <Route path="/interviews" element={<InterviewHistory />} />
              <Route path="/interview-report/:interviewId" element={<AssessmentReport />} />
              <Route path="/analytics" element={<PerformanceAnalytics />} />

              {/* Account */}
              <Route path="/account" element={<AccountPage />} />
            </Routes>
          </Suspense>
        </Router>

        <Toaster
          toastOptions={{
            className: "",
            style: {
              fontSize: "13px",
            },
          }}
        />
      </div>
    </UserProvider>
  );
};

export default App;
