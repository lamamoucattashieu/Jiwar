// In-memory adapter for the assignment store port: tests, and running without DATABASE_URL.
export function createMemoryAssignmentStore() {
  const rows = { assignments: [], submissions: [], announcements: [], events: [] };
  const seq = { assignments: 1, submissions: 1, announcements: 1, events: 1 };
  const copy = (v) => (v ? structuredClone(v) : null);
  const add = (table, row) => {
    const r = { ...row, id: seq[table]++ };
    rows[table].push(r);
    return copy(r);
  };
  const find = (table, id) => copy(rows[table].find((r) => r.id === id));
  const remove = (table, id) => {
    rows[table] = rows[table].filter((r) => r.id !== id);
  };

  return {
    insertAssignment: async (a) => add('assignments', { ...a, createdAt: new Date() }),
    async updateAssignment(id, changes) {
      Object.assign(
        rows.assignments.find((a) => a.id === id),
        changes,
      );
      return find('assignments', id);
    },
    async deleteAssignment(id) {
      remove('assignments', id);
      rows.submissions = rows.submissions.filter((s) => s.assignmentId !== id);
    },
    findAssignment: async (id) => find('assignments', id),
    async listAssignments({ courseIds, published }) {
      return copy(
        rows.assignments
          .filter((a) => courseIds.includes(a.courseId))
          .filter((a) => published === undefined || a.published === published)
          .sort((a, b) => a.dueAt - b.dueAt),
      );
    },

    findSubmission: async (id) => find('submissions', id),
    findSubmissionFor: async (assignmentId, traineeId) =>
      copy(rows.submissions.find((s) => s.assignmentId === assignmentId && s.traineeId === traineeId)),
    async saveSubmission(s) {
      const existing = rows.submissions.find(
        (x) => x.assignmentId === s.assignmentId && x.traineeId === s.traineeId,
      );
      if (existing) {
        Object.assign(existing, s, { status: 'submitted' });
        return copy(existing);
      }
      return add('submissions', {
        ...s,
        status: 'submitted',
        grade: null,
        feedback: null,
        gradedBy: null,
        gradedAt: null,
      });
    },
    async gradeSubmission(id, g) {
      Object.assign(
        rows.submissions.find((s) => s.id === id),
        g,
        { status: 'graded' },
      );
      return find('submissions', id);
    },
    async listSubmissions({ assignmentId, assignmentIds, status }) {
      return copy(
        rows.submissions
          .filter((s) => !assignmentId || s.assignmentId === assignmentId)
          .filter((s) => !assignmentIds || assignmentIds.includes(s.assignmentId))
          .filter((s) => !status || s.status === status)
          .sort((a, b) => a.submittedAt - b.submittedAt),
      );
    },

    insertAnnouncement: async (a) => add('announcements', { ...a, createdAt: new Date() }),
    findAnnouncement: async (id) => find('announcements', id),
    deleteAnnouncement: async (id) => remove('announcements', id),
    listAnnouncements: async (courseId) =>
      copy(rows.announcements.filter((a) => a.courseId === courseId).sort((a, b) => b.id - a.id)),

    insertEvent: async (e) => add('events', e),
    findEvent: async (id) => find('events', id),
    deleteEvent: async (id) => remove('events', id),
    async listEvents({ courseIds, from, to }) {
      return copy(
        rows.events
          .filter((e) => courseIds.includes(e.courseId) && e.startsAt >= from && e.startsAt <= to)
          .sort((a, b) => a.startsAt - b.startsAt),
      );
    },
  };
}
