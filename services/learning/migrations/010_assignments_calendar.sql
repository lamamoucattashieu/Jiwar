-- Assignments with deadlines, submissions and grading; course announcements;
-- live sessions. The calendar and the to-do list are built from these.
CREATE TABLE assignments (
  id INT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_assignments PRIMARY KEY,
  course_id INT NOT NULL CONSTRAINT fk_assignments_course REFERENCES courses (id) ON DELETE CASCADE,
  title NVARCHAR(200) NOT NULL,
  instructions NVARCHAR(MAX) NOT NULL CONSTRAINT df_assignments_instructions DEFAULT N'',
  due_at DATETIME2 NOT NULL,
  points INT NOT NULL CONSTRAINT df_assignments_points DEFAULT 100 CONSTRAINT ck_assignments_points CHECK (points BETWEEN 1 AND 1000),
  -- text: an answer typed in; link: a URL; workspace: a pull request from the coding workspace.
  submission_type NVARCHAR(20) NOT NULL CONSTRAINT ck_assignments_type CHECK (submission_type IN ('text', 'link', 'workspace')),
  allow_late BIT NOT NULL CONSTRAINT df_assignments_allow_late DEFAULT 1,
  published BIT NOT NULL CONSTRAINT df_assignments_published DEFAULT 1,
  created_by NVARCHAR(50) NOT NULL,
  created_at DATETIME2 NOT NULL CONSTRAINT df_assignments_created_at DEFAULT SYSUTCDATETIME()
);
GO

CREATE INDEX ix_assignments_course ON assignments (course_id, due_at);
GO

-- One submission per trainee and assignment; resubmitting replaces it until it is graded.
CREATE TABLE submissions (
  id INT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_submissions PRIMARY KEY,
  assignment_id INT NOT NULL CONSTRAINT fk_submissions_assignment REFERENCES assignments (id) ON DELETE CASCADE,
  trainee_id NVARCHAR(50) NOT NULL,
  body NVARCHAR(MAX) NULL,
  url NVARCHAR(500) NULL,
  pull_id INT NULL,
  submitted_at DATETIME2 NOT NULL,
  late BIT NOT NULL,
  status NVARCHAR(20) NOT NULL CONSTRAINT ck_submissions_status CHECK (status IN ('submitted', 'graded')),
  grade INT NULL,
  feedback NVARCHAR(4000) NULL,
  graded_by NVARCHAR(50) NULL,
  graded_at DATETIME2 NULL,
  CONSTRAINT uq_submissions_one_per_trainee UNIQUE (assignment_id, trainee_id)
);
GO

CREATE TABLE announcements (
  id INT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_announcements PRIMARY KEY,
  course_id INT NOT NULL CONSTRAINT fk_announcements_course REFERENCES courses (id) ON DELETE CASCADE,
  title NVARCHAR(200) NOT NULL,
  body NVARCHAR(4000) NOT NULL,
  author_id NVARCHAR(50) NOT NULL,
  created_at DATETIME2 NOT NULL CONSTRAINT df_announcements_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Live sessions (online or in person) that show on the calendar.
CREATE TABLE course_events (
  id INT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_course_events PRIMARY KEY,
  course_id INT NOT NULL CONSTRAINT fk_course_events_course REFERENCES courses (id) ON DELETE CASCADE,
  title NVARCHAR(200) NOT NULL,
  starts_at DATETIME2 NOT NULL,
  ends_at DATETIME2 NOT NULL,
  location NVARCHAR(300) NOT NULL CONSTRAINT df_course_events_location DEFAULT N'',
  CONSTRAINT ck_course_events_times CHECK (ends_at > starts_at)
);
GO

CREATE INDEX ix_course_events_course ON course_events (course_id, starts_at);
GO

-- Seed: each course's exercises become assignments, due a week apart from the deploy.
INSERT INTO assignments (course_id, title, instructions, due_at, points, submission_type, created_by)
SELECT c.id, i.title, i.body,
  DATEADD(DAY, 7 * ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY m.position, i.position), CAST(CAST(SYSUTCDATETIME() AS DATE) AS DATETIME2)) ,
  100,
  CASE WHEN c.title IN (N'Freelancing and client work', N'English for tech work', N'Practical AI', N'Databases and SQL') THEN 'text' ELSE 'workspace' END,
  c.instructor_id
FROM course_items i
JOIN course_modules m ON m.id = i.module_id
JOIN courses c ON c.id = m.course_id
WHERE i.kind = 'exercise';
GO

-- Deadlines at 23:59 UTC rather than midnight.
UPDATE assignments SET due_at = DATEADD(MINUTE, 23 * 60 + 59, due_at);
GO

INSERT INTO announcements (course_id, title, body, author_id)
SELECT id, N'Welcome!',
  N'Welcome to ' + title + N'. Work through the modules at your own pace, tick each item off when you finish it, and check the Assignments tab for deadlines. Ask the AI tutor when you are stuck, and write to me if anything is unclear.',
  instructor_id
FROM courses WHERE published = 1;
GO

INSERT INTO course_events (course_id, title, starts_at, ends_at, location)
SELECT id, N'Live class: Git together',
  DATEADD(HOUR, 17, CAST(DATEADD(DAY, 3, CAST(SYSUTCDATETIME() AS DATE)) AS DATETIME2)),
  DATEADD(HOUR, 19, CAST(DATEADD(DAY, 3, CAST(SYSUTCDATETIME() AS DATE)) AS DATETIME2)),
  N'Online (the link is shared in the course announcement)'
FROM courses WHERE title = N'Live class: Git together';

INSERT INTO course_events (course_id, title, starts_at, ends_at, location)
SELECT id, N'Office hours: questions about your page',
  DATEADD(HOUR, 16, CAST(DATEADD(DAY, 5, CAST(SYSUTCDATETIME() AS DATE)) AS DATETIME2)),
  DATEADD(HOUR, 17, CAST(DATEADD(DAY, 5, CAST(SYSUTCDATETIME() AS DATE)) AS DATETIME2)),
  N'Online'
FROM courses WHERE title = N'Web basics';
