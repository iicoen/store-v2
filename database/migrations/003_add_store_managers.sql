-- Managers log in like every customer, and switch to admin mode from inside the store.
-- is_manager: may manage this store. The main admin (ADMIN_EMAIL) does not need it.
-- email_verified_at: admin mode opens only after the email was confirmed once.
-- two_step_login: ask for an email link on every new browser. Each manager can turn it off.

ALTER TABLE `customers`
  ADD COLUMN `is_manager` tinyint(1) NOT NULL DEFAULT '0',
  ADD COLUMN `email_verified_at` timestamp NULL DEFAULT NULL,
  ADD COLUMN `two_step_login` tinyint(1) NOT NULL DEFAULT '1';
