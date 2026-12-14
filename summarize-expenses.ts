import { readFileSync } from "node:fs";
import { join } from "node:path";

export function summarizeExpenses(filePath: string): Map<string, number> {
  const lines = readFileSync(filePath, "utf-8").trim().split(/\r?\n/);
  const totals = new Map<string, number>();

  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const [, category, amountRaw] = line.split(",");
    const amount = Number(amountRaw);
    if (!category || Number.isNaN(amount)) {
      throw new Error(`Некоректний рядок: "${line}"`);
    }
    totals.set(category, (totals.get(category) ?? 0) + amount);
  }

  return totals;
}

const totals = summarizeExpenses(join(import.meta.dirname, "expenses.csv"));

const rows = [...totals.entries()]
  .sort(([, a], [, b]) => b - a)
  .map(([category, sum]) => ({ "Категорія": category, "Сума, грн": sum.toFixed(2) }));

console.table(rows);
