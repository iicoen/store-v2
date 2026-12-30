-- Each store can be closed to visitors who do not have its access code.
-- demo_notice: show the "demo site" line and mark invoices as demo documents.
-- is_locked: only visitors with access_code may use the store. Managers can always log in.

ALTER TABLE `stores`
  ADD COLUMN `demo_notice` tinyint(1) NOT NULL DEFAULT '1',
  ADD COLUMN `is_locked` tinyint(1) NOT NULL DEFAULT '0',
  ADD COLUMN `access_code` varchar(50) DEFAULT NULL;
