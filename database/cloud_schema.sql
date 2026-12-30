-- The complete database in one step, for a new and empty TiDB cloud database.
-- MySQL does not use this file: it runs the numbered files in database/migrations.
-- A test checks that both ways give the same tables. Later changes go only into new migration files.
-- AUTO_ID_CACHE 1 makes TiDB number the rows one by one. MySQL reads it as a comment.
-- Includes: 001_initial_schema.sql, 002_add_stores.sql, 003_add_store_managers.sql, 004_drop_identity_trigger.sql

CREATE TABLE `stores` (
  `store_id` int NOT NULL AUTO_INCREMENT,
  `slug` varchar(50) NOT NULL,
  `store_name` varchar(100) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`store_id`),
  UNIQUE KEY `uq_stores_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE `categories` (
  `category_id` int NOT NULL AUTO_INCREMENT,
  `store_id` int NOT NULL,
  `category_name` varchar(50) NOT NULL,
  PRIMARY KEY (`category_id`),
  UNIQUE KEY `uq_categories_store_name` (`store_id`,`category_name`),
  UNIQUE KEY `uq_categories_store_id` (`store_id`,`category_id`),
  CONSTRAINT `fk_categories_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE `customers` (
  `customer_id` int NOT NULL AUTO_INCREMENT,
  `store_id` int NOT NULL,
  `first_name` varchar(50) NOT NULL,
  `last_name` varchar(50) NOT NULL,
  `identity_number` varchar(20) DEFAULT NULL,
  `address` varchar(100) DEFAULT NULL,
  `phone` varchar(15) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `shipping_address` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_manager` tinyint(1) NOT NULL DEFAULT '0',
  `email_verified_at` timestamp NULL DEFAULT NULL,
  `two_step_login` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`customer_id`),
  UNIQUE KEY `uq_customers_store_id` (`store_id`,`customer_id`),
  UNIQUE KEY `uq_customers_store_identity` (`store_id`,`identity_number`),
  UNIQUE KEY `uq_customers_store_email` (`store_id`,`email`),
  CONSTRAINT `fk_customers_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE `products` (
  `product_id` int NOT NULL AUTO_INCREMENT,
  `store_id` int NOT NULL,
  `product_name` varchar(100) NOT NULL,
  `category_id` int DEFAULT NULL,
  `description` text,
  `price` decimal(10,2) NOT NULL,
  `quantity_in_stock` int DEFAULT '0',
  `recommended_quantity` int DEFAULT '10',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `image_url` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`product_id`),
  UNIQUE KEY `uq_products_store_id` (`store_id`,`product_id`),
  KEY `idx_products_store_category` (`store_id`,`category_id`),
  CONSTRAINT `fk_products_category` FOREIGN KEY (`store_id`, `category_id`) REFERENCES `categories` (`store_id`, `category_id`),
  CONSTRAINT `fk_products_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE `users` (
  `user_id` int NOT NULL AUTO_INCREMENT,
  `store_id` int NOT NULL,
  `identity_number` varchar(20) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `customer_id` int DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_users_customer_id` (`customer_id`),
  UNIQUE KEY `uq_users_store_identity` (`store_id`,`identity_number`),
  KEY `idx_users_store_customer` (`store_id`,`customer_id`),
  CONSTRAINT `fk_users_customer` FOREIGN KEY (`store_id`, `customer_id`) REFERENCES `customers` (`store_id`, `customer_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE `cartitems` (
  `cart_item_id` int NOT NULL AUTO_INCREMENT,
  `store_id` int NOT NULL,
  `customer_id` int DEFAULT NULL,
  `product_id` int DEFAULT NULL,
  `quantity` int NOT NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`cart_item_id`),
  UNIQUE KEY `unique_customer_product` (`customer_id`,`product_id`),
  KEY `idx_cartitems_store_customer` (`store_id`,`customer_id`),
  KEY `idx_cartitems_store_product` (`store_id`,`product_id`),
  CONSTRAINT `fk_cartitems_customer` FOREIGN KEY (`store_id`, `customer_id`) REFERENCES `customers` (`store_id`, `customer_id`),
  CONSTRAINT `fk_cartitems_product` FOREIGN KEY (`store_id`, `product_id`) REFERENCES `products` (`store_id`, `product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE `invoices` (
  `invoice_id` int NOT NULL AUTO_INCREMENT,
  `store_id` int NOT NULL,
  `customer_id` int DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `total_amount` decimal(10,2) NOT NULL,
  `payment_status` enum('Pending','Paid','Canceled') DEFAULT 'Pending',
  PRIMARY KEY (`invoice_id`),
  UNIQUE KEY `uq_invoices_store_id` (`store_id`,`invoice_id`),
  KEY `idx_invoices_store_customer` (`store_id`,`customer_id`),
  CONSTRAINT `fk_invoices_customer` FOREIGN KEY (`store_id`, `customer_id`) REFERENCES `customers` (`store_id`, `customer_id`),
  CONSTRAINT `fk_invoices_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE `invoiceitems` (
  `item_id` int NOT NULL AUTO_INCREMENT,
  `store_id` int NOT NULL,
  `invoice_id` int DEFAULT NULL,
  `product_id` int DEFAULT NULL,
  `quantity` int NOT NULL,
  `unit_price` decimal(10,2) NOT NULL,
  PRIMARY KEY (`item_id`),
  KEY `idx_invoiceitems_store_invoice` (`store_id`,`invoice_id`),
  KEY `idx_invoiceitems_store_product` (`store_id`,`product_id`),
  CONSTRAINT `fk_invoiceitems_invoice` FOREIGN KEY (`store_id`, `invoice_id`) REFERENCES `invoices` (`store_id`, `invoice_id`),
  CONSTRAINT `fk_invoiceitems_product` FOREIGN KEY (`store_id`, `product_id`) REFERENCES `products` (`store_id`, `product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE `passwordresets` (
  `id` int NOT NULL AUTO_INCREMENT,
  `store_id` int NOT NULL,
  `email` varchar(255) NOT NULL,
  `token` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_passwordresets_store_email` (`store_id`,`email`),
  CONSTRAINT `fk_passwordresets_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`store_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

INSERT INTO `stores` (`store_id`, `slug`, `store_name`) VALUES (1, 'main', 'החנות שלנו');
