export const COMPANIES = ["WC PRIME", "SPB PRIME", "WC FRIMA", "ITC BIO MINI"];

export const kg = (value) =>
  `${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })} kg`;

export const num = (value) =>
  Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const shortDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const STATUS_LABELS = {
  in_stock: "In stock",
  processing: "Processing",
  packing: "Packing",
  packed: "Packed",
  delivered: "Delivered",
};