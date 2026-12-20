/** @jsxImportSource react */
import type { ReactElement, ReactNode } from "react";
import { accountClass, accountStyles } from "../studio-account.styles";
import { headStyles } from "../studio-page-head.styles";

/** A Library shelf of read-only records, inset like the Account page. */
export function ShelfPage({ children }: { children: ReactNode }): ReactElement {
  return (
    <div
      className={accountClass(
        "account-column",
        accountStyles.column,
        headStyles.inset,
      )}
    >
      {children}
    </div>
  );
}
