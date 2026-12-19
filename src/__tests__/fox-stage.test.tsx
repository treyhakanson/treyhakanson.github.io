import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FoxStage } from "../components/FoxStage";

describe("FoxStage", () => {
  it("shows the emoji while the 3D fox loads", () => {
    const { container } = render(<FoxStage />);
    const stage = container.querySelector(".FoxStage");
    expect(stage?.getAttribute("data-status")).toBe("loading");
    expect(container.querySelector(".FoxFallback")?.textContent).toContain("🦊");
  });

  it("keeps the emoji when WebGL is unavailable", async () => {
    // jsdom has no WebGL, so the renderer fails exactly as it would in a
    // browser without it. Silence jsdom's "not implemented" noise.
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(<FoxStage />);
    await waitFor(() =>
      expect(
        container.querySelector(".FoxStage")?.getAttribute("data-status"),
      ).toBe("failed"),
    );
    expect(container.querySelector(".FoxFallback")?.textContent).toContain("🦊");
    expect(container.querySelector("canvas")).toBeNull();
  });
});
