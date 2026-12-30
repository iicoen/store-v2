-- Many stores in one database. Every row belongs to one store.
-- Existing data moves to the first store, 'main'.
--
-- The foreign keys include store_id, so the database itself refuses to connect
-- rows from different stores (for example, a cart item with another store's product).

CREATE TABLE `stores` (
  `store_id` int NOT NULL AUTO_INCREMENT,
  `slug` varchar(50) NOT NULL,
  `store_name` varchar(100) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`store_id`),
  UNIQUE KEY `uq_stores_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO `stores` (`store_id`, `slug`, `store_name`) VALUES (1, 'main', 'החנות שלנו');

-- The old links between tables are replaced below by links that include store_id
ALTER TABLE `products` DROP FOREIGN KEY `fk_category`, DROP INDEX `fk_category`;
ALTER TABLE `users` DROP FOREIGN KEY `fk_customer_id`, DROP INDEX `fk_customer_id`;
ALTER TABLE `cartitems` DROP FOREIGN KEY `fk_cart_customer`, DROP FOREIGN KEY `fk_cart_product`, DROP INDEX `fk_cart_product`;
ALTER TABLE `invoices` DROP FOREIGN KEY `fk_customer`, DROP INDEX `fk_customer`;
ALTER TABLE `invoiceitems` DROP FOREIGN KEY `fk_invoice`, DROP FOREIGN KEY `fk_product`, DROP INDEX `fk_invoice`, DROP INDEX `fk_product`;

-- DEFAULT 1 fills the existing rows, and is removed at the end
ALTER TABLE `categories`
  ADD COLUMN `store_id` int NOT NULL DEFAULT '1' AFTER `category_id`,
  DROP INDEX `category_name`,
  ADD UNIQUE KEY `uq_categories_store_name` (`store_id`, `category_name`),
  ADD UNIQUE KEY `uq_categories_store_id` (`store_id`, `category_id`),
  ADD CONSTRAINT `fk_categories_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`);

ALTER TABLE `customers`
  ADD COLUMN `store_id` int NOT NULL DEFAULT '1' AFTER `customer_id`,
  DROP INDEX `identity_number`,
  DROP INDEX `email`,
  ADD UNIQUE KEY `uq_customers_store_identity` (`store_id`, `identity_number`),
  ADD UNIQUE KEY `uq_customers_store_email` (`store_id`, `email`),
  ADD UNIQUE KEY `uq_customers_store_id` (`store_id`, `customer_id`),
  ADD CONSTRAINT `fk_customers_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`);

ALTER TABLE `products`
  ADD COLUMN `store_id` int NOT NULL DEFAULT '1' AFTER `product_id`,
  ADD UNIQUE KEY `uq_products_store_id` (`store_id`, `product_id`),
  ADD KEY `idx_products_store_category` (`store_id`, `category_id`),
  ADD CONSTRAINT `fk_products_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`),
  ADD CONSTRAINT `fk_products_category` FOREIGN KEY (`store_id`, `category_id`) REFERENCES `categories` (`store_id`, `category_id`);

ALTER TABLE `users`
  ADD COLUMN `store_id` int NOT NULL DEFAULT '1' AFTER `user_id`,
  DROP INDEX `identity_number`,
  ADD UNIQUE KEY `uq_users_store_identity` (`store_id`, `identity_number`),
  ADD KEY `idx_users_store_customer` (`store_id`, `customer_id`),
  ADD CONSTRAINT `fk_users_customer` FOREIGN KEY (`store_id`, `customer_id`) REFERENCES `customers` (`store_id`, `customer_id`) ON DELETE CASCADE;

ALTER TABLE `cartitems`
  ADD COLUMN `store_id` int NOT NULL DEFAULT '1' AFTER `cart_item_id`,
  ADD KEY `idx_cartitems_store_customer` (`store_id`, `customer_id`),
  ADD KEY `idx_cartitems_store_product` (`store_id`, `product_id`),
  ADD CONSTRAINT `fk_cartitems_customer` FOREIGN KEY (`store_id`, `customer_id`) REFERENCES `customers` (`store_id`, `customer_id`),
  ADD CONSTRAINT `fk_cartitems_product` FOREIGN KEY (`store_id`, `product_id`) REFERENCES `products` (`store_id`, `product_id`);

ALTER TABLE `invoices`
  ADD COLUMN `store_id` int NOT NULL DEFAULT '1' AFTER `invoice_id`,
  ADD UNIQUE KEY `uq_invoices_store_id` (`store_id`, `invoice_id`),
  ADD KEY `idx_invoices_store_customer` (`store_id`, `customer_id`),
  ADD CONSTRAINT `fk_invoices_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`),
  ADD CONSTRAINT `fk_invoices_customer` FOREIGN KEY (`store_id`, `customer_id`) REFERENCES `customers` (`store_id`, `customer_id`);

ALTER TABLE `invoiceitems`
  ADD COLUMN `store_id` int NOT NULL DEFAULT '1' AFTER `item_id`,
  ADD KEY `idx_invoiceitems_store_invoice` (`store_id`, `invoice_id`),
  ADD KEY `idx_invoiceitems_store_product` (`store_id`, `product_id`),
  ADD CONSTRAINT `fk_invoiceitems_invoice` FOREIGN KEY (`store_id`, `invoice_id`) REFERENCES `invoices` (`store_id`, `invoice_id`),
  ADD CONSTRAINT `fk_invoiceitems_product` FOREIGN KEY (`store_id`, `product_id`) REFERENCES `products` (`store_id`, `product_id`);

ALTER TABLE `passwordresets`
  ADD COLUMN `store_id` int NOT NULL DEFAULT '1' AFTER `id`,
  ADD KEY `idx_passwordresets_store_email` (`store_id`, `email`),
  ADD CONSTRAINT `fk_passwordresets_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`);

-- From now on, saving a row without a store is an error instead of silently landing in 'main'
ALTER TABLE `categories` ALTER COLUMN `store_id` DROP DEFAULT;
ALTER TABLE `customers` ALTER COLUMN `store_id` DROP DEFAULT;
ALTER TABLE `products` ALTER COLUMN `store_id` DROP DEFAULT;
ALTER TABLE `users` ALTER COLUMN `store_id` DROP DEFAULT;
ALTER TABLE `cartitems` ALTER COLUMN `store_id` DROP DEFAULT;
ALTER TABLE `invoices` ALTER COLUMN `store_id` DROP DEFAULT;
ALTER TABLE `invoiceitems` ALTER COLUMN `store_id` DROP DEFAULT;
ALTER TABLE `passwordresets` ALTER COLUMN `store_id` DROP DEFAULT;
