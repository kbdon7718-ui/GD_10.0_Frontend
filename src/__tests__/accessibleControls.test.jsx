import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Textarea } from "../components/ui/textarea";

afterEach(cleanup);

test("associates legacy sibling labels with shared form controls", async () => {
  render(<div><Label>Amount</Label><Input type="number" /></div>);
  const input = screen.getByRole("spinbutton", { name: "Amount" });
  await waitFor(() => expect(input).toHaveAttribute("id"));
  expect(screen.getByText("Amount")).toHaveAttribute("for", input.id);
});

test("preserves explicit names and names standalone shared controls", () => {
  render(
    <>
      <Textarea aria-label="Notes" />
      <Select defaultValue="cash">
        <SelectTrigger><SelectValue placeholder="Payment mode" /></SelectTrigger>
        <SelectContent><SelectItem value="cash">Cash</SelectItem></SelectContent>
      </Select>
    </>
  );
  expect(screen.getByRole("textbox", { name: "Notes" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: /cash|payment mode/i })).toBeInTheDocument();
});
