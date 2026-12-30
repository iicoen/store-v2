// כתובת של דף באתר של חנות מסוימת, לקישורים שנשלחים במייל
function storeUrl(store, page) {
  return `${process.env.FRONTEND_URL || "http://localhost:3000"}/${store.slug}/${page}`;
}

module.exports = { storeUrl };
