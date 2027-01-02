# Binary Protocol

> Binary protocol 0.12.2: one wire format across TCP, QUIC and WebSocket, covering both the client and replica planes.

Rendered page: https://iggy.apache.org/docs/binary-protocol/

Source: https://github.com/apache/iggy/blob/master/docs/binary-protocol/index.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

Iggy speaks one binary protocol over its three binary transports: TCP, QUIC, and WebSocket. Commands, responses, data models, and status codes are the same on all of them. The HTTP transport is separate: it exposes JSON REST endpoints for a subset of these operations, listed in [server.http](https://github.com/apache/iggy/blob/server-0.10.0/core/server/server.http).

Server 0.10.0 accepts client protocol 0.12.2. Clients send the packed protocol version during login. The server checks it against the accepted range before verifying credentials. See [Connection lifecycle](https://iggy.apache.org/docs/binary-protocol/connection-lifecycle.md).

All multi-byte integers are **little-endian** unless stated otherwise.

The same 256-byte header layout carries two traffic planes. The pages below cover both:

- **Server ↔ SDK client**, everything a client sends or receives:
  - [Framing](https://iggy.apache.org/docs/binary-protocol/framing.md): the 256-byte headers every client-facing message rides in.
  - [Connection lifecycle](https://iggy.apache.org/docs/binary-protocol/connection-lifecycle.md): protocol versioning and the login-register handshake.
  - [Commands](https://iggy.apache.org/docs/binary-protocol/commands.md): the command codes and per-command payload layouts.
  - [Shared encodings](https://iggy.apache.org/docs/binary-protocol/encodings.md): primitives the payloads are built from.
  - [Message batches](https://iggy.apache.org/docs/binary-protocol/messages.md): the one layout messages travel and rest in.
- **Server ↔ server**, the replica-to-replica consensus traffic that never appears on a client connection:
  - [Server-to-server](https://iggy.apache.org/docs/binary-protocol/cluster.md): prepare/ack replication, view changes, and state transfer.
