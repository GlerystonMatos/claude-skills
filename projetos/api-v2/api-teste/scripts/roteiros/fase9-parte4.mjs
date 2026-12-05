import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const sql = (c) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-qAt'],
    { input: c, env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, encoding: 'utf8' }).trim().split(String.fromCharCode(10))[0].trim();
let ok = 0, falhas = 0;
const confere = (nome, cond, det = '') => { if (cond) { ok++; console.log(`  ok    ${nome}`); } else { falhas++; console.log(`  FALHA ${nome} ${det}`); } };
const texto = (r) => typeof r.corpo === 'string' ? r.corpo : JSON.stringify(r.corpo);
const campo = (o, ...nomes) => { for (const n of nomes) if (o && o[n] !== undefined) return o[n]; return undefined; };
async function chamar(metodo, caminho, { token, corpo } = {}) {
    const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, corpo: tipo.includes('json') ? await r.json().catch(() => null) : await r.text() };
}
async function entrar(identidade, senha) {
    const r = await fetch(`${API}/token`, { headers: { Authorization: 'Basic ' + Buffer.from(`${identidade}:${senha}`, 'utf8').toString('base64') } });
    const corpo = await r.json().catch(() => null);
    return { status: r.status, token: corpo?.usuario?.auth_token ? 'Token ' + corpo.usuario.auth_token : null };
}
const login = async (u, s) => (await entrar(`${u}@testedocs`, s)).token;
const proximoId = (tabela) => `(select greatest(coalesce(max(id), 0), 100000) + 1 from ${tabela})`;
function criarUsuario(loginUsuario, { admin = false, perfil = 'null', mestre = false } = {}) {
    const existente = sql(`update usuarios set ativo=true, admin=${admin}, administrador_narota=${mestre}, perfil_id=${perfil}, cpf='52998224725',
        whatsapp_central='85999990000', senha=(select senha from usuarios where login='testedocs' and empresa_id=${empresaId})
        where login='${loginUsuario}' and empresa_id=${empresaId} returning id`);
    if (existente) return existente;
    return sql(`insert into usuarios (id, login, senha, nome, ativo, admin, administrador_narota, empresa_id, perfil_id, cpf, email, whatsapp_central, created_at, updated_at)
        select ${proximoId('usuarios')}, '${loginUsuario}', u.senha, 'Usuário ${loginUsuario}', true, ${admin}, ${mestre},
               u.empresa_id, ${perfil}, '52998224725', '${loginUsuario}@teste.local', '85999990000', now(), now()
          from usuarios u where u.login='testedocs' and u.empresa_id=${empresaId} returning id`);
}
function criarPerfil(descricao, permissoes, roleBase = 'APP_USER') {
    const id = sql(`insert into perfils (descricao, empresa_id, created_at, updated_at, role_base)
        values ('${descricao}', ${empresaId}, now(), now(), '${roleBase}') returning id`);
    sql(`insert into perfil_permissoes (perfil_id, permissao_id, created_at, updated_at)
        select ${id}, id, now(), now() from permissoes where nome in (${permissoes.map(p => `'${p}'`).join(',')})`);
    return id;
}

const empresaId = sql(`select id from empresas where login='testedocs'`);
const admin = await login('testedocs', 'testedocs@123');
const motoristaId = criarUsuario('motorista5');
const motorista = await login('motorista5', 'testedocs@123');
sql(`insert into grupos_usuarios (id, grupo_id, usuario_id, created_at, updated_at)
    select ${proximoId('grupos_usuarios')} + row_number() over (), g.grupo_id, ${motoristaId}, now(), now()
      from grupos_usuarios g where g.usuario_id = (select id from usuarios where login='testedocs' and empresa_id=${empresaId})
       and not exists (select 1 from grupos_usuarios m where m.grupo_id = g.grupo_id and m.usuario_id = ${motoristaId})`);
const execucao = Date.now();
sql(`update romaneios set comecar_em = comecar_em - interval '100 years' where rota_id in (select id from rotas where codigo like 'RT-P4-%')`);
sql(`update rotas set emissao = emissao - interval '100 years', comecar_em = comecar_em - interval '100 years' where codigo like 'RT-P4-%'`);
sql(`update registro_ocorrencias set datahoraocorrido = datahoraocorrido - interval '100 years'
     where romaneio_id in (select r.id from romaneios r join rotas rt on rt.id = r.rota_id where rt.codigo like 'RT-P4-%')`);
let tipo = sql(`select id from tipos_romaneios where empresa_id=${empresaId} order by id limit 1`);
if (!tipo) {
    await chamar('POST', '/tipos_romaneios', { token: admin, corpo: { tipos_romaneio: { descricao: 'Tipo da parte 4' } } });
    tipo = sql(`select id from tipos_romaneios where empresa_id=${empresaId} order by id limit 1`);
}
const romaneio = (codigo) => ({
    codigo, tipos_romaneio_id: Number(tipo), comecar_em: new Date().toISOString(), peso: 10, volume: 1, quantidade: 1, valor: 100,
    destinatario: { nome: 'Destinatario Ltda', cnpj: '11444777000161' },
    endereco: { cep: '50030230', rua: 'Rua B', numero: 10, bairro: 'Recife Antigo', cidade: 'Recife', uf: 'PE' }
});
async function criarRota(sufixo, quantidade) {
    const codigo = `RT-P4-${sufixo}-${execucao}`;
    const r = await chamar('POST', '/rotas/manuais', { token: admin, corpo: { rota: {
        codigo, usuario_id: Number(motoristaId), comecar_em: new Date().toISOString(), emissao: new Date().toISOString(),
        cidade_origem: 'Fortaleza', uf_origem: 'CE', placa: 'TST1A26', distancia_prevista: 100,
        romaneios: Array.from({ length: quantidade }, (_, i) => romaneio(`${codigo}-${i + 1}`)) } } });
    const rota = r.corpo?.rota;
    return { status: r.status, id: rota?.id, codigo, romaneios: (rota?.romaneios ?? []).map(x => x.id).sort((a, b) => a - b) };
}

console.log('Indicadores da Home');
const rotaD = await criarRota('D', 7);
confere('rota dos indicadores criada', rotaD.status === 201 && rotaD.romaneios.length === 7, `${rotaD.status}`);
const [d1, d2, d3, d4, d5, d6, d7] = rotaD.romaneios;
sql(`update rotas set comecar_em='2030-01-15 15:00:00', emissao='2030-01-15 15:00:00' where id=${rotaD.id}`);
sql(`update romaneios set comecar_em='2030-01-15 15:00:00', status=0 where rota_id=${rotaD.id}`);
sql(`update romaneios set status=6, fim=now(), saida=now() where id in (${d1}, ${d2})`);
sql(`update romaneios set status=7, saida=now() where id=${d3}`);
sql(`update romaneios set situacao_registro='CANCELADO' where id=${d4}`);
sql(`update romaneios set status=8 where id=${d5}`);
sql(`update romaneios set comecar_em='2030-01-16 02:00:00', status=6, fim=now(), saida=now() where id=${d7}`);
let r = await chamar('POST', '/ocorrencias', { token: admin, corpo: { ocorrencia: { codigo: `P4-${execucao % 100000}`, descricao: 'Ocorrência da parte 4' } } });
const ocorrencia = r.corpo?.ocorrencia?.id ?? sql(`select id from ocorrencias where empresa_id=${empresaId} order by id desc limit 1`);
sql(`insert into registro_ocorrencias (id, romaneio_id, ocorrencia_id, datahoraocorrido, observacao, created_at, updated_at, resolvido)
    values (gen_random_uuid()::text, ${d1}, ${ocorrencia}, '2030-01-15 16:00:00', 'Avaria', '2029-12-01 10:00:00', now(), false)`);
const periodo = `dataInicio=${encodeURIComponent('2030-01-15T00:00:00-03:00')}&dataFim=${encodeURIComponent('2030-01-15T23:59:59-03:00')}`;
r = await chamar('GET', `/dashboard/resumo?${periodo}`, { token: admin });
const resumo = r.corpo?.dashboard ?? {};
confere('resumo da Home responde ao administrador', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('total ignora cancelados e redespachados e conta o fim do dia em São Paulo',
    Number(campo(resumo, 'total_romaneios', 'totalRomaneios')) === 5, texto(r)?.slice(0, 300));
confere('taxa de sucesso é entregues ÷ finalizados', Number(campo(resumo, 'taxa_sucesso', 'taxaSucesso')) === 75, texto(r)?.slice(0, 300));
confere('ocorrência conta pela data em que ocorreu', Number(campo(resumo, 'total_ocorrencias', 'totalOcorrencias')) === 1, texto(r)?.slice(0, 300));
const evolucao = campo(resumo, 'evolucao_entregas', 'evolucaoEntregas') ?? [];
confere('evolução agrupa pelo dia de São Paulo', evolucao.length === 1 && Number(evolucao[0]?.quantidade) === 5, JSON.stringify(evolucao));
const ranking = (campo(resumo, 'ranking_motoristas', 'rankingMotoristas') ?? [])
    .find(x => campo(x, 'nome_motorista', 'nomeMotorista') === 'Usuário motorista5');
confere('ranking do motorista traz entregas com sucesso e ocorrências',
    ranking && Number(campo(ranking, 'total_entregas', 'totalEntregas')) === 3 && Number(campo(ranking, 'total_ocorrencias', 'totalOcorrencias')) === 1,
    JSON.stringify(ranking));
r = await chamar('GET', `/dashboard/resumo?${periodo}`, { token: motorista });
confere('usuário sem a permissão não vê os indicadores', r.status === 403, `${r.status}`);
const perfilGestor = criarPerfil(`Gestor P4 ${execucao}`, ['VISUALIZAR_DASHBOARD']);
criarUsuario('gestor4', { perfil: perfilGestor });
const gestor = await login('gestor4', 'testedocs@123');
r = await chamar('GET', `/dashboard/resumo?${periodo}`, { token: gestor });
confere('perfil com VISUALIZAR_DASHBOARD vê os indicadores', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('migração deu a permissão aos perfis de administrador', sql(`select count(*) from perfils p where p.role_base='ADMIN_USER'
    and created_at < (select installed_on from flyway_schema_history where version='0001.0078')
    and not exists (select 1 from perfil_permissoes pp join permissoes pe on pe.id=pp.permissao_id
                     where pp.perfil_id=p.id and pe.nome='VISUALIZAR_DASHBOARD')`) === '0');

console.log('Lista de rotas paginada');
const rotasP = [];
for (const [i, qtd] of [2, 2, 3].entries()) {
    const rota = await criarRota(`P${qtd}${i}`, qtd);
    sql(`update rotas set emissao='2030-02-10 1${i}:00:00' where id=${rota.id}`);
    rotasP.push(rota);
}
const [p1, p2, p3] = rotasP;
sql(`update romaneios set situacao_registro='CANCELADO' where id=${p3.romaneios[0]}`);
sql(`update romaneios set status=8 where id=${p3.romaneios[1]}`);
sql(`update romaneios set status=6, fim=now(), saida=now() where id=${p3.romaneios[2]}`);
const listar = (pagina, tamanho) => chamar('GET', `/rotas?datainicial=10/02/2030&datafinal=10/02/2030&codigocontem=${execucao}&pagina=${pagina}&tamanho=${tamanho}`, { token: admin });
r = await listar(0, 2);
const ids0 = (r.corpo?.rotas ?? []).map(x => x.id);
confere('primeira página traz o tamanho pedido', r.status === 200 && ids0.length === 2, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('total, página e tamanho vêm na resposta', r.corpo?.total === 3 && r.corpo?.pagina === 0 && r.corpo?.tamanho === 2, texto(r)?.slice(0, 200));
confere('mais novas primeiro', ids0[0] === p3.id && ids0[1] === p2.id, JSON.stringify(ids0));
const totais = r.corpo?.totais ?? {};
confere('totais cobrem todas as páginas sem cancelados e redespachados', totais.qtderomaneios === 5, JSON.stringify(totais));
confere('cancelados e redespachados contados à parte', totais.qtderomaneiosCancelados === 1 && totais.qtderomaneiosRedespachados === 1, JSON.stringify(totais));
confere('entregues com sucesso nos totais', totais.qtderomaneiosComSucesso === 1 && totais.qtdeVeiculosRota === 1, JSON.stringify(totais));
const romaneiosP3 = (r.corpo?.rotas ?? []).find(x => x.id === p3.id)?.romaneios ?? [];
confere('rota da página traz os romaneios ativos e deixa o cancelado só no contador', romaneiosP3.length === 2 && !romaneiosP3.some(x => x.id === p3.romaneios[0]), `${romaneiosP3.length}`);
r = await listar(1, 2);
confere('segunda página traz o restante', r.status === 200 && (r.corpo?.rotas ?? []).length === 1 && r.corpo.rotas[0].id === p1.id, texto(r)?.slice(0, 200));
r = await listar(0, 1000);
confere('tamanho limitado a 200', r.corpo?.tamanho === 200, texto(r)?.slice(0, 120));
r = await listar(-3, 0);
confere('página e tamanho inválidos voltam ao padrão', r.status === 200 && r.corpo?.pagina === 0 && r.corpo?.tamanho === 50, texto(r)?.slice(0, 120));
r = await chamar('GET', `/rotas?datainicial=10/02/2031&datafinal=10/02/2031&codigocontem=${execucao}&pagina=0`, { token: admin });
confere('período vazio responde sem rotas e com totais zerados', r.status === 200 && r.corpo?.total === 0 && r.corpo?.totais?.qtderomaneios === 0,
    texto(r)?.slice(0, 200));
r = await chamar('GET', `/rotas?datainicial=10/02/2030&datafinal=10/02/2030&codigocontem=${execucao}`, { token: admin });
const semPagina = (r.corpo?.rotas ?? []).map(x => x.id);
confere('sem o parâmetro pagina responde como antes, sem paginar e mais novas primeiro',
    r.status === 200 && r.corpo?.total === undefined && semPagina.join(',') === [p3.id, p2.id, p1.id].join(','), texto(r)?.slice(0, 200));

console.log('Empresas na administração');
criarUsuario('mestre4', { mestre: true });
const mestre = await login('mestre4', 'testedocs@123');
r = await chamar('GET', '/administracao/empresas?termo=testedocs', { token: mestre });
confere('lista de empresas com uso responde', r.status === 200 && (r.corpo?.empresas ?? []).length >= 1, `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('GET', `/administracao/empresas/${empresaId}/detalhes`, { token: mestre });
confere('detalhe da empresa responde', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('GET', '/administracao/empresas', { token: admin });
confere('administrador da empresa não acessa a administração', r.status === 403, `${r.status}`);

console.log('Acompanhamento de CIOT');
r = await chamar('GET', '/ciots?inicio=2030-01-01&fim=2030-03-01', { token: admin });
confere('acompanhamento de CIOT responde com período', r.status === 200 && Array.isArray(r.corpo), `${r.status} ${texto(r)?.slice(0, 200)}`);

console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
