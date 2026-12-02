import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const MASTER = `Token ${process.env.TOKEN_MESTRE}`;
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
async function entrar(u, e, s) {
    const r = await fetch(`${API}/token`, { headers: { Authorization: 'Basic ' + Buffer.from(`${u}@${e}:${s}`).toString('base64') } });
    const corpo = await r.json().catch(() => null);
    return { status: r.status, token: corpo?.usuario?.auth_token ? 'Token ' + corpo.usuario.auth_token : null };
}
const login = async (u, e, s) => (await entrar(u, e, s)).token;
const negado = (r) => r.status === 401 || r.status === 403;
function criarUsuario(loginUsuario, { admin = false, perfil = 'null', senha = null } = {}) {
    sql(`delete from usuarios where login='${loginUsuario}' and empresa_id=${empresaId}`);
    return sql(`insert into usuarios (id, login, senha, nome, ativo, admin, administrador_narota, empresa_id, perfil_id, cpf, email, created_at, updated_at)
        select (select greatest(max(id), 100000) + 1 from usuarios), '${loginUsuario}', ${senha ? `'${senha}'` : 'u.senha'}, 'Usuário ${loginUsuario}', true, ${admin}, false,
               u.empresa_id, ${perfil}, '52998224725', '${loginUsuario}@teste.local', now(), now()
          from usuarios u where u.login='testedocs' and u.empresa_id=${empresaId} returning id`);
}
const noGrupo = (grupoId, usuarioId) => sql(`insert into grupos_usuarios (id, grupo_id, usuario_id, created_at, updated_at)
    values ((select greatest(coalesce(max(id), 0), 100000) + 1 from grupos_usuarios), ${grupoId}, ${usuarioId}, now(), now())`);
function criarPerfil(descricao, permissoes, roleBase = 'APP_USER') {
    const id = sql(`insert into perfils (descricao, empresa_id, created_at, updated_at, role_base)
        values ('${descricao}', ${empresaId}, now(), now(), '${roleBase}') returning id`);
    sql(`insert into perfil_permissoes (perfil_id, permissao_id, created_at, updated_at)
        select ${id}, id, now(), now() from permissoes where nome in (${permissoes.map(p => `'${p}'`).join(',')})`);
    return id;
}

const cabecalhosLogin = [];
const emissor = createServer((req, res) => {
    req.on('data', () => {});
    req.on('end', () => {
        if (req.url.split('?')[0].endsWith('/Login/Autenticar')) {
            cabecalhosLogin.push(req.headers['x-chave-api']);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ token: 'falso' }));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ naoEncerrados: { cStat: 111, resposta: '[]' } }));
    });
});
await new Promise(resolve => emissor.listen(3998, '127.0.0.1', resolve));

const empresaId = sql(`select id from empresas where login='testedocs'`);
const outraId = sql(`select id from empresas where login='outraemp'`);
const admin = await login('testedocs', 'testedocs', 'testedocs@123');
const outra = await login('outraemp', 'outraemp', 'outraemp@123');

console.log('Registros de outra empresa');
const veiculo = sql(`select id from veiculos where empresa_id=${empresaId} order by id limit 1`);
let r = await chamar('DELETE', `/frota/veiculos/${veiculo}`, { token: outra });
confere('outra empresa não exclui o veículo', r.status === 404 && sql(`select count(*) from veiculos where id=${veiculo}`) === '1', `${r.status}`);
r = await chamar('POST', '/ocorrencias', { token: admin, corpo: { ocorrencia: { codigo: 'SEG1', descricao: 'Ocorrência da parte 2' } } });
const ocorrencia = r.corpo?.ocorrencia?.id ?? sql(`select id from ocorrencias where empresa_id=${empresaId} and codigo='SEG1' order by id desc limit 1`);
r = await chamar('PUT', `/ocorrencias/${ocorrencia}/bloquear`, { token: outra });
confere('outra empresa não bloqueia a ocorrência', r.status === 404, `${r.status} ${texto(r)?.slice(0, 120)}`);
r = await chamar('PUT', `/ocorrencias/${ocorrencia}`, { token: outra, corpo: { ocorrencia: { codigo: 'SEG1', descricao: 'Alterada por outra empresa' } } });
confere('outra empresa não altera a ocorrência', r.status === 404
    && sql(`select descricao from ocorrencias where id=${ocorrencia}`) === 'Ocorrência da parte 2', `${r.status}`);
r = await chamar('PUT', `/ocorrencias/${ocorrencia}/bloquear`, { token: admin });
confere('a própria empresa bloqueia a ocorrência', r.status === 200, `${r.status} ${texto(r)?.slice(0, 120)}`);
r = await chamar('POST', '/tipos_romaneios', { token: admin, corpo: { tipos_romaneio: { descricao: 'Tipo da parte 2' } } });
const tipo = r.corpo?.tipos_romaneio?.id ?? r.corpo?.tipo_romaneio?.id ?? sql(`select id from tipos_romaneios where empresa_id=${empresaId} and descricao='Tipo da parte 2' order by id desc limit 1`);
r = await chamar('DELETE', `/tipos_romaneios/${tipo}`, { token: outra });
confere('outra empresa não exclui o tipo de romaneio', r.status === 404 && sql(`select count(*) from tipos_romaneios where id=${tipo}`) === '1', `${r.status}`);
r = await chamar('DELETE', `/tipos_romaneios/${tipo}`, { token: admin });
confere('a própria empresa exclui o tipo de romaneio', r.status < 300 && sql(`select count(*) from tipos_romaneios where id=${tipo}`) === '0', `${r.status} ${texto(r)?.slice(0, 120)}`);
const perfilAdmin = sql(`select id from perfils where empresa_id=${empresaId} and role_base='ADMIN_USER' order by id limit 1`);
r = await chamar('GET', `/perfis/${perfilAdmin}/permissoes`, { token: outra });
confere('outra empresa não lê as permissões do perfil', r.status === 404, `${r.status}`);
const permissoesAntes = sql(`select count(*) from perfil_permissoes where perfil_id=${perfilAdmin}`);
const naroAdmin = sql(`select id from permissoes order by id limit 1`);
r = await chamar('DELETE', `/perfis/${perfilAdmin}/permissoes/${naroAdmin}`, { token: outra });
confere('outra empresa não remove permissão do perfil', r.status === 404 && sql(`select count(*) from perfil_permissoes where perfil_id=${perfilAdmin}`) === permissoesAntes, `${r.status}`);
r = await chamar('POST', '/grupos', { token: admin, corpo: { descricao: `Grupo parte 2 ${Date.now()}` } });
const grupo = r.corpo?.id ?? sql(`select id from grupos where empresa_id=${empresaId} order by id desc limit 1`);
const motoristaId = sql(`select id from usuarios where login='motorista' and empresa_id=${empresaId}`);
noGrupo(grupo, motoristaId);
r = await chamar('GET', `/grupos/${grupo}`, { token: outra });
confere('outra empresa não lê o grupo com os usuários', r.status === 404, `${r.status}`);
r = await chamar('DELETE', `/grupos/${grupo}/usuario/${motoristaId}`, { token: outra });
confere('outra empresa não tira usuário do grupo', r.status === 404 && sql(`select count(*) from grupos_usuarios where grupo_id=${grupo}`) === '1', `${r.status}`);
sql(`delete from grupos_usuarios where grupo_id=${grupo}`);

console.log('Quem pode conceder acesso');
const perfilGestor = criarPerfil('Gerir usuários', ['CRIAR_USUARIO', 'EDITAR_USUARIO', 'LISTAR_USUARIOS']);
const perfilListar = criarPerfil('Só listar usuários', ['LISTAR_USUARIOS']);
const gestorId = criarUsuario('gestor', { perfil: perfilGestor });
const gestor = await login('gestor', 'testedocs', 'testedocs@123');
sql(`delete from usuarios where login in ('criado1','criado2','criado3') and empresa_id=${empresaId}`);
r = await chamar('POST', '/usuarios', { token: gestor, corpo: { usuario: { login: 'criado1', senha: 'criado@123', nome: 'Criado 1', admin: true } } });
confere('quem não é administrador cria usuário, mas sem admin', r.status === 201 && sql(`select coalesce(admin, false) from usuarios where login='criado1' and empresa_id=${empresaId}`) === 'f',
    `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('POST', '/usuarios', { token: gestor, corpo: { usuario: { login: 'criado2', senha: 'criado@123', nome: 'Criado 2', perfil_id: Number(perfilAdmin) } } });
confere('quem não é administrador não atribui o perfil de administrador', r.status === 422 && texto(r).includes('permissões que você também tem'), `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('POST', '/usuarios', { token: gestor, corpo: { usuario: { login: 'criado3', senha: 'criado@123', nome: 'Criado 3', perfil_id: Number(perfilListar) } } });
confere('perfil com permissões que ele também tem é aceito', r.status === 201 && sql(`select perfil_id from usuarios where login='criado3' and empresa_id=${empresaId}`) === perfilListar,
    `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('PUT', `/usuarios/${gestorId}`, { token: gestor, corpo: { usuario: { login: 'gestor', nome: 'Gestor', admin: true } } });
confere('não se promove a administrador', sql(`select coalesce(admin, false) from usuarios where id=${gestorId}`) === 'f', `${r.status} ${texto(r)?.slice(0, 160)}`);
const adminId = sql(`select id from usuarios where login='testedocs' and empresa_id=${empresaId}`);
r = await chamar('PUT', `/usuarios/${adminId}`, { token: gestor, corpo: { usuario: { login: 'testedocs', nome: 'Trocado', senha: 'invasor@123' } } });
confere('não altera um administrador', r.status === 403 && sql(`select nome from usuarios where id=${adminId}`) !== 'Trocado', `${r.status} ${texto(r)?.slice(0, 160)}`);

console.log('Id no corpo do cadastro');
sql(`delete from configuracaos where empresa_id=${empresaId}`);
let configOutra = sql(`select id from configuracaos where empresa_id=${outraId} order by id limit 1`);
if (!configOutra) {
    await chamar('POST', '/configuracaos', { token: outra, corpo: { configuracao: { confirmar_entrega_sem_ressalva: 'N', gerar_codigos_automaticamente: 'N' } } });
    configOutra = sql(`select id from configuracaos where empresa_id=${outraId} order by id limit 1`);
}
r = await chamar('POST', '/configuracaos', { token: admin, corpo: { configuracao: { id: Number(configOutra), confirmar_entrega_sem_ressalva: 'N', gerar_codigos_automaticamente: 'N' } } });
confere('configuração com id de outra empresa cria a própria e não toma a da outra', r.status === 201
    && sql(`select empresa_id from configuracaos where id=${configOutra}`) === outraId
    && sql(`select count(*) from configuracaos where empresa_id=${empresaId}`) === '1', `${r.status} ${texto(r)?.slice(0, 160)}`);
const nomeOutra = sql(`select nome from empresas where id=${outraId}`);
const novoLogin = `invasora${Date.now()}`;
r = await chamar('POST', '/empresas', { token: MASTER, corpo: { empresa: { id: Number(outraId), nome: 'Empresa invasora', login: novoLogin, email: `${novoLogin}@teste.local`, cnpj: '11444777000242' } } });
confere('empresa com id de outra cria uma nova e não sobrescreve', r.status === 201 && r.corpo?.empresa?.id !== Number(outraId)
    && sql(`select nome from empresas where id=${outraId}`) === nomeOutra, `${r.status} ${texto(r)?.slice(0, 160)}`);

console.log('Rodobank e cidades');
sql(`update empresas set ciot_habilitado = true where id=${empresaId}`);
r = await chamar('PUT', '/configuracaos/rodobank', { token: admin, corpo: { ambiente: 'HOMOLOGACAO', habilitada: true } });
confere('sem credenciais próprias não habilita (não herda as globais)', r.status === 422 && texto(r).includes('token e autenticação'), `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('PUT', '/configuracaos/rodobank', { token: admin, corpo: { ambiente: 'HOMOLOGACAO', habilitada: true, token: 'token-proprio', auth: 'auth-propria' } });
confere('com credenciais próprias salva', r.status === 200 && r.corpo?.token_configurado === true, `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('PUT', '/configuracaos/rodobank', { token: admin, corpo: { ambiente: 'CUSTOMIZADO', base_url: 'https://captura.exemplo.com/api', habilitada: true } });
confere('trocar a URL sem informar as credenciais de novo é recusado', r.status === 422 && texto(r).includes('trocar a URL'), `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('POST', '/cidades', { token: admin, corpo: { cidade: { nome: 'Cidade invasora', uf: 'CE', codigoMunicipio: '9999999' } } });
confere('administrador da empresa não cria cidade no catálogo global', r.status === 403, `${r.status}`);

console.log('Rotas, redespacho e grupos');
const motorista2Id = criarUsuario('motorista2');
const motorista2 = await login('motorista2', 'testedocs', 'testedocs@123');
const rotaMotorista = sql(`select r.id from rotas r where r.empresa_id=${empresaId} and r.situacao_registro <> 'CANCELADO' and exists (select 1 from romaneios m where m.rota_id=r.id) order by r.id limit 1`);
sql(`update rotas set usuario_id=${motoristaId} where id=${rotaMotorista}`);
r = await chamar('POST', '/api/redespacho', { token: motorista2, corpo: { rotaOriginalId: Number(rotaMotorista), motoristaDestinoId: Number(motorista2Id), placaVeiculo: 'ABC1D23',
    dataInicio: '2026-12-02T10:00:00-03:00', romaneiosSelecionadosIds: [] } });
confere('motorista não redespacha a rota de outro', r.status === 404, `${r.status} ${texto(r)?.slice(0, 160)}`);
const perfilAdminCompleto = sql(`select id from perfils where empresa_id=${empresaId} and role_base='ADMIN_USER' order by id limit 1`);
const supervisorId = criarUsuario('supervisor', { admin: true, perfil: perfilAdminCompleto });
r = await chamar('POST', '/grupos', { token: admin, corpo: { descricao: `Grupo supervisor ${Date.now()}` } });
const grupoSupervisor = r.corpo?.id ?? sql(`select id from grupos where empresa_id=${empresaId} order by id desc limit 1`);
noGrupo(grupoSupervisor, supervisorId);
const supervisor = await login('supervisor', 'testedocs', 'testedocs@123');
r = await chamar('GET', `/rotas/${rotaMotorista}`, { token: supervisor });
confere('quem está em grupo não abre por id a rota de motorista fora do grupo', r.status === 404, `${r.status}`);
noGrupo(grupoSupervisor, motoristaId);
r = await chamar('GET', `/rotas/${rotaMotorista}`, { token: supervisor });
confere('com o motorista no grupo a rota abre', r.status === 200, `${r.status}`);
r = await chamar('GET', `/rotas/${rotaMotorista}`, { token: admin });
confere('administrador sem grupo continua abrindo a rota', r.status === 200, `${r.status}`);
sql(`delete from grupos_usuarios where grupo_id=${grupoSupervisor}`);

console.log('Fotos');
const romaneioMotorista = sql(`select id from romaneios where rota_id=${rotaMotorista} order by id limit 1`);
const motorista = await login('motorista', 'testedocs', 'testedocs@123');
r = await chamar('POST', '/fotos', { token: motorista, corpo: { foto: { id: `externa-${Date.now()}`, url: 'https://exemplo.com/comprovante.jpg', romaneio_id: Number(romaneioMotorista) } } });
confere('foto com URL de fora do armazenamento é recusada', r.status === 422, `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('POST', '/fotos', { token: motorista, corpo: { foto: { id: `outra-${Date.now()}`, romaneio_id: Number(romaneioMotorista),
    url: 'https://firebasestorage.googleapis.com/v0/b/narotaapp-3d33f.appspot.com/o/images%2F2026%2Foutraemp%2Fx%2F1%2Fa?alt=media' } } });
confere('foto na pasta de outra empresa é recusada', r.status === 422, `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('POST', '/fotos', { token: motorista, corpo: { foto: { id: `propria-${Date.now()}`, romaneio_id: Number(romaneioMotorista),
    url: 'https://firebasestorage.googleapis.com/v0/b/narotaapp-3d33f.appspot.com/o/images%2F2026%2Ftestedocs%2Fmotorista%2F1%2Fa?alt=media' } } });
confere('foto na pasta da própria empresa é aceita', r.status === 201 || r.status === 200, `${r.status} ${texto(r)?.slice(0, 160)}`);

console.log('Login');
criarUsuario('bloqueio');
for (let i = 0; i < 5; i++)
    await entrar('bloqueio', 'testedocs', 'senha-errada');
let tentativa = await entrar('bloqueio', 'testedocs', 'testedocs@123');
confere('depois de 5 senhas erradas o login fica bloqueado, mesmo com a senha certa', tentativa.status === 429, `${tentativa.status}`);
criarUsuario('legado', { senha: 'senhaantiga1' });
tentativa = await entrar('legado', 'testedocs', 'senhaantiga1');
const hash = sql(`select senha from usuarios where login='legado' and empresa_id=${empresaId}`);
confere('senha antiga em texto puro entra e passa a ser guardada com hash', tentativa.status === 200 && hash.startsWith('$2'), `${tentativa.status} ${hash.slice(0, 4)}`);
tentativa = await entrar('legado', 'testedocs', hash);
confere('o hash da senha não serve como senha', tentativa.status === 401, `${tentativa.status}`);

console.log('Sessões');
r = await chamar('GET', '/usuarios', { token: motorista2 });
confere('sessão do motorista funciona antes da troca de senha', r.status === 200, `${r.status}`);
const outroUsuario = r.corpo?.usuarios?.find(u => u.login === 'bloqueio');
const proprio = r.corpo?.usuarios?.find(u => u.login === 'motorista2');
confere('motorista não vê CPF e e-mail dos outros usuários', outroUsuario && outroUsuario.cpf === null && outroUsuario.email === null, JSON.stringify(outroUsuario));
confere('motorista vê os próprios dados', proprio?.email === 'motorista2@teste.local', JSON.stringify(proprio));
r = await chamar('GET', '/usuarios', { token: admin });
confere('administrador continua vendo CPF e e-mail', r.corpo?.usuarios?.find(u => u.login === 'bloqueio')?.email === 'bloqueio@teste.local');
r = await chamar('PUT', `/usuarios/${motorista2Id}`, { token: admin, corpo: { usuario: { login: 'motorista2', nome: 'Motorista 2', senha: 'novasenha@123', ativo: true } } });
confere('administrador troca a senha do motorista', r.status === 200, `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('GET', '/usuarios', { token: motorista2 });
confere('a sessão antiga do motorista deixa de valer', negado(r), `${r.status}`);
confere('a nova senha entra', !!(await login('motorista2', 'testedocs', 'novasenha@123')));
const perfilEmitir = sql(`select id from perfils where empresa_id=${empresaId} and descricao='Só emitir CT-e' order by id desc limit 1`);
const soEmitir = await login('soemitir', 'testedocs', 'testedocs@123');
r = await chamar('GET', '/frota/veiculos/opcoes', { token: soEmitir });
confere('sessão do perfil só emitir funciona', r.status === 200, `${r.status}`);
const visualizar = sql(`select id from permissoes where nome='VISUALIZAR_DOCUMENTOS'`);
r = await chamar('POST', `/perfis/${perfilEmitir}/permissoes`, { token: admin, corpo: [{ id: Number(visualizar) }] });
confere('administrador muda as permissões do perfil', r.status < 300, `${r.status} ${texto(r)?.slice(0, 160)}`);
r = await chamar('GET', '/frota/veiculos/opcoes', { token: soEmitir });
confere('quem usa o perfil precisa entrar de novo para ter as permissões novas', negado(r), `${r.status}`);
r = await chamar('GET', '/frota/veiculos/opcoes', { token: admin });
confere('a sessão de quem mudou as permissões continua', r.status === 200, `${r.status}`);

console.log('Dados sensíveis');
r = await chamar('GET', '/emissor/emitentes', { token: admin });
const emitentes = Array.isArray(r.corpo) ? r.corpo : (r.corpo?.emitentes ?? r.corpo?.itens ?? [r.corpo]);
confere('emitente não devolve o identificador do emissor', r.status === 200 && !texto(r).includes('empresaEmissorId') && emitentes.some(e => e?.cadastradoNoEmissor === true),
    `${r.status} ${texto(r)?.slice(0, 200)}`);
const emitenteId = sql(`select id from empresas_emitentes where empresa_id=${empresaId} and ativo order by id limit 1`);
const tenantOriginal = sql(`select empresa_emissor_id from empresas_emitentes where id=${emitenteId}`);
sql(`update empresas_emitentes set empresa_emissor_id = gen_random_uuid() where id=${emitenteId}`);
await chamar('GET', '/emissor/mdfe/consulta-nao-encerrados', { token: admin });
sql(`update empresas_emitentes set empresa_emissor_id = '${tenantOriginal}' where id=${emitenteId}`);
confere('o login no emissor envia a chave de acesso', cabecalhosLogin.includes('chave-do-emissor-da-api-de-teste'), JSON.stringify(cabecalhosLogin));
r = await chamar('PUT', '/configuracaos/smtp-config', { token: admin, corpo: { smtpHost: 'smtp.teste', smtpPort: 587, smtpUser: 'usuario', smtpPassword: 'senha-smtp', smtpTls: true, smtpSsl: false } });
confere('a senha SMTP não é gravada', r.status === 204 && sql(`select coalesce(smtp_password, '') from configuracaos where empresa_id=${empresaId}`) === ''
    && sql(`select smtp_host from configuracaos where empresa_id=${empresaId}`) === 'smtp.teste', `${r.status} ${texto(r)?.slice(0, 160)}`);
const perfilVerCiot = criarPerfil('Só ver CIOT', ['VISUALIZAR_CIOT']);
const verCiotId = criarUsuario('verciot', { perfil: perfilVerCiot });
sql(`do $$ declare c text; begin select string_agg(quote_ident(column_name), ',') into c from information_schema.columns where table_name = 'rotas' and column_name not in ('id', 'codigo');
    execute format('insert into rotas (id, codigo, %s) select (select greatest(max(id), 100000) + 1 from rotas), codigo || ''-C'', %s from rotas where id = %s', c, c, ${rotaMotorista}); end $$`);
const rotaCiot = sql(`select max(id) from rotas`);
sql(`update rotas set usuario_id=${verCiotId} where id=${rotaCiot}`);
const dados = JSON.stringify({ tipo_viagem: 1, pagamentos: [{ payment_type: 1, bank_code: '001', agency: '1234', account_number: '98765-4', cpf_cnpj_owner: '52998224725', chave_pix: 'pix@teste.local', valor_parcela: 100 }] });
sql(`insert into ciots (rota_id, empresa_id, status, dados_solicitacao, tentativas, created_at, updated_at) values (${rotaCiot}, ${empresaId}, 'ERRO', '${dados}', 1, now(), now())`);
const verCiot = await login('verciot', 'testedocs', 'testedocs@123');
r = await chamar('GET', `/rotas/${rotaCiot}/ciot`, { token: verCiot });
confere('quem só visualiza o CIOT não recebe conta e Pix', r.status === 200 && !texto(r).includes('98765-4') && !texto(r).includes('pix@teste.local') && texto(r).includes('valor_parcela'),
    `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('GET', `/rotas/${rotaCiot}/ciot`, { token: admin });
confere('quem pode emitir recebe os dados para reemitir', r.status === 200 && texto(r).includes('98765-4'), `${r.status} ${texto(r)?.slice(0, 200)}`);

emissor.close();
console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
