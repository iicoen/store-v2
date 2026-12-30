-- Optional demo data. Safe to run more than once.
-- No customers, users, passwords, or orders are inserted.

-- Keeps Hebrew readable when importing from a Windows terminal.
SET NAMES utf8mb4;

-- The demo data is added to the first store
SET @store_id = (SELECT store_id FROM stores WHERE slug = 'main');

INSERT INTO categories (store_id, category_name) VALUES
  (@store_id, 'מוצרי חשמל'),
  (@store_id, 'לבית'),
  (@store_id, 'ספורט')
ON DUPLICATE KEY UPDATE category_name = VALUES(category_name);

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'אוזניות אלחוטיות', category_id, 'אוזניות דוגמה להדגמת החנות', 199.00, 25, 10
FROM categories WHERE store_id = @store_id AND category_name = 'מוצרי חשמל'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'אוזניות אלחוטיות');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'מנורת שולחן', category_id, 'מנורת דוגמה להדגמת החנות', 129.00, 30, 10
FROM categories WHERE store_id = @store_id AND category_name = 'לבית'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'מנורת שולחן');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'בקבוק ספורט', category_id, 'בקבוק דוגמה להדגמת החנות', 49.00, 50, 10
FROM categories WHERE store_id = @store_id AND category_name = 'ספורט'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'בקבוק ספורט');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'קומקום חשמלי', category_id, 'נפח 1.7 ליטר, כיבוי אוטומטי', 149.00, 8, 10
FROM categories WHERE store_id = @store_id AND category_name = 'מוצרי חשמל'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'קומקום חשמלי');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'מטען מהיר', category_id, 'שתי יציאות USB-C', 79.00, 40, 10
FROM categories WHERE store_id = @store_id AND category_name = 'מוצרי חשמל'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'מטען מהיר');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'רמקול נייד', category_id, 'עד 12 שעות ניגון', 179.00, 15, 10
FROM categories WHERE store_id = @store_id AND category_name = 'מוצרי חשמל'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'רמקול נייד');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'סט מגבות', category_id, 'ארבע מגבות כותנה', 89.00, 35, 10
FROM categories WHERE store_id = @store_id AND category_name = 'לבית'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'סט מגבות');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'שעון קיר', category_id, 'מנגנון שקט, קוטר 30 ס״מ', 69.00, 6, 10
FROM categories WHERE store_id = @store_id AND category_name = 'לבית'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'שעון קיר');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'מזרן יוגה', category_id, 'עובי 8 מ״מ', 99.00, 18, 10
FROM categories WHERE store_id = @store_id AND category_name = 'ספורט'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'מזרן יוגה');

INSERT INTO products (store_id, product_name, category_id, description, price, quantity_in_stock, recommended_quantity)
SELECT @store_id, 'חבל קפיצה', category_id, 'אורך מתכוונן', 35.00, 45, 10
FROM categories WHERE store_id = @store_id AND category_name = 'ספורט'
  AND NOT EXISTS (SELECT 1 FROM products WHERE store_id = @store_id AND product_name = 'חבל קפיצה');
