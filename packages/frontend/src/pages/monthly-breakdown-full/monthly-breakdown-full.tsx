import { useState } from "react";
import { SettingsIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { MonthlyBreakdownItem } from "./monthly-breakdown-item";
import {
  TransactionFiltersSummary,
  TransactionListSkeleton,
} from "../widgets/summary-card";
import { FiltersDrawer } from "../widgets/filters-drawer";
import { Page } from "../widgets/page";
import { PillButton } from "../widgets/pill-button";
import {
  type RouteByType,
  routerStore,
} from "@/shared/stacked-router/router-store";
import { t } from "@/translations/translation-store";
import { haptic } from "@/shared/platform/haptics";
import { MonthlyBreakdownFullStore } from "./monthly-breakdown-full-store";

export function MonthlyBreakdownFull({
  route,
}: {
  route: RouteByType<"monthlyBreakdownFull">;
}) {
  const [store] = useState(() => new MonthlyBreakdownFullStore(route.filters));
  const filteredMonthlyData = store.months;
  // Both bars share one scale, so their lengths are comparable
  const maxAmount = Math.max(
    ...filteredMonthlyData.flatMap((month) => [
      month.usdExpenses,
      month.usdIncome,
    ]),
  );

  return (
    <Page title={t("overviewMonthlyBreakdown")}>
      <TransactionFiltersSummary store={store} />

      {/* All Months - Transaction Style List */}
      <Card className="mt-4 shadow border-0 p-0">
        <CardContent className="p-0">
          {store.isLoading ? (
            <TransactionListSkeleton />
          ) : (
            filteredMonthlyData.map((month, index) => (
              <MonthlyBreakdownItem
                key={month.month}
                month={month}
                index={index}
                totalItems={filteredMonthlyData.length}
                maxAmount={maxAmount}
                onMonthClick={store.openMonth}
              />
            ))
          )}
        </CardContent>
      </Card>

      <div className="flex justify-center pt-4 pb-1">
        <PillButton
          onClick={() => {
            haptic("light");
            routerStore.navigate({ type: "monthlyBreakdownSettings" });
          }}
        >
          <SettingsIcon />
          {t("settingsTitle")}
        </PillButton>
      </div>

      <FiltersDrawer target={store.filtersState} />
    </Page>
  );
}
