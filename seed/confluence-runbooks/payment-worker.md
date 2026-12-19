# Runbook: payment-worker

Label: `nightops-runbook`

## Symptoms

Worker process not running; health check failing.

## Safe actions (L1)

Restart payment-worker via orchestration API.

## Rollback (L2)

N/A for worker crash.

## Escalation

If restart fails twice, page payments on-call.

## Past incidents

Similar crash resolved with restart (4 min MTTR).