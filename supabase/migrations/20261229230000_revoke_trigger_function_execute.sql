-- Trigger functions are invoked by their attached triggers, not by API clients.
-- Remove unnecessary direct EXECUTE privileges while preserving trigger execution.
revoke all on function private.guard_instructor_submission_grading()
  from public, anon, authenticated;
