-- The server now updates users.identity_number itself, together with the customer.
-- Triggers are not available in every cloud database.
DROP TRIGGER IF EXISTS `update_users_identity`;
