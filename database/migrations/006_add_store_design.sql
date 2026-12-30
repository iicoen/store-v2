-- Each store chooses how its customer pages look.
-- accent_color: NULL means the theme's own colour.
-- logo_version changes with every new logo, so browsers can keep the picture until it changes.

ALTER TABLE `stores`
  ADD COLUMN `theme` varchar(20) NOT NULL DEFAULT 'clean',
  ADD COLUMN `accent_color` char(7) DEFAULT NULL,
  ADD COLUMN `logo` mediumblob,
  ADD COLUMN `logo_type` varchar(20) DEFAULT NULL,
  ADD COLUMN `logo_version` varchar(16) DEFAULT NULL;
