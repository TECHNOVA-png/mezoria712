# MÉZORIA local n8n automation

Free self-hosted n8n starter for local Windows development with Docker Desktop.

## First-time setup (Windows)

1. Install Docker Desktop for Windows and open it once.
2. Download the repository and open PowerShell in its root folder.
3. Run the helper:

```powershell
powershell -ExecutionPolicy Bypass -File ".\START-MEZORIA-N8N.ps1"
```

The helper creates a private encryption key if one does not exist, starts Docker Desktop when it can, waits for the engine, and starts n8n. It does not overwrite an existing key.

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