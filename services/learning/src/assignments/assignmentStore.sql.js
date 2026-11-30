// SQL Server adapter for the assignment store port. Every value is a parameter;
// lists of ids become numbered parameters (@id0, @id1, ...).
const A_COLUMNS = `id, course_id, title, instructions, due_at, points, submission_type, allow_late,
  published, created_by, created_at`;
const S_COLUMNS = `id, assignment_id, trainee_id, body, url, pull_id, submitted_at, late, status, grade,
  feedback, graded_by, graded_at`;

const toAssignment = (r) =>
  r && {
    id: r.id,
    courseId: r.course_id,
    title: r.title,
    instructions: r.instructions,
    dueAt: r.due_at,
    points: r.points,
    submissionType: r.submission_type,
    allowLate: Boolean(r.allow_late),
    published: Boolean(r.published),
    createdBy: r.created_by,
    createdAt: r.created_at,
  };

const toSubmission = (r) =>
  r && {
    id: r.id,
    assignmentId: r.assignment_id,
    traineeId: r.trainee_id,
    body: r.body,
    url: r.url,
    pullId: r.pull_id,
    submittedAt: r.submitted_at,
    late: Boolean(r.late),
    status: r.status,
    grade: r.grade,
    feedback: r.feedback,
    gradedBy: r.graded_by,
    gradedAt: r.graded_at,
  };

const toAnnouncement = (r) =>
  r && {
    id: r.id,
    courseId: r.course_id,
    title: r.title,
    body: r.body,
    authorId: r.author_id,
    createdAt: r.created_at,
  };

const toEvent = (r) =>
  r && {
    id: r.id,
    courseId: r.course_id,
    title: r.title,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    location: r.location,
  };

/** `column IN (@id0, @id1, ...)` with the matching parameters. */
function inList(column, values, params) {
  const names = values.map((v, i) => {
    params[`id${i}`] = v;
    return `@id${i}`;
  });
  return names.length ? `${column} IN (${names.join(', ')})` : '1 = 0';
}

export function createSqlAssignmentStore(db) {
  const one = async (text, params) => (await db.query(text, params))[0];

  return {
    async insertAssignment(a) {
      return toAssignment(
        await one(
          `INSERT INTO assignments (course_id, title, instructions, due_at, points, submission_type, allow_late, published, created_by)
           OUTPUT ${A_COLUMNS.replace(/(\w+)/g, 'INSERTED.$1')}
           VALUES (@courseId, @title, @instructions, @dueAt, @points, @submissionType, @allowLate, @published, @createdBy)`,
          a,
        ),
      );
    },
    async updateAssignment(id, a) {
      return toAssignment(
        await one(
          `UPDATE assignments SET title = @title, instructions = @instructions, due_at = @dueAt, points = @points,
             submission_type = @submissionType, allow_late = @allowLate, published = @published
           OUTPUT ${A_COLUMNS.replace(/(\w+)/g, 'INSERTED.$1')}
           WHERE id = @id`,
          { ...a, id },
        ),
      );
    },
    deleteAssignment: (id) => db.query('DELETE FROM assignments WHERE id = @id', { id }),
    findAssignment: async (id) =>
      toAssignment(await one(`SELECT ${A_COLUMNS} FROM assignments WHERE id = @id`, { id })),
    async listAssignments({ courseIds, published }) {
      const params = {};
      const where = [inList('course_id', courseIds, params)];
      if (published !== undefined) {
        where.push('published = @published');
        params.published = published ? 1 : 0;
      }
      const rows = await db.query(
        `SELECT ${A_COLUMNS} FROM assignments WHERE ${where.join(' AND ')} ORDER BY due_at, id`,
        params,
      );
      return rows.map(toAssignment);
    },

    findSubmission: async (id) =>
      toSubmission(await one(`SELECT ${S_COLUMNS} FROM submissions WHERE id = @id`, { id })),
    findSubmissionFor: async (assignmentId, traineeId) =>
      toSubmission(
        await one(
          `SELECT ${S_COLUMNS} FROM submissions WHERE assignment_id = @assignmentId AND trainee_id = @traineeId`,
          { assignmentId, traineeId },
        ),
      ) ?? null,
    async saveSubmission(s) {
      return toSubmission(
        await one(
          `MERGE submissions AS t
           USING (SELECT @assignmentId AS assignment_id, @traineeId AS trainee_id) AS k
             ON t.assignment_id = k.assignment_id AND t.trainee_id = k.trainee_id
           WHEN MATCHED THEN UPDATE SET body = @body, url = @url, pull_id = @pullId,
             submitted_at = @submittedAt, late = @late, status = 'submitted'
           WHEN NOT MATCHED THEN INSERT (assignment_id, trainee_id, body, url, pull_id, submitted_at, late, status)
             VALUES (@assignmentId, @traineeId, @body, @url, @pullId, @submittedAt, @late, 'submitted')
           OUTPUT ${S_COLUMNS.replace(/(\w+)/g, 'INSERTED.$1')};`,
          { ...s, late: s.late ? 1 : 0 },
        ),
      );
    },
    async gradeSubmission(id, g) {
      return toSubmission(
        await one(
          `UPDATE submissions SET grade = @grade, feedback = @feedback, graded_by = @gradedBy,
             graded_at = @gradedAt, status = 'graded'
           OUTPUT ${S_COLUMNS.replace(/(\w+)/g, 'INSERTED.$1')}
           WHERE id = @id`,
          { ...g, id },
        ),
      );
    },
    async listSubmissions({ assignmentId, assignmentIds, status }) {
      const params = {};
      const where = [];
      if (assignmentId) {
        where.push('assignment_id = @assignmentId');
        params.assignmentId = assignmentId;
      }
      if (assignmentIds) where.push(inList('assignment_id', assignmentIds, params));
      if (status) {
        where.push('status = @status');
        params.status = status;
      }
      const rows = await db.query(
        `SELECT ${S_COLUMNS} FROM submissions ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY submitted_at`,
        params,
      );
      return rows.map(toSubmission);
    },

    async insertAnnouncement(a) {
      return toAnnouncement(
        await one(
          `INSERT INTO announcements (course_id, title, body, author_id)
           OUTPUT INSERTED.id, INSERTED.course_id, INSERTED.title, INSERTED.body, INSERTED.author_id, INSERTED.created_at
           VALUES (@courseId, @title, @body, @authorId)`,
          a,
        ),
      );
    },
    findAnnouncement: async (id) =>
      toAnnouncement(
        await one(
          'SELECT id, course_id, title, body, author_id, created_at FROM announcements WHERE id = @id',
          { id },
        ),
      ),
    deleteAnnouncement: (id) => db.query('DELETE FROM announcements WHERE id = @id', { id }),
    async listAnnouncements(courseId) {
      const rows = await db.query(
        `SELECT id, course_id, title, body, author_id, created_at FROM announcements
         WHERE course_id = @courseId ORDER BY created_at DESC, id DESC`,
        { courseId },
      );
      return rows.map(toAnnouncement);
    },

    async insertEvent(e) {
      return toEvent(
        await one(
          `INSERT INTO course_events (course_id, title, starts_at, ends_at, location)
           OUTPUT INSERTED.id, INSERTED.course_id, INSERTED.title, INSERTED.starts_at, INSERTED.ends_at, INSERTED.location
           VALUES (@courseId, @title, @startsAt, @endsAt, @location)`,
          e,
        ),
      );
    },
    findEvent: async (id) =>
      toEvent(
        await one(
          'SELECT id, course_id, title, starts_at, ends_at, location FROM course_events WHERE id = @id',
          {
            id,
          },
        ),
      ),
    deleteEvent: (id) => db.query('DELETE FROM course_events WHERE id = @id', { id }),
    async listEvents({ courseIds, from, to }) {
      const params = { from, to };
      const rows = await db.query(
        `SELECT id, course_id, title, starts_at, ends_at, location FROM course_events
         WHERE ${inList('course_id', courseIds, params)} AND starts_at BETWEEN @from AND @to ORDER BY starts_at`,
        params,
      );
      return rows.map(toEvent);
    },
  };
}
