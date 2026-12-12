import { SpanStatusCode } from '@opentelemetry/api';
import { iniciar, medir, registrar, restaurar } from '../compartilhado/telemetria.mjs';
import { corpo, db, responder, servir } from '../compartilhado/http.mjs';
iniciar('erp');

servir(async (req, res) => {
  if (req.url !== '/pedidos' || req.method !== 'POST') return responder(res, 404, {});
  const {id, sku} = await corpo(req);
  await medir('gravar no ERP', {'pedido.id':id}, async span => {
    const {rows:[registro]} = await db.query(
      'INSERT INTO chamadas VALUES($1,1) ON CONFLICT(id) DO UPDATE SET tentativas=chamadas.tentativas+1 RETURNING tentativas', [id]);
    const codigo = sku === 'INEXISTENTE' ? 422 : (sku === 'INSTAVEL' && registro.tentativas === 1 ? 503 : 201);
    if (codigo === 201) {
      await db.query('INSERT INTO pedidos_erp VALUES($1,$2) ON CONFLICT DO NOTHING', [id, sku]);
    } else {
      span.setStatus({code: SpanStatusCode.ERROR});
    }
    span.setAttribute('http.response.status_code', codigo);
    registrar('resposta_erp', id);
    responder(res, codigo, {id});
  }, restaurar(req.headers));
});
