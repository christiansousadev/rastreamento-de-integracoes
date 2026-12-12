import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { setTimeout as aguardar } from 'node:timers/promises';
import assert from 'node:assert/strict';

export async function executar(prefixo = '') {
  const base = process.env.ENTRADA_URL ?? 'http://127.0.0.1:8119';
  const casos = JSON.parse(await readFile(new URL('../dados/exemplo/pedidos.json', import.meta.url)));
  const resultados = [];
  for (const caso of casos) {
    const id = prefixo + caso.id;
    const envio = await fetch(base + '/pedidos', {method:'POST',headers:{'content-type':'application/json'},
      body: JSON.stringify({id,sku:caso.sku})});
    assert.equal(envio.status, 202);
    let pedido;
    const limite = Date.now()+30000;
    do {
      pedido = await (await fetch(base + '/pedidos/' + id)).json();
      if (['concluido','rejeitado'].includes(pedido.estado)) break;
      await aguardar(250);
    } while (Date.now() < limite);
    assert.equal(pedido.estado, caso.estado);
    assert.equal(pedido.tentativas, caso.tentativas);
    assert.equal(pedido.registros_erp, caso.registros);
    resultados.push(pedido);
  }
  return resultados;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const prefixo = process.argv.includes('--nova') ? 'D-' + Date.now() + '-' : '';
  console.table(await executar(prefixo));
}
