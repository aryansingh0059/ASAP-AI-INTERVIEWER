import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";

import Login from "../Auth/Login";
import SignUp from "../Auth/SignUp";
import LandingPage from "../LandingPage";
import DomainPractice from "../DomainPrep/DomainPractice";
import MockInterviewSetup from "../MockInterview/MockInterviewSetup";
import ResumeManagement from "../ResumePrep/ResumeManagement";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

describe("Authentication, Forms, Landing Video & Preparation Pages", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("Login validates email/password and stores token + updates user on success", async () => {
    const updateUser = vi.fn();
    render(
      <UserContext.Provider value={{ user: null, loading: false, updateUser }}>
        <MemoryRouter>
          <Login setCurrentPage={vi.fn()} />
        </MemoryRouter>
      </UserContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /LOGIN/i }));
    expect(screen.getByRole("alert").textContent).toMatch(/valid email/i);

    fireEvent.change(screen.getByPlaceholderText("john@example.com"), {
      target: { value: "aryan@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /LOGIN/i }));
    expect(screen.getByRole("alert").textContent).toMatch(/enter the password/i);

    vi.spyOn(axiosInstance, "post").mockResolvedValueOnce({
      data: { _id: "u1", name: "Aryan", email: "aryan@example.com", token: "jwt-abc" },
    });
    fireEvent.change(screen.getByPlaceholderText("Min 8 Characters"), {
      target: { value: "StrongPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /LOGIN/i }));

    await waitFor(() => {
      expect(localStorage.getItem("token")).toBe("jwt-abc");
      expect(updateUser).toHaveBeenCalled();
    });
  });

  it("SignUp validates missing fields before calling registration endpoint", () => {
    render(
      <UserContext.Provider value={{ user: null, loading: false, updateUser: vi.fn() }}>
        <MemoryRouter>
          <SignUp setCurrentPage={vi.fn()} />
        </MemoryRouter>
      </UserContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /SIGN UP/i }));
    expect(screen.getByRole("alert").textContent).toMatch(/full name/i);
  });

  it("LandingPage renders sound-only DemoVideoFrame controls (no native controls) and toggles mute", () => {
    const { container } = render(
      <UserContext.Provider value={{ user: null, loading: false, clearUser: vi.fn() }}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </UserContext.Provider>
    );

    const videos = container.querySelectorAll("video");
    expect(videos.length).toBeGreaterThanOrEqual(1);
    videos.forEach((v) => {
      expect(v.hasAttribute("controls")).toBe(false);
    });

    const soundBtn = screen.getAllByRole("button", { name: /Turn sound on/i })[0];
    expect(soundBtn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(soundBtn);
    expect(soundBtn.getAttribute("aria-pressed")).toBe("true");
  });

  it("DomainPractice validates required fields and submits Mode 1 AI + Session creation", async () => {
    vi.spyOn(axiosInstance, "get").mockResolvedValue({ data: [] });
    const postSpy = vi
      .spyOn(axiosInstance, "post")
      .mockResolvedValueOnce({ data: [{ question: "Q1", answer: "A1" }] })
      .mockResolvedValueOnce({ data: { session: { _id: "sess-1" } } });

    render(
      <UserContext.Provider value={{ user: { _id: "u1", name: "Aryan" }, loading: false, clearUser: vi.fn() }}>
        <MemoryRouter initialEntries={["/domain-practice"]}>
          <DomainPractice />
        </MemoryRouter>
      </UserContext.Provider>
    );

    // Preset fills fields cleanly
    fireEvent.click(screen.getByRole("button", { name: /Backend Node.js Engineer/i }));
    fireEvent.click(screen.getByRole("button", { name: /Start Practice Session/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(API_PATHS.AI.GENERATE_QUESTIONS, expect.anything());
      expect(postSpy).toHaveBeenCalledWith(API_PATHS.SESSION.CREATE, expect.anything());
    });
  });

  it("MockInterviewSetup creates a Mode 3 session cleanly", async () => {
    vi.spyOn(axiosInstance, "get").mockResolvedValue({ data: { resumes: [] } });
    const postSpy = vi.spyOn(axiosInstance, "post").mockResolvedValueOnce({
      data: { interview: { _id: "mi-1" } },
    });

    render(
      <UserContext.Provider value={{ user: { _id: "u1", name: "Aryan" }, loading: false, clearUser: vi.fn() }}>
        <MemoryRouter initialEntries={["/mock-interview/new"]}>
          <MockInterviewSetup />
        </MemoryRouter>
      </UserContext.Provider>
    );

    const roleInput = await screen.findByPlaceholderText(/e\.g\., Backend Engineer/i);
    fireEvent.change(roleInput, { target: { value: "Systems Engineer" } });
    fireEvent.click(screen.getByRole("button", { name: /Start Interactive Interview/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        API_PATHS.MOCK_INTERVIEW.CREATE,
        expect.objectContaining({ targetRole: "Systems Engineer" }),
        expect.anything()
      );
    });
  });

  it("ResumeManagement rejects non-PDF upload on client side and handles async 202 enqueue", async () => {
    vi.spyOn(axiosInstance, "get").mockResolvedValue({ data: { resumes: [] } });
    const postSpy = vi.spyOn(axiosInstance, "post").mockResolvedValueOnce({
      status: 202,
      data: {
        jobId: "job-1",
        resume: { _id: "res-1", fileName: "cv.pdf", processingStatus: "queued" },
      },
    });

    const { container } = render(
      <UserContext.Provider value={{ user: { _id: "u1", name: "Aryan" }, loading: false, clearUser: vi.fn() }}>
        <MemoryRouter initialEntries={["/resumes"]}>
          <ResumeManagement />
        </MemoryRouter>
      </UserContext.Provider>
    );

    const input = container.querySelector('input[type="file"]');
    const badFile = new File(["txt"], "notes.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [badFile] } });
    expect(screen.getByText(/Unsupported file format\. Only PDF files/i)).toBeTruthy();

    const pdfFile = new File(["%PDF-1.4"], "cv.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [pdfFile] } });
    fireEvent.submit(input.closest("form"));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        API_PATHS.RESUME.UPLOAD,
        expect.any(FormData),
        expect.anything()
      );
    });
  });

  it("Login form satisfies automated axe-core accessibility rules", async () => {
    const { container } = render(
      <UserContext.Provider value={{ user: null, loading: false, updateUser: vi.fn() }}>
        <MemoryRouter>
          <Login setCurrentPage={vi.fn()} />
        </MemoryRouter>
      </UserContext.Provider>
    );
    const results = await axe.run(container, {
      rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
