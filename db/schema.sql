CREATE TABLE fila (
    id text PRIMARY KEY, sku text NOT NULL, trace_id text NOT NULL, cabecalho jsonb NOT NULL,
    estado text NOT NULL DEFAULT 'pendente', tentativas int NOT NULL DEFAULT 0,
    liberar_em timestamptz NOT NULL DEFAULT now(), token text, codigo int
);
CREATE TABLE chamadas (id text PRIMARY KEY, tentativas int NOT NULL);
CREATE TABLE pedidos_erp (id text PRIMARY KEY, sku text NOT NULL);
