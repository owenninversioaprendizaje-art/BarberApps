-- La BARberia - MariaDB/MySQL migration schema
-- Generated from the verified live Supabase public schema on 2026-11-17.
-- This file creates the 14 public business tables. Supabase Auth, RLS and RPC
-- are intentionally not reproduced here; see SUPABASE-DEPENDENCIES.md.
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;

DROP TABLE IF EXISTS `settings`;
CREATE TABLE `settings` (
  `id` INT NOT NULL DEFAULT 1,
  `shop_name` VARCHAR(255) NOT NULL DEFAULT 'La Barbería',
  `currency` VARCHAR(255) NOT NULL DEFAULT 'L',
  `timezone` VARCHAR(255) NOT NULL DEFAULT 'America/Tegucigalpa',
  `open_time` TIME NOT NULL DEFAULT '09:00:00',
  `close_time` TIME NOT NULL DEFAULT '17:30:00',
  `slot_step` INT NOT NULL DEFAULT 30,
  `address` TEXT,
  `phone` VARCHAR(255),
  `whatsapp` VARCHAR(255),
  `logo_url` VARCHAR(255),
  `primary_color` VARCHAR(255) NOT NULL DEFAULT '#111827',
  `accent_color` VARCHAR(255) NOT NULL DEFAULT '#c9a84c',
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `grace_minutes` INT NOT NULL DEFAULT 15,
  `booking_notice` TEXT,
  `cover_url` VARCHAR(255),
  CONSTRAINT `settings_check` CHECK (open_time < close_time),
  CONSTRAINT `settings_grace_minutes_check` CHECK (grace_minutes >= 0 AND grace_minutes <= 120),
  CONSTRAINT `settings_id_check` CHECK (id = 1),
  CONSTRAINT `settings_slot_step_check` CHECK (slot_step >= 5 AND slot_step <= 240),
  CONSTRAINT `settings_pkey` PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `barbers`;
CREATE TABLE `barbers` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(255),
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `color` VARCHAR(255) NOT NULL DEFAULT '#c9a84c',
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `barbers_name_check` CHECK (CHAR_LENGTH(TRIM(name)) >= 2),
  CONSTRAINT `barbers_pkey` PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `admin_profiles`;
CREATE TABLE `admin_profiles` (
  `id` CHAR(36) NOT NULL,
  `full_name` VARCHAR(255) NOT NULL,
  `role` VARCHAR(255) NOT NULL DEFAULT 'admin',
  `barber_id` CHAR(36),
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `admin_profiles_check` CHECK (role = 'barber' AND barber_id IS NOT NULL OR role <> 'barber'),
  CONSTRAINT `admin_profiles_role_check` CHECK (role IN ('owner', 'admin', 'barber')),
  CONSTRAINT `admin_profiles_barber_id_fkey` FOREIGN KEY (barber_id) REFERENCES barbers(id) ON DELETE SET NULL,
  CONSTRAINT `admin_profiles_pkey` PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `services`;
CREATE TABLE `services` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `description` TEXT,
  `duration_minutes` INT NOT NULL DEFAULT 30,
  `price` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `services_duration_minutes_check` CHECK (duration_minutes >= 5 AND duration_minutes <= 720),
  CONSTRAINT `services_price_check` CHECK (price >= 0),
  CONSTRAINT `services_pkey` PRIMARY KEY (id),
  CONSTRAINT `services_name_key` UNIQUE (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `clients`;
CREATE TABLE `clients` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(191) NOT NULL,
  `notes` TEXT,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `clients_name_check` CHECK (CHAR_LENGTH(TRIM(name)) >= 2),
  CONSTRAINT `clients_phone_check` CHECK (CHAR_LENGTH(TRIM(phone)) >= 7),
  CONSTRAINT `clients_pkey` PRIMARY KEY (id),
  CONSTRAINT `clients_phone_key` UNIQUE (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `bookings`;
CREATE TABLE `bookings` (
  `id` CHAR(36) NOT NULL,
  `confirmation_token` CHAR(36) NOT NULL,
  `client_id` CHAR(36) NOT NULL,
  `barber_id` CHAR(36) NOT NULL,
  `service_id` CHAR(36),
  `booking_date` DATE NOT NULL,
  `start_time` TIME NOT NULL,
  `end_time` TIME NOT NULL,
  `status` VARCHAR(255) NOT NULL DEFAULT 'reservado',
  `source` VARCHAR(255) NOT NULL DEFAULT 'web',
  `service_name` VARCHAR(255) NOT NULL,
  `service_duration_minutes` INT NOT NULL,
  `service_price` DECIMAL(14,2) NOT NULL,
  `discount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `amount_charged` DECIMAL(14,2),
  `payment_method` VARCHAR(255),
  `payment_status` VARCHAR(255) NOT NULL DEFAULT 'pendiente',
  `paid_at` DATETIME(6),
  `notes` TEXT,
  `cancellation_reason` TEXT,
  `reminded` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `bookings_amount_charged_check` CHECK (amount_charged >= 0),
  CONSTRAINT `bookings_check` CHECK (start_time < end_time),
  CONSTRAINT `bookings_check1` CHECK (discount <= service_price),
  CONSTRAINT `bookings_check2` CHECK (amount_charged IS NULL OR amount_charged <= service_price),
  CONSTRAINT `bookings_discount_check` CHECK (discount >= 0),
  CONSTRAINT `bookings_payment_method_check` CHECK (payment_method IN ('efectivo', 'transferencia', 'tarjeta', 'otro')),
  CONSTRAINT `bookings_payment_status_check` CHECK (payment_status IN ('pendiente', 'pagado', 'parcial', 'reembolsado', 'no_aplica')),
  CONSTRAINT `bookings_service_duration_minutes_check` CHECK (service_duration_minutes > 0),
  CONSTRAINT `bookings_service_price_check` CHECK (service_price >= 0),
  CONSTRAINT `bookings_source_check` CHECK (source IN ('web', 'admin', 'llamada', 'presencial', 'importado')),
  CONSTRAINT `bookings_status_check` CHECK (status IN ('reservado', 'confirmado', 'atendido', 'cancelado', 'no_llego')),
  CONSTRAINT `bookings_barber_id_fkey` FOREIGN KEY (barber_id) REFERENCES barbers(id) ON DELETE RESTRICT,
  CONSTRAINT `bookings_client_id_fkey` FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT,
  CONSTRAINT `bookings_service_id_fkey` FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL,
  CONSTRAINT `bookings_pkey` PRIMARY KEY (id),
  CONSTRAINT `bookings_confirmation_token_key` UNIQUE (confirmation_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `unavailability`;
CREATE TABLE `unavailability` (
  `id` CHAR(36) NOT NULL,
  `barber_id` CHAR(36),
  `unavailable_date` DATE NOT NULL,
  `start_time` TIME NOT NULL,
  `end_time` TIME NOT NULL,
  `reason` VARCHAR(255),
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `unavailability_check` CHECK (start_time < end_time),
  CONSTRAINT `unavailability_barber_id_fkey` FOREIGN KEY (barber_id) REFERENCES barbers(id) ON DELETE CASCADE,
  CONSTRAINT `unavailability_pkey` PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `products`;
CREATE TABLE `products` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `sale_price` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `cost` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `stock` INT NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `products_cost_check` CHECK (cost >= 0),
  CONSTRAINT `products_sale_price_check` CHECK (sale_price >= 0),
  CONSTRAINT `products_stock_check` CHECK (stock >= 0),
  CONSTRAINT `products_pkey` PRIMARY KEY (id),
  CONSTRAINT `products_name_key` UNIQUE (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `sales`;
CREATE TABLE `sales` (
  `id` CHAR(36) NOT NULL,
  `product_id` CHAR(36),
  `barber_id` CHAR(36),
  `booking_id` CHAR(36),
  `product_name` VARCHAR(255) NOT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `unit_price` DECIMAL(14,2) NOT NULL,
  `total` DECIMAL(14,2),
  `payment_method` VARCHAR(255) NOT NULL,
  `sold_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `created_by` CHAR(36),
  `sold_by_name` VARCHAR(255),
  `commission_rate` DECIMAL(14,2),
  `commission_amount` DECIMAL(14,2),
  `request_id` CHAR(36),
  CONSTRAINT `sales_commission_rate_check` CHECK (commission_rate >= 0 AND commission_rate <= 100),
  CONSTRAINT `sales_payment_method_check` CHECK (payment_method IN ('efectivo', 'transferencia', 'tarjeta', 'otro')),
  CONSTRAINT `sales_quantity_check` CHECK (quantity > 0),
  CONSTRAINT `sales_unit_price_check` CHECK (unit_price >= 0),
  CONSTRAINT `sales_barber_id_fkey` FOREIGN KEY (barber_id) REFERENCES barbers(id) ON DELETE SET NULL,
  CONSTRAINT `sales_booking_id_fkey` FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL,
  CONSTRAINT `sales_product_id_fkey` FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  CONSTRAINT `sales_pkey` PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `closures`;
CREATE TABLE `closures` (
  `id` CHAR(36) NOT NULL,
  `closure_date` DATE NOT NULL,
  `services_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `products_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `discounts_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `cash_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `transfer_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `card_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `other_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `grand_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `reservations_count` INT NOT NULL DEFAULT 0,
  `walkins_count` INT NOT NULL DEFAULT 0,
  `notes` TEXT,
  `closed_by` CHAR(36),
  `closed_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `closures_pkey` PRIMARY KEY (id),
  CONSTRAINT `closures_closure_date_key` UNIQUE (closure_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `reminders`;
CREATE TABLE `reminders` (
  `id` BIGINT AUTO_INCREMENT NOT NULL,
  `booking_id` CHAR(36) NOT NULL,
  `channel` VARCHAR(255) NOT NULL DEFAULT 'whatsapp',
  `scheduled_at` DATETIME(6) NOT NULL,
  `sent_at` DATETIME(6),
  `status` VARCHAR(255) NOT NULL DEFAULT 'pendiente',
  `provider_reference` VARCHAR(255),
  `error_message` TEXT,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT `reminders_channel_check` CHECK (channel IN ('whatsapp', 'sms', 'email')),
  CONSTRAINT `reminders_status_check` CHECK (status IN ('pendiente', 'enviado', 'fallido', 'cancelado')),
  CONSTRAINT `reminders_booking_id_fkey` FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT `reminders_pkey` PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `audit_logs`;
CREATE TABLE `audit_logs` (
  `id` BIGINT AUTO_INCREMENT NOT NULL,
  `actor_id` CHAR(36),
  `action` VARCHAR(255) NOT NULL,
  `entity_type` VARCHAR(255) NOT NULL,
  `entity_id` VARCHAR(255),
  `old_data` JSON,
  `new_data` JSON,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT `audit_logs_pkey` PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `business_hours`;
CREATE TABLE `business_hours` (
  `day_of_week` SMALLINT NOT NULL,
  `is_open` TINYINT(1) NOT NULL DEFAULT 1,
  `open_time` TIME NOT NULL,
  `close_time` TIME NOT NULL,
  `break_start` TIME,
  `break_end` TIME,
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `business_hours_check` CHECK (open_time < close_time),
  CONSTRAINT `business_hours_check1` CHECK (break_start IS NULL AND break_end IS NULL OR break_start IS NOT NULL AND break_end IS NOT NULL AND break_start < break_end AND break_start >= open_time AND break_end <= close_time),
  CONSTRAINT `business_hours_day_of_week_check` CHECK (day_of_week >= 0 AND day_of_week <= 6),
  CONSTRAINT `business_hours_pkey` PRIMARY KEY (day_of_week)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `barber_commission_settings`;
CREATE TABLE `barber_commission_settings` (
  `barber_id` CHAR(36) NOT NULL,
  `percentage` DECIMAL(14,2) NOT NULL,
  `updated_by` CHAR(36),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT `barber_commission_settings_percentage_check` CHECK (percentage >= 0 AND percentage <= 100),
  CONSTRAINT `barber_commission_settings_barber_id_fkey` FOREIGN KEY (barber_id) REFERENCES barbers(id) ON DELETE CASCADE,
  CONSTRAINT `barber_commission_settings_pkey` PRIMARY KEY (barber_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Secondary indexes verified in the live PostgreSQL schema.
CREATE INDEX `admin_profiles_barber_id_idx` ON `admin_profiles` (barber_id);
CREATE INDEX `audit_logs_actor_id_idx` ON `audit_logs` (actor_id);
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (created_at DESC);
CREATE INDEX `barber_commission_settings_updated_by_idx` ON `barber_commission_settings` (updated_by);
CREATE INDEX `bookings_barber_schedule_idx` ON `bookings` (barber_id, booking_date, start_time, end_time);
CREATE INDEX `bookings_client_idx` ON `bookings` (client_id, booking_date DESC);
CREATE INDEX `bookings_service_id_idx` ON `bookings` (service_id);
CREATE INDEX `bookings_status_date_idx` ON `bookings` (status, booking_date);
CREATE INDEX `closures_closed_by_idx` ON `closures` (closed_by);
CREATE INDEX `reminders_booking_id_idx` ON `reminders` (booking_id);
CREATE INDEX `reminders_pending_idx` ON `reminders` (status, scheduled_at);
CREATE UNIQUE INDEX `sales_actor_request_unique` ON `sales` (created_by, request_id);
CREATE INDEX `sales_barber_date_idx` ON `sales` (barber_id, sold_at DESC);
CREATE INDEX `sales_booking_id_idx` ON `sales` (booking_id);
CREATE INDEX `sales_product_id_idx` ON `sales` (product_id);
CREATE INDEX `sales_sold_at_idx` ON `sales` (sold_at);
CREATE INDEX `unavailability_schedule_idx` ON `unavailability` (barber_id, unavailable_date, start_time, end_time);
SET FOREIGN_KEY_CHECKS=1;

-- Backend migration requirements:
-- 1. Generate UUID values in the application before INSERT.
-- 2. Replace Supabase Auth foreign keys with the receiving backend's user model.
-- 3. Reimplement the 33 RPC functions and authorization rules before production use.
-- 4. Preserve transaction boundaries for bookings, stock, payments and closures.
