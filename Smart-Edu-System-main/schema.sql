CREATE DATABASE IF NOT EXISTS smartpath_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
USE smartpath_ai;

CREATE TABLE IF NOT EXISTS accounts (
  identifier VARCHAR(100) PRIMARY KEY,
  salt CHAR(32) NOT NULL,
  hash CHAR(128) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  token CHAR(64) PRIMARY KEY,
  identifier VARCHAR(100) NOT NULL,
  expires BIGINT UNSIGNED NOT NULL,
  INDEX sessions_expiry (expires)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS records (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind ENUM('study', 'career') NOT NULL,
  summary VARCHAR(255) NOT NULL,
  details JSON NOT NULL,
  created_at VARCHAR(24) NOT NULL,
  owner VARCHAR(100) NOT NULL DEFAULT '',
  INDEX records_owner_newest (owner, id),
  INDEX records_owner_kind_newest (owner, kind, id)
) ENGINE=InnoDB;
