# AI agent event logs

> Record tool requests, approvals and results in Apache Iggy, then replay a session after a worker stops.

Rendered page: https://iggy.apache.org/docs/ai/agent-event-log/

Source: https://github.com/apache/iggy-website/blob/main/src/components/docs/agent-log.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

A support agent sends a reply and crashes before updating the ticket. Its replacement needs to know which reply a reviewer approved and whether the email provider accepted it. The answer depends on the last event the application recorded.

## Keep a session in order

Write one event for each proposed action, approval, tool request and result. Include the session ID, the actor and a stable operation ID that ties the request to its result. An approval should identify the exact draft it covers.

Route all events for a session to the same [partition](https://iggy.apache.org/docs/introduction/concepts/#partition). Iggy orders messages within a partition. If multiple sessions share it, filter by session ID when rebuilding one session. Store the partition and [offset](https://iggy.apache.org/docs/introduction/concepts/#append-only-log) of the last event you applied alongside the application state.

## Recover after a crash

In this example, a worker processes one support ticket. Select an offset to see what the worker knows if it stops at that point.

- Offset 41. Draft created. The agent prepared a reply. It still needs approval.
- Offset 42. Reply approved. A reviewer approved this draft. No send request has been recorded.
- Offset 43. Send requested. The outcome is unknown. Check the provider using the operation ID before retrying.
- Offset 44. Receipt recorded. The provider accepted the reply. Update the ticket without sending another email.

At offset 43 the log contains a send request with no recorded result. The email may already have reached the provider. Look up the operation ID with the provider or use its idempotency mechanism before retrying. At offset 44 the worker can update the ticket from the recorded receipt.

When a worker restarts, load its checkpoint and read the retained events that follow it. Apply recorded tool results to the state. Keep replay separate from the code that sends email or calls external tools. Iggy stores the events. The application decides which actions to take.

## Audit a session

Give an audit consumer its own position so it can review the same immutable messages independently of the worker. Follow the operation ID from the proposed draft through the approval to the receipt. An event log can show only what the application captured. Set [retention](https://iggy.apache.org/docs/server/storage-engine/#retention-and-cleanup) to cover the required review period. Expired events cannot be replayed.

## Further reading

[Anthropic describes how it stores agent sessions](https://www.anthropic.com/research/managed-agents) outside the worker. [Temporal explains how replay reuses recorded results](https://temporal.io/blog/ai-framework-integrations) after a restart.
