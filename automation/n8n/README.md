# MÉZORIA local n8n automation

Free self-hosted n8n starter for local Windows development with Docker Desktop.

## First-time setup (PowerShell)

1. Install Docker Desktop and start it.
2. Open PowerShell in this folder.
3. Generate a local encryption key and create `.env`:

```powershell
$key = -join ((1..48) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
"N8N_ENCRYPTION_KEY=$key" | Set-Content -Encoding ascii .env
docker compose up -d
```

4. Open http://localhost:5678 and create the local n8n owner account.

## Useful commands

```powershell
docker compose ps
docker compose logs -f n8n
docker compose restart
docker compose down
```

The named Docker volume `mezoria_n8n_data` persists workflows, credentials and n8n configuration across restarts. Do not run `docker compose down -v` unless you intentionally want to delete that data.

## Security

- n8n binds to localhost only; it is not exposed publicly.
- Keep `.env` private and out of Git.
- Never paste Supabase service-role keys into browser workflows.
- Start with non-destructive automations (course enquiry notifications, admin reminders, content drafts). Require human approval before sending customer messages, changing payments or granting course access.
- For remote access later, add authenticated HTTPS access rather than exposing port 5678 directly.