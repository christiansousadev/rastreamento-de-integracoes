import { randomUUID } from 'node:crypto';
import { setTimeout as aguardar } from 'node:timers/promises';
import { SpanStatusCode } from '@opentelemetry/api';
import { iniciar, medir, propagar, registrar, restaurar } from '../compartilhado/telemetria.mjs';
import { db } from '../compartilhado/http.mjs';
iniciar('worker');

const reservar = `
  UPDATE fila SET estado='processando',token=$1,liberar_em=now()+interval '30 seconds'
   WHERE id=(SELECT id FROM fila WHERE estado IN ('pendente','processando')
              AND liberar_em<=now() ORDER BY liberar_em,id FOR UPDATE SKIP LOCKED LIMIT 1)
   RETURNING *`;
async function processar(p) {
  await medir('processar pedido em fila', {'pedido.id':p.id}, async () => {
    const tentativa = p.tentativas + 1;
    const codigo = await medir('tentativa HTTP ao ERP', {'pedido.id':p.id,'pedido.tentativa':tentativa}, async span => {
      let status;
      try {
        const r = await fetch(process.env.ERP_URL + '/pedidos', {method:'POST',
          headers:{'content-type':'application/json', ...propagar()}, body:JSON.stringify({id:p.id,sku:p.sku}),
          signal:AbortSignal.timeout(4500)});
        status = r.status;
      } catch { status = 503; }
      span.setAttribute('http.response.status_code', status);
      if (status >= 400) span.setStatus({code: SpanStatusCode.ERROR});
      return status;
    });
    const estado = codigo < 300 ? 'concluido' : (codigo >= 500 && tentativa < 3 ? 'pendente' : 'rejeitado');
    await db.query(`UPDATE fila SET estado=$1,codigo=$2,tentativas=$3,token=NULL,
        liberar_em=now()+interval '1 second' WHERE id=$4 AND token=$5`, [estado,codigo,tentativa,p.id,p.token]);
    registrar(estado, p.id);
  }, restaurar(p.cabecalho));
}
while (true) {
  try {
    const {rows:[p]} = await db.query(reservar, [randomUUID()]);
    if (p) await processar(p);
    else await aguardar(200);
  } catch (erro) {
    console.error(JSON.stringify({evento:'erro_worker',tipo:erro.name}));
    await aguardar(1000);
  }
}
