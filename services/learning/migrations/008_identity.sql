-- Real accounts (ADR-4): users, sessions, one-time links and an audit log.
-- The demo people keep their ids, so every row that already points at them
-- (courses, results, credits, repositories) stays valid.
CREATE TABLE users (
  id NVARCHAR(50) NOT NULL CONSTRAINT pk_users PRIMARY KEY,
  email NVARCHAR(254) NOT NULL CONSTRAINT uq_users_email UNIQUE,
  name NVARCHAR(100) NOT NULL,
  role NVARCHAR(20) NOT NULL CONSTRAINT ck_users_role CHECK (role IN ('trainee', 'instructor', 'company', 'admin')),
  company NVARCHAR(120) NULL,
  -- NULL for demo accounts, which sign in from the landing page without a password.
  password_hash NVARCHAR(200) NULL,
  status NVARCHAR(20) NOT NULL CONSTRAINT ck_users_status CHECK (status IN ('active', 'pending', 'suspended')),
  is_demo BIT NOT NULL CONSTRAINT df_users_is_demo DEFAULT 0,
  failed_logins INT NOT NULL CONSTRAINT df_users_failed_logins DEFAULT 0,
  locked_until DATETIME2 NULL,
  last_login_at DATETIME2 NULL,
  created_at DATETIME2 NOT NULL CONSTRAINT df_users_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Only the SHA-256 of a refresh token is stored, so a database leak gives no sessions away.
CREATE TABLE refresh_tokens (
  id BIGINT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_refresh_tokens PRIMARY KEY,
  user_id NVARCHAR(50) NOT NULL CONSTRAINT fk_refresh_tokens_user REFERENCES users (id),
  token_hash CHAR(64) NOT NULL CONSTRAINT uq_refresh_tokens_hash UNIQUE,
  expires_at DATETIME2 NOT NULL,
  revoked_at DATETIME2 NULL,
  created_at DATETIME2 NOT NULL CONSTRAINT df_refresh_tokens_created_at DEFAULT SYSUTCDATETIME()
);
GO

CREATE INDEX ix_refresh_tokens_user ON refresh_tokens (user_id);
GO

-- Invitation and password-reset links: single use, with an expiry.
CREATE TABLE user_tokens (
  id INT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_user_tokens PRIMARY KEY,
  kind NVARCHAR(10) NOT NULL CONSTRAINT ck_user_tokens_kind CHECK (kind IN ('invite', 'reset')),
  token_hash CHAR(64) NOT NULL CONSTRAINT uq_user_tokens_hash UNIQUE,
  email NVARCHAR(254) NOT NULL,
  role NVARCHAR(20) NULL,
  user_id NVARCHAR(50) NULL CONSTRAINT fk_user_tokens_user REFERENCES users (id),
  created_by NVARCHAR(50) NOT NULL,
  expires_at DATETIME2 NOT NULL,
  used_at DATETIME2 NULL,
  created_at DATETIME2 NOT NULL CONSTRAINT df_user_tokens_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Who signed in, was locked out, invited, approved or suspended whom. IDs only, never passwords.
CREATE TABLE audit_log (
  id BIGINT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_audit_log PRIMARY KEY,
  actor_id NVARCHAR(50) NULL,
  action NVARCHAR(40) NOT NULL,
  target_id NVARCHAR(254) NULL,
  ip NVARCHAR(64) NULL,
  created_at DATETIME2 NOT NULL CONSTRAINT df_audit_log_created_at DEFAULT SYSUTCDATETIME()
);
GO

INSERT INTO users (id, email, name, role, company, password_hash, status, is_demo) VALUES
  ('admin-rania', 'admin-rania@demo.jiwar.app', N'Rania Haddad', 'admin', NULL, NULL, 'active', 1),
  ('instructor-omar', 'instructor-omar@demo.jiwar.app', N'Omar Khalil', 'instructor', NULL, NULL, 'active', 1),
  ('instructor-dana', 'instructor-dana@demo.jiwar.app', N'Dana Saleh', 'instructor', NULL, NULL, 'active', 1),
  ('trainee-yousef', 'trainee-yousef@demo.jiwar.app', N'Yousef Hamdan', 'trainee', NULL, NULL, 'active', 1),
  ('trainee-mariam', 'trainee-mariam@demo.jiwar.app', N'Mariam Odeh', 'trainee', NULL, NULL, 'active', 1),
  ('trainee-ahmad', 'trainee-ahmad@demo.jiwar.app', N'Ahmad Nasser', 'trainee', NULL, NULL, 'active', 1),
  ('company-zaytoun', 'company-zaytoun@demo.jiwar.app', N'Hiba Mansour', 'company', N'Zaytoun Bakery', NULL, 'active', 1),
  ('company-petra', 'company-petra@demo.jiwar.app', N'Faris Tal', 'company', N'Petra Trails', NULL, 'active', 1);
