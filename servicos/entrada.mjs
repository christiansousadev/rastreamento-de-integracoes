import { iniciar, medir, propagar, registrar, restaurar } from '../compartilhado/telemetria.mjs';
import { corpo, db, responder, servir } from '../compartilhado/http.mjs';
iniciar('entrada');

servir(async (req, res) => {
  if (req.method === 'GET' && /^\/pedidos\/[A-Z0-9-]+$/.test(req.url)) {
    const id = req.url.split('/').at(-1);
    const {rows} = await db.query(
      'SELECT id,estado,tentativas,codigo,trace_id,(SELECT count(*)::int FROM pedidos_erp WHERE id=$1) AS registros_erp FROM fila WHERE id=$1', [id]);
    return responder(res, rows.length ? 200 : 404, rows[0] ?? {erro:'Ausente'});
  }
  if (req.method !== 'POST' || req.url !== '/pedidos') return responder(res, 404, {});
  const {id, sku} = await corpo(req);
  if (typeof id !== 'string' || !/^[A-Z0-9-]{1,64}$/.test(id) ||
      typeof sku !== 'string' || !/^[A-Z0-9-]{1,40}$/.test(sku)) return responder(res, 422, {erro:'ID ou SKU inválido'});
  await medir('receber pedido', {'pedido.id':id}, async span => {
    const tid = span.spanContext().traceId;
    await medir('publicar na fila', {'pedido.id':id}, async () => {
      await db.query('INSERT INTO fila(id,sku,trace_id,cabecalho) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
                     [id, sku, tid, JSON.stringify(propagar())]);
    });
    const {rows:[existente]} = await db.query('SELECT id,sku,trace_id FROM fila WHERE id=$1', [id]);
    if (existente.sku !== sku) return responder(res, 409, {erro:'Número já associado a outro SKU'});
    registrar('recebido', id);
    responder(res, 202, existente);
  }, restaurar(req.headers));
});
