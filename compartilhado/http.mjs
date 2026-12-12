import http from 'node:http';
import pg from 'pg';
export const db = new pg.Pool({connectionString: process.env.DATABASE_URL});

export async function corpo(req) {
  const partes = [];
  let tamanho = 0;
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > 4096) throw new Error('Corpo excede 4 KB.');
    partes.push(parte);
  }
  return JSON.parse(Buffer.concat(partes).toString('utf8'));
}

export function responder(res, status, valor) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(valor));
}

export function servir(handler) {
  const server = http.createServer(async (req, res) => {
    try {
      if (req.url === '/saude') {
        await db.query('SELECT 1');
        return responder(res, 200, {ok:true});
      }
      await handler(req, res);
    } catch (erro) {
      if (erro instanceof SyntaxError || erro.message === 'Corpo excede 4 KB.') {
        return responder(res, 400, {erro:'JSON inválido ou muito grande'});
      }
      console.error(JSON.stringify({evento:'erro_interno', tipo: erro.name}));
      responder(res, 500, {erro:'Falha interna'});
    }
  });
  server.listen(8080, '0.0.0.0');
}
