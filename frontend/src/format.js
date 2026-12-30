// 49 במקום 49.00, אבל 49.90 נשאר עם האגורות
export const formatPrice = (value) => `₪${Number(value).toFixed(2).replace(/\.00$/, "")}`;

// "היום, 09:12", "אתמול, 18:40", "לפני 3 ימים", ואחרי שבוע תאריך מלא
export const formatWhen = (value, now = new Date()) => {
  const date = new Date(value);
  const dayStart = (day) => new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const days = Math.round((dayStart(now) - dayStart(date)) / 86400000); // העיגול מכסה מעבר לשעון קיץ
  const time = date.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });
  if (days === 0) return `היום, ${time}`;
  if (days === 1) return `אתמול, ${time}`;
  if (days === 2) return "לפני יומיים";
  if (days > 2 && days < 7) return `לפני ${days} ימים`;
  return date.toLocaleDateString("he-IL");
};
