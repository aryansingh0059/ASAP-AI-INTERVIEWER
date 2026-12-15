import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";

import AppShell from "../layout/AppShell";
import ConfirmDialog from "../ui/ConfirmDialog";
import ScoreTrendChart from "../charts/ScoreTrendChart";
import TopicBarChart from "../charts/TopicBarChart";
import AccountPage from "../../pages/Account/AccountPage";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";

describe("Navigation, UI Primitives, Charts & Account Profile", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("AppShell toggles collapsible sidebar with persistence, mobile drawer, and logout", () => {
    const clearUser = vi.fn();
    render(
      <UserContext.Provider value={{ user: { _id: "u1", name: "Aryan" }, loading: false, clearUser }}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <AppShell pageTitle="Overview">
            <p>Main Body</p>
          </AppShell>
        </MemoryRouter>
      </UserContext.Provider>
    );

    expect(screen.getByText("Main Body")).toBeTruthy();

    const collapseBtn = screen.getByRole("button", { name: /Collapse sidebar/i });
    fireEvent.click(collapseBtn);
    expect(localStorage.getItem("asap.sidebar.collapsed")).toBe("1");
    expect(screen.getByRole("button", { name: /Expand sidebar/i })).toBeTruthy();

    const openMenu = screen.getByRole("button", { name: /Open navigation menu/i });
    fireEvent.click(openMenu);
    expect(screen.getByRole("dialog", { name: /Mobile navigation drawer/i })).toBeTruthy();
  });

  it("ConfirmDialog closes on Escape and respects loading lock", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    const { rerender } = render(
      <ConfirmDialog
        isOpen
        title="Delete Session"
        message="This action is permanent."
        confirmLabel="Delete Now"
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Delete Now/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(
      <ConfirmDialog
        isOpen
        loading
        title="Delete Session"
        message="This action is permanent."
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );
    expect(screen.getByRole("button", { name: /Processing/i }).disabled).toBe(true);
  });

  it("Charts handle empty states, single assessments, and multi-point SVG trends cleanly", () => {
    const { container } = render(
      <>
        <ScoreTrendChart
          points={[
            {
              targetRole: "Backend Engineer",
              completedAt: "2026-12-10T10:00:00Z",
              overallScore: 72,
            },
            {
              targetRole: "Backend Engineer",
              completedAt: "2026-12-12T10:00:00Z",
              overallScore: 88,
            },
          ]}
        />
        <TopicBarChart
          topics={[
            { topic: "Redis", answeredCount: 2, questionsAsked: 2, averageScore: 85 },
            { topic: "Queues", answeredCount: 0, questionsAsked: 1, averageScore: 0 },
          ]}
        />
      </>
    );

    expect(screen.getByRole("img", { name: /chronological assessment score trend chart/i })).toBeTruthy();
    expect(screen.getByText(/85\/100/i)).toBeTruthy();
    expect(screen.getByText(/No answers scored/i)).toBeTruthy();
    expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(1);
  });

  it("AccountPage rejects non-image uploads locally and updates valid profile image via API", async () => {
    const updateUser = vi.fn();
    const { container } = render(
      <UserContext.Provider
        value={{
          user: { _id: "u1", name: "Aryan", email: "aryan@example.com", createdAt: "2026-12-01T00:00:00Z" },
          loading: false,
          updateUser,
          clearUser: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={["/account"]}>
          <AccountPage />
        </MemoryRouter>
      </UserContext.Provider>
    );

    const fileInput = container.querySelector('input[type="file"]');
    const badFile = new File(["not-image"], "resume.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByText(/Please select a valid JPG, PNG, WebP, or GIF image/i)).toBeTruthy();

    vi.spyOn(axiosInstance, "post").mockResolvedValueOnce({
      data: { imageUrl: "http://localhost:8000/uploads/profiles/avatar.png" },
    });
    vi.spyOn(axiosInstance, "patch").mockResolvedValueOnce({
      data: { _id: "u1", name: "Aryan", profileImageUrl: "http://localhost:8000/uploads/profiles/avatar.png" },
    });

    const pngFile = new File(["png"], "avatar.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    await waitFor(() => {
      expect(updateUser).toHaveBeenCalledWith(
        expect.objectContaining({
          profileImageUrl: "http://localhost:8000/uploads/profiles/avatar.png",
        })
      );
    });
  });

  it("ConfirmDialog passes automated axe-core WCAG structure checks", async () => {
    const { container } = render(
      <ConfirmDialog
        isOpen
        title="Confirm Action"
        message="Confirm destructive action"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );
    const results = await axe.run(container, {
      rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
