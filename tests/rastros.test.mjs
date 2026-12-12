import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as aguardar } from 'node:timers/promises';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { iniciar, medir, propagar, restaurar } from '../compartilhado/telemetria.mjs';
import { executar } from '../scripts/demo.mjs';

test('contexto do produtor é pai do consumidor', async () => {
  const destino = new InMemorySpanExporter();
  const provider = iniciar('teste', destino);
  const cab = await medir('produtor', {}, async () => propagar());
  await medir('consumidor', {}, async () => {}, restaurar(cab));
  await provider.forceFlush();
  const [p,c] = destino.getFinishedSpans();
  assert.equal(p.spanContext().traceId,c.spanContext().traceId);
  assert.equal(p.spanContext().spanId,c.parentSpanContext.spanId);
  await provider.shutdown();
});

test('três cenários, reentrega e rastro consultável no Jaeger', async () => {
  const prefixo = 'T-' + randomUUID().slice(0,8).toUpperCase() + '-';
  const resultados = await executar(prefixo);
  const repetidos = await executar(prefixo);
  assert.deepEqual(resultados,repetidos);
  const alvo = resultados[1].trace_id;
  const limite = Date.now()+25000;
  let spans = [];
  do {
    const r = await fetch(process.env.JAEGER_URL + '/api/traces/' + alvo);
    if (r.ok) spans = (await r.json()).data?.[0]?.spans ?? [];
    if (spans.filter(s => s.operationName === 'gravar no ERP').length === 2) break;
    await aguardar(400);
  } while (Date.now()<limite);
  const codigos = spans.filter(s=>s.operationName==='tentativa HTTP ao ERP')
    .map(s=>s.tags.find(t=>t.key==='http.response.status_code')?.value).sort();
  assert.deepEqual(codigos,[201,503]);
  assert.ok(spans.some(s=>s.operationName==='publicar na fila'));
});
