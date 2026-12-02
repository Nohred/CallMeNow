-- Local development only (runs on `pnpm db:reset`, never on the hosted project).
-- Emails allowed to sign up locally. Codes arrive in Mailpit: http://127.0.0.1:54324
insert into private.allowed_emails (email) values
  ('ana@e2e.test'),
  ('ben@e2e.test'),
  ('me@local.test'),
  ('partner@local.test'),
  -- One pair per end-to-end spec and Playwright project, so specs can run in parallel.
  ('week-a-mobile-390@e2e.test'),
  ('week-a-desktop-1280@e2e.test'),
  ('week-b-mobile-390@e2e.test'),
  ('week-b-desktop-1280@e2e.test'),
  ('calls-a-mobile-390@e2e.test'),
  ('calls-a-desktop-1280@e2e.test'),
  ('calls-b-mobile-390@e2e.test'),
  ('calls-b-desktop-1280@e2e.test'),
  ('couple-a-mobile-390@e2e.test'),
  ('couple-a-desktop-1280@e2e.test'),
  ('couple-b-mobile-390@e2e.test'),
  ('couple-b-desktop-1280@e2e.test')
on conflict do nothing;
