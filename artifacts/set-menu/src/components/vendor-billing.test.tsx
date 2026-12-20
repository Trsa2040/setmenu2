// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const subscriptionInvoices = [
  {
    id: 101,
    type: "subscription",
    restaurantId: 42,
    restaurantName: "فرع العليا",
    restaurantNameEn: "Olaya Branch",
    status: "pending",
    amount: "375.00",
    originalAmount: "375.00",
    currency: "SAR",
    periodStart: "2026-11-01",
    periodEnd: "2026-11-10",
    issuedAt: "2026-12-01T00:00:00.000Z",
    paidAt: null,
    notes: null,
  },
  {
    id: 102,
    type: "subscription",
    restaurantId: 42,
    restaurantName: "فرع العليا",
    restaurantNameEn: "Olaya Branch",
    status: "paid",
    amount: "750.00",
    originalAmount: "750.00",
    currency: "SAR",
    periodStart: "2026-10-01",
    periodEnd: "2026-10-20",
    issuedAt: "2026-11-01T00:00:00.000Z",
    paidAt: "2026-11-02T00:00:00.000Z",
    notes: null,
  },
];

const adInvoices = [
  {
    id: 201,
    type: "ad",
    restaurantId: 42,
    restaurantName: "فرع العليا",
    restaurantNameEn: "Olaya Branch",
    status: "paid",
    amount: "200.00",
    originalAmount: "200.00",
    currency: "SAR",
    adTitle: "عرض الغداء",
    adTitleEn: "Lunch Offer",
    issuedAt: "2026-12-05T00:00:00.000Z",
    paidAt: "2026-12-05T00:00:00.000Z",
    notes: null,
  },
];

vi.mock("@workspace/api-client-react", () => ({
  getGetOwnerBranchBillingQueryKey: (id: number) => ["/api/owner/branches", id, "billing"],
  useGetOwnerBranchBilling: () => ({
    data: {
      mode: "monthly_auto",
      customDays: null,
      dailyRate: "37.50",
      currency: "SAR",
      taxInclusive: true,
      currentMonthBillableDays: 5,
      currentMonthAmounts: [{ amount: "187.50", currency: "SAR" }],
      currentMonthCurrency: "SAR",
      nextInvoiceOn: "2027-01-01",
      activeSession: null,
      currentPricingKind: "standard",
      scheduledStartsOn: null,
      currentEndsOn: null,
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useUpdateOwnerBranchBilling: () => ({ mutateAsync: vi.fn(), isPending: false }),
  getListOwnerInvoicesQueryKey: (params?: Record<string, unknown>) => ["/api/owner/invoices", params],
  useListOwnerInvoices: (params?: { type?: string }) => ({
    data: params?.type === "subscription" ? subscriptionInvoices : params?.type === "ad" ? adInvoices : [...subscriptionInvoices, ...adInvoices],
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: "ar", direction: "rtl", t: (text: string) => text }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { InvoicesCenter } from "./vendor-billing";

describe("Branch Management Invoices grouping", () => {
  it("groups branch invoices into Subscription and Advertising icon cards and expands each category cleanly", async () => {
    const qc = new QueryClient();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <InvoicesCenter branchId={42} branches={[{ id: 42, name: "فرع العليا", nameEn: "Olaya Branch" }]} />
        </QueryClientProvider>,
      );
    });

    const subBtn = container.querySelector<HTMLButtonElement>('[data-testid="button-branch-invoices-subscription"]')!;
    const adBtn = container.querySelector<HTMLButtonElement>('[data-testid="button-branch-invoices-ad"]')!;
    expect(subBtn).not.toBeNull();
    expect(adBtn).not.toBeNull();
    expect(container.querySelector('[data-testid="count-branch-invoices-subscription"]')?.textContent).toBe("2");
    expect(container.querySelector('[data-testid="count-branch-invoices-ad"]')?.textContent).toBe("1");
    expect(container.querySelector('[data-testid="branch-invoices-panel-subscription"]')).toBeNull();
    expect(container.querySelector('[data-testid="branch-invoices-panel-ad"]')).toBeNull();

    // Open Subscription invoices
    await act(async () => {
      subBtn.click();
    });
    const subPanel = container.querySelector('[data-testid="branch-invoices-panel-subscription"]')!;
    expect(subPanel).not.toBeNull();
    expect(subPanel.textContent).toContain("375.00");
    expect(subPanel.textContent).toContain("750.00");
    expect(subPanel.textContent).not.toContain("200.00");

    // Switch to Advertising invoices
    await act(async () => {
      adBtn.click();
    });
    expect(container.querySelector('[data-testid="branch-invoices-panel-subscription"]')).toBeNull();
    const adPanel = container.querySelector('[data-testid="branch-invoices-panel-ad"]')!;
    expect(adPanel).not.toBeNull();
    expect(adPanel.textContent).toContain("200.00");
    expect(adPanel.textContent).not.toContain("375.00");

    // Close panel
    const closeBtn = container.querySelector<HTMLButtonElement>('[data-testid="button-close-branch-invoices"]')!;
    await act(async () => {
      closeBtn.click();
    });
    expect(container.querySelector('[data-testid="branch-invoices-panel-ad"]')).toBeNull();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
