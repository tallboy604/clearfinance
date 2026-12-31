import { Banknote, CreditCard, Landmark, TrendingUp } from "lucide-react";
import type { AccountType } from "../types/finance";

interface AccountTypeIconProps {
  type?: AccountType;
  className?: string;
}

export function AccountTypeIcon({
  type,
  className = "w-4 h-4 shrink-0",
}: AccountTypeIconProps) {
  switch (type) {
    case "cash":
      return (
        <Banknote
          className={`${className} text-emerald-600 dark:text-emerald-400`}
        />
      );
    case "chequing_savings":
      return (
        <Landmark className={`${className} text-blue-600 dark:text-blue-400`} />
      );
    case "credit":
      return (
        <CreditCard
          className={`${className} text-rose-600 dark:text-rose-400`}
        />
      );
    case "investment":
      return (
        <TrendingUp
          className={`${className} text-violet-600 dark:text-violet-400`}
        />
      );
    default:
      return <Landmark className={`${className} text-slate-400`} />;
  }
}
