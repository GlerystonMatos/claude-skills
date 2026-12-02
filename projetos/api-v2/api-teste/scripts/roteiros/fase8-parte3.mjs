import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const sql = (c) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-qAt'],
    { input: c, env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, encoding: 'utf8' }).trim().split(String.fromCharCode(10))[0].trim();
let ok = 0, falhas = 0;
const confere = (nome, cond, det = '') => { if (cond) { ok++; console.log(`  ok    ${nome}`); } else { falhas++; console.log(`  FALHA ${nome} ${det}`); } };
const texto = (r) => typeof r.corpo === 'string' ? r.corpo : JSON.stringify(r.corpo);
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
const falhaDoCliente = (r) => r.status >= 400 && r.status < 500;
const gravou = (r) => r.status === 200 || r.status === 204;
const barrado = (r) => r.status === 404 || r.status === 409;
function criarUsuario(loginUsuario, { admin = false, perfil = 'null' } = {}) {
    const existente = sql(`update usuarios set ativo=true, admin=${admin}, perfil_id=${perfil}, cpf='52998224725', whatsapp_central='85999990000',
        senha=(select senha from usuarios where login='testedocs' and empresa_id=${empresaId})
        where login='${loginUsuario}' and empresa_id=${empresaId} returning id`);
    if (existente) return existente;
    return sql(`insert into usuarios (id, login, senha, nome, ativo, admin, administrador_narota, empresa_id, perfil_id, cpf, email, whatsapp_central, created_at, updated_at)
        select ${proximoId('usuarios')}, '${loginUsuario}', u.senha, 'Usuário ${loginUsuario}', true, ${admin}, false,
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
const adminId = sql(`select id from usuarios where login='testedocs' and empresa_id=${empresaId}`);
const motoristaId = criarUsuario('motorista3');
const motorista = await login('motorista3', 'testedocs@123');
const motorista4Id = criarUsuario('motorista4');
let tipo = sql(`select id from tipos_romaneios where empresa_id=${empresaId} order by id limit 1`);
if (!tipo) {
    await chamar('POST', '/tipos_romaneios', { token: admin, corpo: { tipos_romaneio: { descricao: 'Tipo da parte 3' } } });
    tipo = sql(`select id from tipos_romaneios where empresa_id=${empresaId} order by id limit 1`);
}
const romaneio = (codigo) => ({
    codigo, tipos_romaneio_id: Number(tipo), comecar_em: new Date().toISOString(), peso: 10, volume: 1, quantidade: 1, valor: 100,
    destinatario: { nome: 'Destinatario Ltda', cnpj: '11444777000161' },
    endereco: { cep: '50030230', rua: 'Rua B', numero: 10, bairro: 'Recife Antigo', cidade: 'Recife', uf: 'PE' }
});
async function criarRota(sufixo, quantidade) {
    const codigo = `RT-P3-${sufixo}-${Date.now()}`;
    const r = await chamar('POST', '/rotas/manuais', { token: admin, corpo: { rota: {
        codigo, usuario_id: Number(motoristaId), comecar_em: new Date().toISOString(), emissao: new Date().toISOString(),
        cidade_origem: 'Fortaleza', uf_origem: 'CE', placa: 'TST1A25', distancia_prevista: 100,
        romaneios: Array.from({ length: quantidade }, (_, i) => romaneio(`${codigo}-${i + 1}`)) } } });
    const rota = r.corpo?.rota;
    return { status: r.status, id: rota?.id, romaneios: (rota?.romaneios ?? []).map(x => x.id).sort((a, b) => a - b) };
}
const baixa = (token, rotaId, id, campos) => chamar('PUT', `/romaneios/${id}`, { token, corpo: { romaneio: { id, rota_id: rotaId, ...campos } } });
const idsDaRota = (r) => (r.corpo?.rota?.romaneios ?? []).map(x => x.id);
const statusDe = (ids) => sql(`select string_agg(status::text, ',' order by id) from romaneios where id in (${ids.join(',')})`);

console.log('Datas com fração de segundo vindas do aplicativo');
const rotaA = await criarRota('A', 4);
confere('rota de teste criada', rotaA.status === 201 && rotaA.romaneios.length === 4, `${rotaA.status}`);
const [a1, a2, a3, a4] = rotaA.romaneios;
const antesUpdated = sql(`select updated_at from romaneios where id=${a1}`);
let r = await baixa(motorista, rotaA.id, a1, { chegada: '2026-12-02T10:15:30.123-03:00', status: 2 });
confere('chegada com milissegundos aceita', gravou(r), `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('milissegundos gravados', sql(`select to_char(chegada, 'MS') from romaneios where id=${a1}`) === '123',
    sql(`select chegada from romaneios where id=${a1}`));
confere('updated_at avança na alteração', sql(`select updated_at > '${antesUpdated}'::timestamptz from romaneios where id=${a1}`) === 't');
r = await baixa(motorista, rotaA.id, a1, { chegada: '2026-12-02T10:15:30.123-0300', status: 2 });
confere('reenvio da mesma chegada em outro formato não dá conflito', gravou(r), `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('GET', `/romaneios/atualizados?atualizadoDesde=${encodeURIComponent('2026-01-01T00:00:00-03:00')}&cursorId=0`, { token: admin });
confere('cursor de sincronização responde', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);

console.log('Cancelamento e rota no aplicativo');
sql(`update romaneios set status=6, fim=now(), saida=now() where id=${a2}`);
r = await chamar('DELETE', `/rotas/${rotaA.id}/romaneios/${a2}`, { token: admin });
confere('não cancela romaneio já entregue', falhaDoCliente(r) && sql(`select situacao_registro from romaneios where id=${a2}`) === 'ATIVO',
    `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('DELETE', `/rotas/${rotaA.id}/romaneios/${a4}`, { token: admin });
confere('cancela romaneio pendente', r.status < 300 && sql(`select situacao_registro from romaneios where id=${a4}`) === 'CANCELADO', `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('GET', `/rotas/${rotaA.id}`, { token: motorista });
confere('motorista não recebe o romaneio cancelado', r.status === 200 && !idsDaRota(r).includes(a4) && idsDaRota(r).includes(a1), `${r.status} ${idsDaRota(r)}`);
r = await chamar('GET', `/rotas/${rotaA.id}`, { token: admin });
confere('painel continua vendo o romaneio cancelado', idsDaRota(r).includes(a4), `${r.status}`);
r = await baixa(admin, rotaA.id, a4, { status: 6, fim: new Date().toISOString() });
confere('painel não dá baixa em romaneio cancelado', barrado(r) && sql(`select status from romaneios where id=${a4}`) !== '6', `${r.status} ${texto(r)?.slice(0, 200)}`);

console.log('Romaneios da rota com foto e ocorrência');
r = await chamar('POST', '/ocorrencias', { token: admin, corpo: { ocorrencia: { codigo: `P3-${Date.now() % 100000}`, descricao: 'Ocorrência da parte 3' } } });
const ocorrencia = r.corpo?.ocorrencia?.id ?? sql(`select id from ocorrencias where empresa_id=${empresaId} order by id desc limit 1`);
const registro = sql(`insert into registro_ocorrencias (id, romaneio_id, ocorrencia_id, datahoraocorrido, observacao, created_at, updated_at, resolvido)
    values (gen_random_uuid()::text, ${a3}, ${ocorrencia}, now(), 'Avaria', now(), now(), false) returning id`);
sql(`insert into fotos (id, id_externo, romaneio_id, registro_ocorrencia_id, url, created_at, updated_at)
    values (${proximoId('fotos')}, 'foto-p3-${Date.now()}', ${a3}, '${registro}', 'https://exemplo.invalid/foto.jpg', now(), now())`);
r = await chamar('GET', `/romaneios/rota/${rotaA.id}`, { token: admin });
confere('lista os romaneios da rota com foto e ocorrência', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);

console.log('Relatório de ocorrências');
const inicio = new Date(Date.now() - 86400000).toISOString(), fim = new Date(Date.now() + 86400000).toISOString();
r = await chamar('GET', `/relatorios/ocorrencias/pendentes?dataInicio=${encodeURIComponent(inicio)}&dataFim=${encodeURIComponent(fim)}`, { token: admin });
const pendente = (r.corpo?.ocorrencias ?? []).find(x => String(x.id) === String(registro));
confere('ocorrência pendente vem com a data em que ocorreu', r.status === 200 && pendente && (pendente.ocorrido_em || pendente.ocorridoEm),
    `${r.status} ${texto(r)?.slice(0, 300)}`);
r = await chamar('PUT', `/relatorios/ocorrencias/${registro}/resolver`, { token: admin });
const r2 = await chamar('PUT', `/relatorios/ocorrencias/${registro}/resolver`, { token: admin });
confere('resolver duas vezes não dá erro', gravou(r) && gravou(r2) && sql(`select resolvido from registro_ocorrencias where id='${registro}'`) === 't',
    `${r.status} ${r2.status}`);

console.log('Redespacho');
const rotaB = await criarRota('B', 3);
const [b1, b2, b3] = rotaB.romaneios;
sql(`update romaneios set status=6, fim=now(), saida=now() where id=${b3}`);
r = await chamar('POST', '/grupos', { token: admin, corpo: { descricao: `Grupo parte 3 ${Date.now()}` } });
const grupo = r.corpo?.id ?? sql(`select id from grupos where empresa_id=${empresaId} order by id desc limit 1`);
for (const membro of [adminId, motoristaId, motorista4Id])
    sql(`insert into grupos_usuarios (id, grupo_id, usuario_id, created_at, updated_at) values (${proximoId('grupos_usuarios')}, ${grupo}, ${membro}, now(), now())`);
const redespacho = (ids) => chamar('POST', '/api/redespacho', { token: admin, corpo: { rotaOriginalId: Number(rotaB.id), motoristaDestinoId: Number(motorista4Id),
    placaVeiculo: 'ABC1D23', dataInicio: new Date().toISOString(), romaneiosSelecionadosIds: ids } });
r = await redespacho([b3]);
confere('não redespacha romaneio finalizado', falhaDoCliente(r) && texto(r).includes('finalizado'), `${r.status} ${texto(r)?.slice(0, 200)}`);
sql(`update romaneios set chegada=now(), status=2 where id=${b1}`);
r = await redespacho([b1, b2]);
confere('redespacha os pendentes', r.status === 200 && statusDe([b1, b2]) === '8,8', `${r.status} ${texto(r)?.slice(0, 200)}`);
const rotaNova = sql(`select rota_id from romaneios where romaneio_origem_id=${b1} order by id desc limit 1`);
confere('clone leva a ordem e a chave do original', sql(`select count(*) from romaneios c join romaneios o on o.id=c.romaneio_origem_id
    where c.rota_id=${rotaNova} and c.ordem is not distinct from o.ordem and c.chave_eletronica is not distinct from o.chave_eletronica`) === '2');
r = await redespacho([b1]);
confere('não redespacha de novo o mesmo romaneio', falhaDoCliente(r) && texto(r).includes('redespachado'), `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('GET', `/rotas/${rotaB.id}`, { token: motorista });
confere('motorista original não recebe os redespachados', r.status === 200 && !idsDaRota(r).includes(b1) && idsDaRota(r).includes(b3), `${r.status} ${idsDaRota(r)}`);
r = await baixa(admin, rotaB.id, b2, { status: 6, fim: new Date().toISOString() });
confere('painel não dá baixa no romaneio redespachado', barrado(r) && sql(`select status from romaneios where id=${b2}`) === '8', `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('DELETE', `/rotas/${rotaB.id}/romaneios/${b2}`, { token: admin });
confere('não cancela o original redespachado', falhaDoCliente(r) && texto(r).includes('redespachado'), `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('DELETE', `/rotas/${rotaNova}`, { token: admin });
confere('excluir a rota do redespacho devolve os romaneios ao original', r.status < 300 && statusDe([b1, b2]) === '2,1',
    `${r.status} ${statusDe([b1, b2])} ${texto(r)?.slice(0, 200)}`);

console.log('Usuários e perfis');
const editado = criarUsuario('editado3');
r = await chamar('PUT', `/usuarios/${editado}`, { token: admin, corpo: { usuario: { login: 'editado3', nome: 'Nome novo' } } });
confere('editar sem CPF e WhatsApp mantém os dois', r.status === 200
    && sql(`select cpf || '|' || coalesce(whatsapp_central, '') || '|' || nome from usuarios where id=${editado}`).replace('|55', '|') === '52998224725|85999990000|Nome novo',
    `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('DELETE', `/usuarios/${adminId}`, { token: admin });
confere('administrador não exclui o próprio usuário', falhaDoCliente(r) && sql(`select count(*) from usuarios where id=${adminId}`) === '1', `${r.status}`);
const nomeAdmin = sql(`select nome from usuarios where id=${adminId}`);
r = await chamar('PUT', `/usuarios/${adminId}`, { token: admin, corpo: { usuario: { login: 'testedocs', nome: nomeAdmin, ativo: false } } });
confere('administrador não se desativa', falhaDoCliente(r) && sql(`select coalesce(ativo, true) from usuarios where id=${adminId}`) === 't', `${r.status}`);
const perfilExcluir = criarPerfil('Só excluir usuários', ['EXCLUIR_USUARIO', 'LISTAR_USUARIOS']);
criarUsuario('excluidor', { perfil: perfilExcluir });
const excluidor = await login('excluidor', 'testedocs@123');
const outroAdmin = criarUsuario('admin3', { admin: true });
r = await chamar('DELETE', `/usuarios/${outroAdmin}`, { token: excluidor });
confere('quem não é administrador não exclui administrador', r.status === 403 && sql(`select count(*) from usuarios where id=${outroAdmin}`) === '1',
    `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('DELETE', `/perfis/${perfilExcluir}`, { token: admin });
confere('não exclui perfil com usuários', falhaDoCliente(r) && sql(`select count(*) from perfils where id=${perfilExcluir}`) === '1', `${r.status}`);
const perfilPadrao = sql(`select id from perfils where empresa_id=${empresaId} and role_base='APP_USER' order by id limit 1`);
const usaramPadrao = sql(`select coalesce(string_agg(id::text, ','), '') from usuarios where perfil_id=${perfilPadrao}`);
sql(`update usuarios set perfil_id=null where perfil_id=${perfilPadrao}`);
r = await chamar('DELETE', `/perfis/${perfilPadrao}`, { token: admin });
confere('não exclui o perfil padrão', falhaDoCliente(r) && sql(`select count(*) from perfils where id=${perfilPadrao}`) === '1', `${r.status}`);
if (usaramPadrao) sql(`update usuarios set perfil_id=${perfilPadrao} where id in (${usaramPadrao})`);

console.log('Login');
sql(`update usuarios set login='acento3-' || id where login='acento3' and empresa_id=${empresaId}`);
const senhaDificil = 'pão:açúcar@12';
r = await chamar('POST', '/usuarios', { token: admin, corpo: { usuario: { login: 'acento3', senha: senhaDificil, nome: 'Senha com acento' } } });
confere('cria usuário com senha com acento e dois-pontos', r.status === 201, `${r.status} ${texto(r)?.slice(0, 200)}`);
let e = await entrar('acento3@testedocs', senhaDificil);
confere('entra com senha com acento e dois-pontos', e.status === 200 && e.token, `${e.status}`);
e = await entrar('acento3@testedocs', 'pão');
confere('senha cortada no dois-pontos é recusada', e.status === 401 || e.status === 403, `${e.status}`);
const lixo = await fetch(`${API}/token`, { headers: { Authorization: 'Basic %%%' } });
confere('token Basic inválido dá 401 e não 500', lixo.status === 401, `${lixo.status}`);

console.log('Modelo de checklist em uso');
r = await chamar('POST', '/checklist/modelos', { token: admin, corpo: { checklist_modelo: { nome: `Modelo P3 ${Date.now()}`, items: [
    { ordem: 1, descricao_item: 'Pneus', tipo_resposta: 'SIM_NAO' },
    { ordem: 2, descricao_item: 'Faróis', tipo_resposta: 'SIM_NAO' }] } } });
const modelo = r.corpo?.checklist_modelo;
confere('modelo criado', r.status === 201 && modelo?.items?.length === 2, `${r.status} ${texto(r)?.slice(0, 200)}`);
const [itemPneu, itemFarol] = [...(modelo?.items ?? [])].sort((x, y) => x.ordem - y.ordem);
const veiculo = sql(`select id from veiculos where empresa_id=${empresaId} order by id limit 1`);
const realizado = sql(`insert into checklist_realizados (empresa_id, usuario_id, veiculo_id, checklist_modelo_id, data_hora_inicio, situacao, created_at)
    values (${empresaId}, ${motoristaId}, ${veiculo}, ${modelo?.id}, now(), 'CONCLUIDO', now()) returning id`);
sql(`insert into resposta_item_checklists (checklist_realizado_id, item_checklist_modelo_id, resposta_sim_nao, created_at)
    values (${realizado}, ${itemPneu?.id}, true, now())`);
r = await chamar('PUT', `/checklist/modelos/${modelo?.id}`, { token: admin, corpo: { checklist_modelo: { nome: modelo?.nome, items: [
    { id: itemPneu?.id, ordem: 1, descricao_item: 'Pneus e estepe', tipo_resposta: 'SIM_NAO' },
    { ordem: 2, descricao_item: 'Extintor', tipo_resposta: 'SIM_NAO' }] } } });
confere('edita modelo com respostas', r.status === 200 && r.corpo?.checklist_modelo?.items?.length === 2, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('item respondido mantém o id', sql(`select descricao_item from item_checklist_modelos where id=${itemPneu?.id}`) === 'Pneus e estepe', JSON.stringify(modelo?.items));
confere('item sem resposta removido sai do banco', sql(`select count(*) from item_checklist_modelos where id=${itemFarol?.id}`) === '0');
const extintor = (r.corpo?.checklist_modelo?.items ?? []).find(x => x.descricao_item === 'Extintor')?.id;
r = await chamar('PUT', `/checklist/modelos/${modelo?.id}`, { token: admin, corpo: { checklist_modelo: { nome: modelo?.nome, items: [
    { id: extintor, ordem: 1, descricao_item: 'Extintor', tipo_resposta: 'SIM_NAO' }] } } });
confere('item respondido removido fica cancelado e some da resposta', r.status === 200
    && sql(`select situacao_registro from item_checklist_modelos where id=${itemPneu?.id}`) === 'CANCELADO'
    && !(r.corpo?.checklist_modelo?.items ?? []).some(x => x.id === itemPneu?.id), `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('resposta antiga preservada', sql(`select count(*) from resposta_item_checklists where checklist_realizado_id=${realizado}`) === '1');

console.log('Financeiro');
const agora = new Date();
r = await chamar('GET', `/financeiro?ano=${agora.getFullYear()}&mes=${agora.getMonth() + 1}`, { token: admin });
confere('resumo financeiro responde', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);

console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
