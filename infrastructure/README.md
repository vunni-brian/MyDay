# Infrastructure

- `docker-compose.yml` (repo root): local PostgreSQL 16 for the API/bootstrap
  track (`pnpm db:up`, `pnpm db:down`).
- Hosted Supabase is the production database and auth provider for the web app;
  its migrations live in `supabase/migrations/`.
- Configuration comes from `.env` files (see `.env.example` at the repo root
  and `apps/web/.env.example`). Secrets never belong in this folder or in git.

No cloud/IaC definitions yet — add Terraform/Pulumi manifests here when provisioning is automated.
