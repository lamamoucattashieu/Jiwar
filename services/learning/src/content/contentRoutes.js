import { Router } from 'express';
import { requireRole, requireUser } from '../http/auth.js';

export function contentRoutes(service) {
  const router = Router();
  const trainee = requireRole('trainee');
  const staff = requireRole('instructor', 'admin');

  // The outline is public (titles only) and fuller for enrolled trainees and staff.
  router.get('/courses/:id/content', async (req, res) =>
    res.json(await service.outline(req.user, req.params.id)),
  );
  router.post('/courses/:id/enrolment', trainee, async (req, res) => {
    res.status(201).json(await service.enrol(req.user, req.params.id));
  });
  router.delete('/courses/:id/enrolment', trainee, async (req, res) => {
    await service.drop(req.user, req.params.id);
    res.status(204).end();
  });
  router.put('/courses/:id/items/:itemId/progress', requireUser, async (req, res) => {
    res.json(await service.setProgress(req.user, req.params.id, req.params.itemId, req.body));
  });
  router.get('/courses/:id/roster', staff, async (req, res) => {
    res.json({ items: await service.roster(req.user, req.params.id) });
  });
  router.get('/my/courses', trainee, async (req, res) =>
    res.json({ items: await service.myCourses(req.user) }),
  );

  return router;
}
