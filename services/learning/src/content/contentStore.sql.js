// SQL Server adapter for the content store port. Every query is parameterised.
const toItem = (r) => ({
  id: r.id,
  moduleId: r.module_id,
  position: r.position,
  kind: r.kind,
  title: r.title,
  body: r.body,
  url: r.url ?? null,
  minutes: r.minutes,
});

const toEnrolment = (r) => ({
  courseId: r.course_id,
  traineeId: r.trainee_id,
  status: r.status,
  enrolledAt: r.enrolled_at,
});

export function createSqlContentStore(db) {
  return {
    async listModules(courseId) {
      const modules = await db.query(
        'SELECT id, position, title, summary FROM course_modules WHERE course_id = @courseId ORDER BY position',
        { courseId },
      );
      const items = await db.query(
        `SELECT i.id, i.module_id, i.position, i.kind, i.title, i.body, i.url, i.minutes
         FROM course_items i JOIN course_modules m ON m.id = i.module_id
         WHERE m.course_id = @courseId ORDER BY i.position`,
        { courseId },
      );
      return modules.map((m) => ({
        id: m.id,
        position: m.position,
        title: m.title,
        summary: m.summary,
        items: items.filter((i) => i.module_id === m.id).map(toItem),
      }));
    },

    async findItem(id) {
      const r = (
        await db.query(
          `SELECT i.id, i.module_id, i.position, i.kind, i.title, i.body, i.url, i.minutes, m.course_id
           FROM course_items i JOIN course_modules m ON m.id = i.module_id WHERE i.id = @id`,
          { id },
        )
      )[0];
      return r ? { ...toItem(r), courseId: r.course_id } : null;
    },

    async countItems(courseId) {
      const r = await db.query(
        `SELECT COUNT(*) AS n FROM course_items i JOIN course_modules m ON m.id = i.module_id
         WHERE m.course_id = @courseId`,
        { courseId },
      );
      return r[0].n;
    },

    async getEnrolment(courseId, traineeId) {
      const r = await db.query(
        `SELECT course_id, trainee_id, status, enrolled_at FROM enrolments
         WHERE course_id = @courseId AND trainee_id = @traineeId`,
        { courseId, traineeId },
      );
      return r[0] ? toEnrolment(r[0]) : null;
    },

    async setEnrolment(courseId, traineeId, status) {
      await db.query(
        `MERGE enrolments AS t
         USING (SELECT @courseId AS course_id, @traineeId AS trainee_id) AS s
           ON t.course_id = s.course_id AND t.trainee_id = s.trainee_id
         WHEN MATCHED THEN UPDATE SET status = @status
         WHEN NOT MATCHED THEN INSERT (course_id, trainee_id, status) VALUES (@courseId, @traineeId, @status);`,
        { courseId, traineeId, status },
      );
    },

    async listEnrolments({ traineeId, courseId, status }) {
      const where = [];
      const params = {};
      for (const [column, name, value] of [
        ['trainee_id', 'traineeId', traineeId],
        ['course_id', 'courseId', courseId],
        ['status', 'status', status],
      ]) {
        if (value !== undefined) {
          where.push(`${column} = @${name}`);
          params[name] = value;
        }
      }
      const rows = await db.query(
        `SELECT course_id, trainee_id, status, enrolled_at FROM enrolments
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY enrolled_at DESC`,
        params,
      );
      return rows.map(toEnrolment);
    },

    async listCompleted(courseId, traineeId) {
      const rows = await db.query(
        `SELECT p.item_id FROM item_progress p
         JOIN course_items i ON i.id = p.item_id JOIN course_modules m ON m.id = i.module_id
         WHERE m.course_id = @courseId AND p.trainee_id = @traineeId`,
        { courseId, traineeId },
      );
      return rows.map((r) => r.item_id);
    },

    async setCompleted(itemId, traineeId, done) {
      await db.query(
        done
          ? `IF NOT EXISTS (SELECT 1 FROM item_progress WHERE item_id = @itemId AND trainee_id = @traineeId)
               INSERT INTO item_progress (item_id, trainee_id) VALUES (@itemId, @traineeId)`
          : 'DELETE FROM item_progress WHERE item_id = @itemId AND trainee_id = @traineeId',
        { itemId, traineeId },
      );
    },
  };
}
