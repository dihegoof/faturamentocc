import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ImportProgress } from "@/components/cargo/ImportProgress";

describe("ImportProgress", () => {
  it("mostra a contagem e a porcentagem do avanço", () => {
    render(<ImportProgress done={3} total={10} />);

    expect(screen.getByText("3 / 10 - 30%")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "30");
    expect(bar).toHaveStyle({ width: "30%" });
  });

  it("não divide por zero quando ainda não há nada importado", () => {
    render(<ImportProgress done={0} total={0} />);

    expect(screen.getByText("0 / 0 - 0%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveStyle({ width: "0%" });
  });
});
