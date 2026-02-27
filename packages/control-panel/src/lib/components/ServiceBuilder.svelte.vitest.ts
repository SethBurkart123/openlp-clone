import { render, screen } from "@testing-library/svelte";
import { describe, expect, test } from "vitest";
import ServiceBuilder from "./ServiceBuilder.svelte";

describe("ServiceBuilder", () => {
  test("renders empty-state guidance for first-run services", () => {
    render(ServiceBuilder, {
      items: []
    });

    expect(screen.getByText(/Service Builder/i)).toBeInTheDocument();
    expect(screen.getByText(/Your service is empty/i)).toBeInTheDocument();
    expect(screen.getByText(/selecting content from the Library Panel/i)).toBeInTheDocument();
  });
});
