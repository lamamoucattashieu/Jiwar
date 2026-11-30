// The demo accounts behind the landing page's "Try a demo" cards. They are
// ordinary users rows with is_demo = 1 and no password (migration 008); this
// list seeds the in-memory store and the tests. Real users never see them.
export const DEMO_USERS = Object.freeze([
  { id: 'admin-rania', name: 'Rania Haddad', role: 'admin' },
  { id: 'instructor-omar', name: 'Omar Khalil', role: 'instructor' },
  { id: 'instructor-dana', name: 'Dana Saleh', role: 'instructor' },
  { id: 'trainee-yousef', name: 'Yousef Hamdan', role: 'trainee' },
  { id: 'trainee-mariam', name: 'Mariam Odeh', role: 'trainee' },
  { id: 'trainee-ahmad', name: 'Ahmad Nasser', role: 'trainee' },
  { id: 'company-zaytoun', name: 'Hiba Mansour', role: 'company', company: 'Zaytoun Bakery' },
  { id: 'company-petra', name: 'Faris Tal', role: 'company', company: 'Petra Trails' },
]);

export const demoUserRows = () =>
  DEMO_USERS.map((u) => ({
    ...u,
    company: u.company ?? null,
    email: `${u.id}@demo.jiwar.app`,
    passwordHash: null,
    status: 'active',
    isDemo: true,
  }));
