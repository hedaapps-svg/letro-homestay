import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const TOKEN_KEY = "letro_token";

export const api = axios.create({ baseURL: API });
api.interceptors.request.use((config) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

export const imgUrl = (p) => {
  if (!p) return "";
  if (p.startsWith("http") || p.startsWith("/") || p.startsWith("data:")) return p;
  return `${API}/files/${p}`;
};

export const privateImgUrl = (p) => `${API}/files/${p}?auth=${localStorage.getItem(TOKEN_KEY) || ""}`;

export function formatApiErrorDetail(detail) {
  if (detail == null) return "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e))).join(" ");
  if (typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

export const errMsg = (e) => (e?.response?.data?.detail != null ? formatApiErrorDetail(e.response.data.detail) : e?.message || "Something went wrong");

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const fmtDate = (iso) => {
  if (!iso) return "-";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

export const toISO = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

export const todayISO = () => toISO(new Date());

export const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

export const nightsBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000);

export const STATUS_LABEL = {
  pending_payment: "Awaiting payment",
  payment_submitted: "Payment to verify",
  confirmed: "Confirmed",
  rejected: "Payment rejected",
  cancelled: "Cancelled",
  checked_out: "Checked out",
  placed: "Placed",
  preparing: "Preparing",
  served: "Served",
};
