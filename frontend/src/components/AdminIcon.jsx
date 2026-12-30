import React from "react";

// אייקוני קו לתפריט הניהול, בגודל 24 על 24
const PATHS = {
  today: "M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-6h4v6",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5",
  products: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  categories: "M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z",
  customers: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M17.5 14.5c2.2.8 3.5 2.800 3.500 5.500",
  reports: "M4 20h16M7 16v-5M12 16V6M17 16v-8",
  design: "M4 20c0-3 1.500-4.500 4-4.500S11.500 17 11.500 18 10 20 8 20zM10.500 14 18 4.500a1.800 1.800 0 0 1 2.500 2.500L12.500 15.500",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  store: "M5 10v10h14V10M3 10l2-6h14l2 6zM10 20v-5h4v5",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

const AdminIcon = ({ name }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={name === "more" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={PATHS[name]} />
  </svg>
);

export default AdminIcon;
