import { it, expect } from "bun:test";
import { reportedStatements } from "../src/selected-reply";
it("retains only exact statements from the selected message and never upgrades a report to evidence", () => {
  const result = reportedStatements(
    "Thanks. The price is €700. I will send the invoice.",
    {
      statements: [
        { kind: "acknowledgement", quote: "Thanks." },
        { kind: "answer", quote: "The price is €700." },
        { kind: "promise", quote: "I will send the invoice." },
        { kind: "answer", quote: "The invoice confirms this." },
      ],
    },
  );
  expect(result).toEqual([
    { kind: "acknowledgement", quote: "Thanks." },
    { kind: "answer", quote: "The price is €700." },
    { kind: "promise", quote: "I will send the invoice." },
  ]);
});
