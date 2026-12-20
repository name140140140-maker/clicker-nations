export const fmtTime = (sec) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const fmtNum = (n) => Math.floor(n).toLocaleString("en-US").replace(/,/g, " ");
export const fmtPct = (p) => (p >= 10 ? Math.round(p) : Math.round(p * 10) / 10);
