// 49 במקום 49.00, אבל 49.90 נשאר עם האגורות
export const formatPrice = (value) => `₪${Number(value).toFixed(2).replace(/\.00$/, "")}`;
