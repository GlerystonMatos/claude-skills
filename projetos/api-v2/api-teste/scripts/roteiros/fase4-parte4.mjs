import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const sql = (c) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-Atc', c],
    { env: process.env, encoding: 'utf8' }).trim().split(String.fromCharCode(10))[0].trim();
let ok = 0, falhas = 0;
const confere = (nome, cond, det = '') => { if (cond) { ok++; console.log(`  ok    ${nome}`); } else { falhas++; console.log(`  FALHA ${nome} ${det}`); } };
async function chamar(metodo, caminho, { token, corpo } = {}) {
    const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, corpo: tipo.includes('json') ? await r.json().catch(() => null) : await r.text() };
}
async function login(u, e, s) {
    const r = await fetch(`${API}/token`, { headers: { Authorization: 'Basic ' + Buffer.from(`${u}@${e}:${s}`).toString('base64') } });
    return 'Token ' + (await r.json()).usuario.auth_token;
}

const admin = await login('testedocs', 'testedocs', 'testedocs@123');
const outra = await login('outraemp', 'outraemp', 'outraemp@123');
const empresaId = sql(`select id from empresas where login='testedocs'`);
const rotaCte = Number(sql(`select id from rotas where empresa_id=${empresaId} and codigo like 'RT-CTE-%' order by id desc limit 1`));
const rotaTeste = Number(sql(`select id from rotas where empresa_id=${empresaId} and codigo='RT-TESTE-1'`));
const mdfeRota = sql(`select numero || '|' || status from documentos where tipo='MDFE' and rota_id=${rotaCte} and status <> 'CANCELADO' order by id desc limit 1`);

console.log('Documentos por rota');
let r = await chamar('GET', `/emissor/documentos/por-rota?rotaIds=${rotaCte},${rotaTeste}`, { token: admin });
const daRota = r.corpo?.find?.(d => d.rotaId === rotaCte);
confere('responde uma linha por rota', r.status === 200 && r.corpo?.length === 2, `${r.status} ${JSON.stringify(r.corpo)}`);
confere('conta os CT-es da rota (total e autorizados)', daRota?.ctesTotal === 1 && daRota?.ctesAutorizados === 1 && daRota?.ctesComErro === 0, JSON.stringify(daRota));
const ultimoMdfe = daRota?.mdfes?.[daRota.mdfes.length - 1];
confere('traz os MDF-e ativos da rota, o mais recente por último', `${ultimoMdfe?.numero}|${ultimoMdfe?.status}` === mdfeRota, `${JSON.stringify(daRota)} esperado ${mdfeRota}`);
const daTeste = r.corpo?.find?.(d => d.rotaId === rotaTeste);
confere('CT-es com erro e envio interrompido contam como erro', daTeste?.ctesComErro >= 1, JSON.stringify(daTeste));
r = await chamar('GET', `/emissor/documentos/por-rota?rotaIds=${rotaCte}`, { token: outra });
confere('outra empresa não vê a rota', r.status === 200 && r.corpo?.length === 0, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('GET', `/emissor/documentos/por-rota?rotaIds=${Array.from({ length: 501 }, (_, i) => i + 1).join(',')}`, { token: admin });
confere('mais de 500 rotas recusado', r.status === 400, `${r.status}`);

console.log('Rotas para quem só vê documentos');
r = await chamar('GET', '/ciots', { token: admin });
confere('lista de rotas responde', r.status === 200 && Array.isArray(r.corpo), `${r.status}`);

console.log('MDF-e avulso (sem rota)');
const cteLivre = Number(sql(`select d.id from documentos d join ctes c on c.documento_id=d.id where d.empresa_id=${empresaId} and d.tipo='CTE'
    and not exists (select 1 from mdfe_documentos_vinculados v join mdfes m on m.id=v.mdfe_id join documentos dm on dm.id=m.documento_id
                     where v.cte_id=c.id and dm.status in ('AUTORIZADO','PROCESSANDO','PENDENTE')) order by d.id desc limit 1`) || 0);
sql(`update documentos set status='AUTORIZADO', chave=coalesce(chave, '23261211222333000181570010000009991000009991') where id=${cteLivre}`);
const sugestao = (await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rotaCte}`, { token: admin })).corpo?.manifestos?.find(x => x.mdfe)?.mdfe;
const avulso = { ...sugestao, rotaId: null, documentos: [{ documentoId: cteLivre }] };
const uf = sql(`select uf_fim from ctes where documento_id=${cteLivre}`);
avulso.ufDescarregamento = uf;
avulso.produtoPredominante = { ...avulso.produtoPredominante, ncm: avulso.produtoPredominante?.ncm || '33049910' };
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: avulso });
confere('MDF-e sem rota passa a validação e chega ao emissor', r.status === 400 && r.corpo?.documento, `${r.status} ${JSON.stringify(r.corpo)}`);
const avulsoId = r.corpo?.documento;
confere('o MDF-e avulso fica sem rota', sql(`select coalesce(rota_id::text, 'nulo') from documentos where id=${avulsoId}`) === 'nulo');

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
