export const migrations = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS onepercent_workspace (
        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
        payload JSON NOT NULL,
        updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
          ON UPDATE CURRENT_TIMESTAMP(3)
      )`,
      `CREATE TABLE IF NOT EXISTS onepercent_login_attempts (
        ip_hash CHAR(64) NOT NULL PRIMARY KEY,
        attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        window_started_at DATETIME(3) NOT NULL,
        updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
          ON UPDATE CURRENT_TIMESTAMP(3)
      )`,
      `CREATE TABLE IF NOT EXISTS onepercent_schema_migrations (
        version INT UNSIGNED NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      )`,
    ],
  },
];
