-- Real accounts (ADR-4): names now come from the token at the moment they matter
-- (the business when it asks, the trainee when assigned) instead of a fixed list,
-- and demo projects are kept apart from real ones.
ALTER TABLE projects ADD
  company_name NVARCHAR(120) NULL,
  trainee_name NVARCHAR(100) NULL,
  is_demo BIT NOT NULL CONSTRAINT df_projects_is_demo DEFAULT 0;
GO

-- Everything seeded in 002 belongs to the demo accounts.
UPDATE projects SET is_demo = 1;
UPDATE projects SET company_name = N'Zaytoun Bakery' WHERE company_id = 'company-zaytoun';
UPDATE projects SET company_name = N'Petra Trails' WHERE company_id = 'company-petra';
UPDATE projects SET trainee_name = N'Ahmad' WHERE trainee_id = 'trainee-ahmad';
