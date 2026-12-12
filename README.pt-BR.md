# Rastreamento de pedidos da API ao ERP

[![Read in English](docs/readme-en.svg)](README.md)

Uma chamada HTTP que falhou ainda pode resultar em um pedido concluído. Acompanhe **DEMO-102** pela API Node.js, a fila persistente no PostgreSQL, o worker e o ERP simulado. O OpenTelemetry propaga o identificador do rastro pela fila e pelas chamadas HTTP. Um coletor OTLP local encaminha os spans ao Jaeger.

![Rastro no Jaeger com duas tentativas de envio do mesmo pedido ao ERP](docs/rastro.png)

*Localize os dois spans `tentativa HTTP ao ERP`. O primeiro recebe 503. A nova tentativa recebe 201 e cria um registro no ERP.*

## Executar os três casos

Use Docker com Compose v2 e PowerShell na raiz do repositório. A primeira construção gera a imagem Node.js compartilhada pela API, pelo worker e pelo ERP.

~~~powershell
docker compose build entrada
docker compose up -d --wait
docker compose exec -T entrada npm run demo
docker compose exec -T entrada npm test
Invoke-RestMethod http://localhost:8119/pedidos/DEMO-102
~~~

Copie o `trace_id` da última resposta e pesquise no [Jaeger](http://localhost:16686). Se o rastro ainda estiver em exportação, aguarde alguns segundos e pesquise novamente. Os logs dos serviços usam o mesmo identificador.

| Pedido | Respostas do ERP | Tentativas | Estado final | Registros no ERP |
|---|---|---:|---|---:|
| DEMO-101 | 201 | 1 | `concluido` | 1 |
| DEMO-102 | 503 → 201 | 2 | `concluido` | 1 |
| DEMO-103 | 422 | 1 | `rejeitado` | 0 |

## Enviar um novo pedido

~~~powershell
$body = @{ id = 'LAB-104'; sku = 'INSTAVEL' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8119/pedidos -ContentType 'application/json' -Body $body
Invoke-RestMethod http://localhost:8119/pedidos/LAB-104
~~~

A [API](servicos/entrada.mjs) aceita letras maiúsculas, dígitos e hífens em `id` (1 a 64 caracteres) e `sku` (1 a 40). O código 202 indica que o pedido foi aceito para processamento. Repita a consulta GET até chegar a um estado final.

- Reenviar o mesmo ID com o mesmo SKU retorna o identificador do primeiro rastro. Reutilizar o ID com outro SKU gera 409.
- [O worker](servicos/worker.mjs) reserva um item por 30 segundos. Uma falha temporária do servidor permite até três tentativas no total. Erros do cliente encerram o processamento na primeira ocorrência.
- [O ERP simulado](servicos/erp.mjs) falha uma vez para `INSTAVEL` e sempre rejeita `INEXISTENTE`. O número do pedido impede inserções duplicadas.

## Testar e encerrar

[Os testes](tests/rastros.test.mjs) verificam a relação entre spans pai e filho em memória e consultam o Jaeger em execução para localizar os dois códigos HTTP. Use `docker compose exec -T entrada npm run demo -- --nova` para criar outro trio com IDs novos.

A demonstração guarda os rastros do Jaeger no Badger e os pedidos no PostgreSQL. `docker compose stop` pausa os serviços. `docker compose down` remove os contêineres e preserva os volumes. Defina `PORTA_JAEGER` ou `PORTA_RASTROS` antes de iniciar para mudar as portas locais. Todos os pedidos fornecidos são fictícios.

---

[**Desenvolvedor Christian Sousa**](https://christiansousa.dev)
