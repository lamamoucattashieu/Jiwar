// In-memory adapter for the content store port: tests, and running without DATABASE_URL.
// seed: [{ courseId, title, summary, items: [{ kind, title, body, url, minutes }] }]
export function createMemoryContentStore(seed = []) {
  const modules = [];
  const items = [];
  const enrolments = new Map(); // `${courseId}:${traineeId}` -> enrolment
  const completed = new Set(); // `${itemId}:${traineeId}`
  let nextModule = 1;
  let nextItem = 1;

  for (const m of seed) {
    const moduleId = nextModule++;
    const position = modules.filter((x) => x.courseId === m.courseId).length + 1;
    modules.push({ id: moduleId, courseId: m.courseId, position, title: m.title, summary: m.summary ?? '' });
    m.items.forEach((i, index) =>
      items.push({ url: null, body: '', minutes: 10, ...i, id: nextItem++, moduleId, position: index + 1 }),
    );
  }

  const itemsOfCourse = (courseId) => {
    const ids = new Set(modules.filter((m) => m.courseId === courseId).map((m) => m.id));
    return items.filter((i) => ids.has(i.moduleId));
  };

  return {
    async listModules(courseId) {
      return modules
        .filter((m) => m.courseId === courseId)
        .sort((a, b) => a.position - b.position)
        .map((m) => ({
          id: m.id,
          position: m.position,
          title: m.title,
          summary: m.summary,
          items: items
            .filter((i) => i.moduleId === m.id)
            .sort((a, b) => a.position - b.position)
            .map((i) => ({ ...i })),
        }));
    },
    async findItem(id) {
      const item = items.find((i) => i.id === id);
      if (!item) return null;
      return { ...item, courseId: modules.find((m) => m.id === item.moduleId).courseId };
    },
    async countItems(courseId) {
      return itemsOfCourse(courseId).length;
    },
    async getEnrolment(courseId, traineeId) {
      const e = enrolments.get(`${courseId}:${traineeId}`);
      return e ? { ...e } : null;
    },
    async setEnrolment(courseId, traineeId, status) {
      const key = `${courseId}:${traineeId}`;
      const existing = enrolments.get(key);
      enrolments.set(key, { courseId, traineeId, status, enrolledAt: existing?.enrolledAt ?? new Date() });
    },
    async listEnrolments({ traineeId, courseId, status }) {
      return [...enrolments.values()]
        .filter((e) => !traineeId || e.traineeId === traineeId)
        .filter((e) => !courseId || e.courseId === courseId)
        .filter((e) => !status || e.status === status)
        .map((e) => ({ ...e }));
    },
    async listCompleted(courseId, traineeId) {
      return itemsOfCourse(courseId)
        .filter((i) => completed.has(`${i.id}:${traineeId}`))
        .map((i) => i.id);
    },
    async setCompleted(itemId, traineeId, done) {
      if (done) completed.add(`${itemId}:${traineeId}`);
      else completed.delete(`${itemId}:${traineeId}`);
    },
  };
}
