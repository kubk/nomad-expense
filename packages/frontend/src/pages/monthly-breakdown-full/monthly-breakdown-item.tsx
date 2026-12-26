import { MonthlyData } from "api";
import { formatAmount } from "../../shared/currency-formatter";
import { familyStore } from "@/store/family-store";
import { getShortMonthName } from "@/shared/date-utils";
import { cn } from "@/lib/utils";

export function MonthlyBreakdownItem({
  month,
  index,
  totalItems,
  maxAmount,
  onMonthClick,
}: {
  month: MonthlyData;
  index: number;
  totalItems: number;
  maxAmount: number;
  onMonthClick: (month: MonthlyData) => void;
}) {
  const isIncomeOnly = month.usdExpenses === 0 && month.usdIncome > 0;

  return (
    <div key={month.month}>
      <div
        className="cursor-pointer transition-colors p-4"
        onClick={() => onMonthClick(month)}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-medium text-foreground">
              {getShortMonthName(month.monthNumber)} {month.year}
            </div>
            <div
              className={cn(
                "font-semibold font-mono",
                isIncomeOnly
                  ? "text-green-600 dark:text-green-400"
                  : "text-foreground",
              )}
            >
              {isIncomeOnly && "+"}
              {formatAmount(
                isIncomeOnly ? month.usdIncome : month.usdExpenses,
                familyStore.baseCurrency,
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <AmountBar
              amount={month.usdExpenses}
              maxAmount={maxAmount}
              className="bg-primary"
            />
            <AmountBar
              amount={month.usdIncome}
              maxAmount={maxAmount}
              className="bg-green-500 dark:bg-green-400"
            />
          </div>
        </div>
      </div>
      {index < totalItems - 1 && <div className="border-b border-border" />}
    </div>
  );
}

function AmountBar({
  amount,
  maxAmount,
  className,
}: {
  amount: number;
  maxAmount: number;
  className: string;
}) {
  if (amount <= 0) return null;
  const barWidth = Math.max((amount / maxAmount) * 100, 2); // Minimum 2% width

  return (
    <div className="relative h-2 bg-muted/10 rounded-full overflow-hidden">
      <div
        className={cn(
          "h-full rounded-full transition-all duration-500",
          className,
        )}
        style={{ width: `${barWidth}%` }}
      />
    </div>
  );
}
