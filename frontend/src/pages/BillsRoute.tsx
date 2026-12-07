import { useSearchParams } from "react-router-dom";
import { BillsPage } from "./BillsPage";
import { InvoiceListingPage } from "./InvoiceListingPage";

export function BillsRoute() {
  const [searchParams] = useSearchParams();
  return searchParams.has("edit") || searchParams.get("new") === "1"
    ? <BillsPage />
    : <InvoiceListingPage />;
}
