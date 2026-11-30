import { Router } from 'express';
import { requireRole, requireUser } from '../http/auth.js';

export function identityRoutes(service) {
  const router = Router();
  const admin = requireRole('admin');

  router.post('/auth/signup', async (req, res) => {
    const result = await service.signup(req.body, req.ip);
    res.status(result.pending ? 202 : 201).json(result);
  });
  router.post('/auth/login', async (req, res) => res.json(await service.login(req.body, req.ip)));
  router.post('/auth/demo', async (req, res) => res.json(await service.demoLogin(req.body)));
  router.post('/auth/refresh', async (req, res) => res.json(await service.refresh(req.body)));
  router.post('/auth/logout', async (req, res) => {
    await service.logout(req.body);
    res.status(204).end();
  });
  router.get('/auth/me', requireUser, async (req, res) => res.json(await service.me(req.user)));
  router.put('/auth/password', requireUser, async (req, res) => {
    await service.changePassword(req.user, req.body, req.ip);
    res.status(204).end();
  });
  router.get('/auth/invitations/:token', async (req, res) =>
    res.json(await service.invitation(req.params.token)),
  );
  router.post('/auth/accept-invite', async (req, res) => {
    res.status(201).json(await service.acceptInvite(req.body, req.ip));
  });
  router.post('/auth/reset-password', async (req, res) => {
    await service.resetPassword(req.body, req.ip);
    res.status(204).end();
  });
  router.get('/people', requireUser, async (req, res) => res.json({ items: await service.people(req.user) }));
  router.get('/demo-users', async (req, res) => res.json({ items: await service.demoUsers() }));

  // Admin: approvals, suspensions, invitations and reset links.
  router.get('/users', admin, async (req, res) => {
    res.json({ items: await service.listUsers(req.user, req.query) });
  });
  router.post('/users/invitations', admin, async (req, res) => {
    res.status(201).json(await service.invite(req.user, req.body));
  });
  router.put('/users/:id/status', admin, async (req, res) => {
    res.json(await service.setStatus(req.user, req.params.id, req.body));
  });
  router.post('/users/:id/reset-link', admin, async (req, res) => {
    res.status(201).json(await service.resetLink(req.user, req.params.id));
  });

  return router;
}
