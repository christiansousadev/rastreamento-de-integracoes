# Tracing an order from API to ERP

[![Ler em português (PT-BR)](docs/readme-pt-br.svg)](README.pt-BR.md)

A failed HTTP call can still lead to a completed order. Follow **DEMO-102** across a Node.js API, a durable PostgreSQL queue, a worker and a simulated ERP. OpenTelemetry propagates the trace ID across the queue and HTTP requests. A local OTLP collector forwards the spans to Jaeger.

![Jaeger trace with two ERP request attempts for the same order](docs/rastro.png)

*Look for the two `tentativa HTTP ao ERP` spans. The first returns 503. The retry returns 201 and creates one ERP record.*

## Run the three cases

Use Docker with Compose v2 and PowerShell at the repository root. The first build creates the shared Node.js image used by the API, worker and ERP.

~~~powershell
docker compose build entrada
docker compose up -d --wait
docker compose exec -T entrada npm run demo
docker compose exec -T entrada npm test
Invoke-RestMethod http://localhost:8119/pedidos/DEMO-102
~~~

Copy `trace_id` from the last response into [Jaeger](http://localhost:16686). If the trace is still being exported, wait a few seconds and search again. Service logs carry the same identifier.

| Order | ERP responses | Attempts | Final state | ERP records |
|---|---|---:|---|---:|
| DEMO-101 | 201 | 1 | `concluido` | 1 |
| DEMO-102 | 503 → 201 | 2 | `concluido` | 1 |
| DEMO-103 | 422 | 1 | `rejeitado` | 0 |

## Submit a new order

~~~powershell
$body = @{ id = 'LAB-104'; sku = 'INSTAVEL' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8119/pedidos -ContentType 'application/json' -Body $body
Invoke-RestMethod http://localhost:8119/pedidos/LAB-104
~~~

The [API](servicos/entrada.mjs) accepts uppercase letters, digits and hyphens in `id` (1–64 characters) and `sku` (1–40). A 202 means the order was accepted for processing. Repeat the GET request until the order reaches a final state.

- Reusing the same order ID and SKU returns the original trace ID. Reusing the ID with a different SKU returns 409.
- [The worker](servicos/worker.mjs) reserves one item for 30 seconds. A temporary server failure can trigger up to three total attempts. Client errors end processing immediately.
- [The ERP simulator](servicos/erp.mjs) fails once for `INSTAVEL` and always rejects `INEXISTENTE`. It uses the order ID to prevent duplicate inserts.

## Test and stop

[The tests](tests/rastros.test.mjs) check parent and child spans in memory and query the running Jaeger instance for both status codes. Use `docker compose exec -T entrada npm run demo -- --nova` to create another trio with fresh IDs.

The demo stores Jaeger traces in Badger and orders in PostgreSQL. `docker compose stop` pauses services. `docker compose down` removes containers while preserving volumes. Set `PORTA_JAEGER` or `PORTA_RASTROS` before startup to change host ports. All included orders are fictional.

---

[**Developer Christian Sousa**](https://christiansousa.dev)
