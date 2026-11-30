import { Router } from 'express';
import { requireRole, requireUser } from '../http/auth.js';

export function assignmentRoutes(service) {
  const router = Router();
  const staff = requireRole('instructor', 'admin');

  router.get('/courses/:id/assignments', requireUser, async (req, res) => {
    res.json(await service.list(req.user, req.params.id));
  });
  router.post('/courses/:id/assignments', staff, async (req, res) => {
    res.status(201).json(await service.create(req.user, req.params.id, req.body));
  });
  router.get('/assignments/:id', requireUser, async (req, res) =>
    res.json(await service.get(req.user, req.params.id)),
  );
  router.put('/assignments/:id', staff, async (req, res) => {
    res.json(await service.update(req.user, req.params.id, req.body));
  });
  router.delete('/assignments/:id', staff, async (req, res) => {
    await service.remove(req.user, req.params.id);
    res.status(204).end();
  });
  router.put('/assignments/:id/submission', requireRole('trainee'), async (req, res) => {
    res.json(await service.submit(req.user, req.params.id, req.body));
  });
  router.put('/submissions/:id/grade', staff, async (req, res) => {
    res.json(await service.grade(req.user, req.params.id, req.body));
  });
  router.get('/grading', staff, async (req, res) =>
    res.json({ items: await service.gradingQueue(req.user) }),
  );

  router.get('/courses/:id/announcements', requireUser, async (req, res) => {
    res.json({ items: await service.announcements(req.user, req.params.id) });
  });
  router.post('/courses/:id/announcements', staff, async (req, res) => {
    res.status(201).json(await service.announce(req.user, req.params.id, req.body));
  });
  router.delete('/announcements/:id', staff, async (req, res) => {
    await service.removeAnnouncement(req.user, req.params.id);
    res.status(204).end();
  });

  router.post('/courses/:id/events', staff, async (req, res) => {
    res.status(201).json(await service.addEvent(req.user, req.params.id, req.body));
  });
  router.delete('/events/:id', staff, async (req, res) => {
    await service.removeEvent(req.user, req.params.id);
    res.status(204).end();
  });
  router.get('/calendar', requireUser, async (req, res) => {
    res.json({ items: await service.calendar(req.user, req.query) });
  });
  router.get('/todo', requireRole('trainee'), async (req, res) => res.json(await service.todo(req.user)));

  return router;
}
