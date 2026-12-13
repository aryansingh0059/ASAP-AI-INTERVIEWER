import React from 'react'
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";

import LandingPage from "./pages/LandingPage";
import Dashboard from "./pages/Home/Dashboard";
import InterviewPrep from "./pages/InterviewPrep/InterviewPrep";
import ContactUs from "./pages/ContactUs";
import ResumeManagement from "./pages/ResumePrep/ResumeManagement";
import ResumeInterviewConfig from "./pages/ResumePrep/ResumeInterviewConfig";
import MockInterviewSetup from "./pages/MockInterview/MockInterviewSetup";
import MockInterviewSession from "./pages/MockInterview/MockInterviewSession";
import UserProvider from './context/userContext';

const App = () => {
  return (
    <UserProvider>
    <div>
      <Router>
        <Routes>
          {/* Default Route */}
          <Route path="/" element={<LandingPage />} />

          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/interview-prep/:sessionId" element={<InterviewPrep />} />
          <Route path="/resumes" element={<ResumeManagement />} />
          <Route path="/resume-prep/new" element={<ResumeInterviewConfig />} />
          <Route path="/mock-interview/new" element={<MockInterviewSetup />} />
          <Route path="/mock-interview/:interviewId" element={<MockInterviewSession />} />
          <Route path="/contact" element={<ContactUs />} />

        </Routes>
      </Router>

      <Toaster
        toastOptions={{
          className:"",
          style: {
            fontSize: "13px",
          },
        }} 
      />
    </div>
    </UserProvider>
  );
};

export default App
