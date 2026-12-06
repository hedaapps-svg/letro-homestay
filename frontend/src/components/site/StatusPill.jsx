import { STATUS_LABEL } from "@/lib/api";

const TONE = {
  confirmed: "bg-[#d4edd9] text-[#144622]",
  served: "bg-[#d4edd9] text-[#144622]",
  payment_submitted: "bg-[#fef0cd] text-[#5e4200]",
  pending_payment: "bg-[#fef0cd] text-[#5e4200]",
  placed: "bg-[#fef0cd] text-[#5e4200]",
  preparing: "bg-[#d7ecfb] text-[#093e68]",
  checked_out: "bg-[#d7ecfb] text-[#093e68]",
  rejected: "bg-[#f9dedc] text-[#410e0b]",
  cancelled: "bg-[#ecebe7] text-[#5a6058]",
};

export const StatusPill = ({ status, testId }) => (
  <span data-testid={testId} className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[status] || "bg-muted text-muted-foreground"}`}>
    {STATUS_LABEL[status] || status}
  </span>
);
