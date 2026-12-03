-- =====================================================================
-- Smart Travel Planning and Expense Optimization System
-- MySQL 8.0 schema
--
-- The six tables and their fields follow the FYP1 data dictionary
-- (Chapter 4, Tables 4.3-4.8, and SDD Appendix C, Tables C.4-C.9).
-- Columns marked "ADDED (FYP2)" are new columns that the implementation
-- needs; no FYP1 column was removed or renamed.
-- =====================================================================

CREATE TABLE IF NOT EXISTS users (
  user_id            INT AUTO_INCREMENT PRIMARY KEY,
  full_name          VARCHAR(100) NOT NULL,
  email              VARCHAR(150) NOT NULL UNIQUE,
  password_hash      VARCHAR(255) NOT NULL,
  role               ENUM('user','admin') NOT NULL DEFAULT 'user',
  travel_preferences TEXT NULL,
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  -- ADDED (FYP2): "Forgot your password" link on the login screen (Figure 4.11)
  reset_token_hash   VARCHAR(255) NULL,
  reset_token_expires DATETIME NULL,
  -- ADDED (FYP2): interface language chosen by the user (en, ar, ckb)
  preferred_language VARCHAR(5) NOT NULL DEFAULT 'en'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trips (
  trip_id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT NOT NULL,
  destination       VARCHAR(200) NOT NULL,
  start_date        DATE NOT NULL,
  end_date          DATE NOT NULL,
  travel_companions TEXT NULL,
  description       TEXT NULL,
  budget            DECIMAL(10,2) NOT NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- ADDED (FYP2): per-trip budget alert threshold in percent (default 100 = when budget is exceeded)
  alert_threshold   INT NOT NULL DEFAULT 100,
  -- ADDED (FYP2): city the traveller departs from, used for flight cost estimates
  origin_city       VARCHAR(100) NOT NULL DEFAULT 'Erbil',
  -- ADDED (FYP2): flags so the scheduler does not send the same email twice
  budget_alert_sent BOOLEAN NOT NULL DEFAULT FALSE,
  trip_reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_trips_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS itinerary_items (
  item_id       INT AUTO_INCREMENT PRIMARY KEY,
  trip_id       INT NOT NULL,
  day_number    INT NOT NULL,
  activity_name VARCHAR(200) NOT NULL,
  location      VARCHAR(200) NULL,
  start_time    TIME NULL,
  end_time      TIME NULL,
  notes         TEXT NULL,
  -- ADDED (FYP2): position used by the "move up / move down" reordering
  sort_order    INT NOT NULL DEFAULT 0,
  -- ADDED (FYP2): map coordinates found for "location" (OpenStreetMap geocoding)
  latitude      DECIMAL(10,7) NULL,
  longitude     DECIMAL(10,7) NULL,
  -- ADDED (FYP2): stops the activity reminder email being sent twice
  reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_items_trip FOREIGN KEY (trip_id) REFERENCES trips(trip_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  expense_id   INT AUTO_INCREMENT PRIMARY KEY,
  trip_id      INT NOT NULL,
  user_id      INT NOT NULL,
  category     ENUM('accommodation','transport','food','entertainment','other') NOT NULL,
  amount       DECIMAL(10,2) NOT NULL,
  description  VARCHAR(255) NULL,
  expense_date DATE NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_exp_trip FOREIGN KEY (trip_id) REFERENCES trips(trip_id) ON DELETE CASCADE,
  CONSTRAINT fk_exp_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  notification_id   INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT NOT NULL,
  trip_id           INT NULL,
  message           TEXT NOT NULL,
  notification_type ENUM('trip_reminder','budget_alert','activity_reminder') NOT NULL,
  sent_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_read           BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_trip FOREIGN KEY (trip_id) REFERENCES trips(trip_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_suggestions (
  suggestion_id   INT AUTO_INCREMENT PRIMARY KEY,
  trip_id         INT NOT NULL,
  user_id         INT NOT NULL,
  suggestion_text TEXT NOT NULL,
  -- Values from Table 4.8 (route_efficiency) and Table C.9 (activity, general) are both kept
  suggestion_type ENUM('cost_saving','route_efficiency','scheduling','activity','general') NOT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ai_trip FOREIGN KEY (trip_id) REFERENCES trips(trip_id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ADDED (FYP2): log of emails produced while real sending is not configured ("test mailbox"),
-- kept in the database because cloud hosts do not keep files between requests
CREATE TABLE IF NOT EXISTS email_log (
  email_id   INT AUTO_INCREMENT PRIMARY KEY,
  to_address VARCHAR(150) NOT NULL,
  subject    VARCHAR(255) NOT NULL,
  body_html  MEDIUMTEXT NOT NULL,
  sent_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
