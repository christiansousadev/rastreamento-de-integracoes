# Rastreamento de uma integração de pedidos

A partir do número de um pedido, encontre no Jaeger a chamada ao ERP que falhou e confira se o pedido foi gravado. A aplicação usa Node.js, fila persistente no PostgreSQL, OpenTelemetry, um coletor OTLP e um ERP HTTP simulado. Os dados são inteiramente fictícios.

## Executar

Requer Docker com Compose v2. Na pasta do repositório:

~~~powershell
docker compose build entrada
docker compose up -d --wait
docker compose exec -T entrada npm run demo
docker compose exec -T entrada npm test
Invoke-RestMethod http://localhost:8119/pedidos/DEMO-102
~~~

Copie o campo **trace_id**, abra **http://localhost:16686** e insira o ID no campo de busca por trace. O serviço recebe o pedido, grava a fila, restaura o contexto no worker e chama o ERP. O rastro de DEMO-102 contém os retornos **503** e **201**. O histórico de logs usa o mesmo identificador.

| Pedido | Tentativas | Estado final | Pedidos no ERP |
|---|---:|---|---:|
| DEMO-101 | 1 | concluido | 1 |
| DEMO-102 | 2 | concluido | 1 |
| DEMO-103 | 1 | rejeitado | 0 |

![Rastro local no Jaeger mostrando as duas tentativas de gravar o pedido no ERP](docs/rastro.png)

## Contrato e testes

Envie JSON com `id` e `sku` para `POST /pedidos`. Os identificadores usam letras maiúsculas, números e hífens. O mesmo ID com o mesmo SKU mantém o primeiro rastro e a mesma gravação. Um SKU diferente sob o mesmo ID gera 409. O SKU INSTAVEL produz uma falha transitória na primeira tentativa, INEXISTENTE produz rejeição definitiva.

- `servicos/` implementa entrada, worker e ERP. O worker reserva trabalho com prazo, aplica até três tentativas e usa o número do pedido como chave no ERP. Falhas 4xx encerram o processamento.
- `compartilhado/telemetria.mjs` propaga o contexto W3C na fila e no HTTP. Logs contêm identificadores e eventos.
- `tests/` verifica a relação pai/filho dos spans em memória e consulta o Jaeger real para validar ambos os códigos HTTP. Cada execução usa novos identificadores sintéticos.
- O Jaeger usa armazenamento Badger em volume local. A fila e o ERP usam um volume PostgreSQL. Use `docker compose stop` para pausar ou `docker compose down` para encerrar. Para criar um novo trio de pedidos sem perder os anteriores, rode `docker compose exec -T entrada npm run demo -- --nova`. A porta do Jaeger pode ser alterada com `PORTA_JAEGER`.
