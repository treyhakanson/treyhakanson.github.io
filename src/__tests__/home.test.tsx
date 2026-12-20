import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppCards } from "../components/AppCards";
import { Contact } from "../components/Contact";

describe("Contact", () => {
  it("shows the name and title", () => {
    render(<Contact />);
    expect(screen.getByRole("heading", { name: "Trey Hakanson" })).toBeTruthy();
    expect(screen.getByText("Fullstack Software Engineer")).toBeTruthy();
  });

  it("links to LinkedIn and GitHub in a new tab", () => {
    render(<Contact />);
    const linkedin = screen.getByRole("link", { name: "LinkedIn" });
    const github = screen.getByRole("link", { name: "GitHub" });
    expect(linkedin.getAttribute("href")).toBe(
      "https://www.linkedin.com/in/trey-hakanson/",
    );
    expect(github.getAttribute("href")).toBe("https://github.com/treyhakanson");
    expect(linkedin.getAttribute("target")).toBe("_blank");
  });
});

describe("AppCards", () => {
  it("links to the same four projects as the old page", () => {
    render(<AppCards />);
    const hrefs = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      "/photography",
      "/wordwork.html",
      "/sightwords.html",
      "/habit-tracker",
    ]);
    expect(screen.getByText("Photo Galleries")).toBeTruthy();
    expect(screen.getByText("Word Work")).toBeTruthy();
    expect(screen.getByText("Sight Words")).toBeTruthy();
    expect(screen.getByText("Habit Tracker")).toBeTruthy();
  });
});
