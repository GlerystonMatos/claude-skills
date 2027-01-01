import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CENTRAL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = join(CENTRAL, 'skills');
const temporaria = mkdtempSync(join(tmpdir(), 'claude-skills-testes-'));
const resultados = [];

function rodar(comando, argumentos, opcoes = {}) {
    const resultado = spawnSync(comando, argumentos, { encoding: 'utf8', ...opcoes });
    return { codigo: resultado.status, saida: `${resultado.stdout ?? ''}${resultado.stderr ?? ''}` };
}

function node(script, argumentos, opcoes) {
    return rodar(process.execPath, [script, ...argumentos], opcoes);
}

function git(pasta, ...argumentos) {
    return rodar('git', ['-C', pasta, '-c', 'user.name=teste', '-c', 'user.email=teste@teste', '-c', 'core.autocrlf=false', ...argumentos]);
}

function novoRepositorio(nome, origem) {
    const pasta = join(temporaria, nome);
    mkdirSync(pasta, { recursive: true });
    git(pasta, 'init', '-q');
    if (origem) git(pasta, 'remote', 'add', 'origin', origem);
    return pasta;
}

function teste(nome, corpo) {
    try {
        corpo();
        resultados.push({ nome, ok: true });
    } catch (erro) {
        resultados.push({ nome, ok: false, detalhe: erro.message });
    }
}

function esperar(condicao, mensagem) {
    if (!condicao) throw new Error(mensagem);
}

teste('configuracao.mjs: base + projeto, sem configuração e sem remote', () => {
    const script = join(CENTRAL, 'scripts', 'configuracao.mjs');
    const iris = novoRepositorio('cfg-iris', 'git@github.com:x/iris.git');
    const comBase = node(script, ['api-teste'], { cwd: iris });
    esperar(comBase.codigo === 0, `código ${comBase.codigo}`);
    esperar(comBase.saida.includes('===== base: projetos/argos/padrao/api-teste.md'), 'não mostrou a base');
    esperar(comBase.saida.includes('===== projeto: projetos/iris/api-teste.md'), 'não mostrou o projeto');
    const semConfiguracao = node(script, ['api-teste'], { cwd: novoRepositorio('cfg-nenhum', 'https://x/nao-existe-xyz.git') });
    esperar(semConfiguracao.codigo === 3 && semConfiguracao.saida.includes('SEM CONFIGURACAO'), 'sem configuração deveria sair com 3');
    const semRemoto = node(script, ['api-teste'], { cwd: novoRepositorio('sem-remoto-xyz') });
    esperar(semRemoto.saida.includes('repositorio: sem-remoto-xyz'), 'sem remote deveria usar o nome da pasta');
});

teste('configuracao.mjs: cópia de trabalho SVN usa o nome da raiz do repositório', () => {
    const tortoise = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'TortoiseSVN', 'bin');
    // TortoiseSVN primeiro: o svn do PATH pode ser antigo demais para o repositório criado pelo svnadmin novo.
    const binario = (nome) => [join(tortoise, `${nome}.exe`), nome].find((exe) => rodar(exe, ['--version', '--quiet']).codigo === 0);
    const svnadmin = binario('svnadmin');
    const svn = binario('svn');
    if (!svnadmin || !svn) return; // máquina sem SVN: nada a testar
    const repositorio = join(temporaria, 'svn-repo', 'repo-svn-xyz');
    mkdirSync(dirname(repositorio), { recursive: true });
    esperar(rodar(svnadmin, ['create', repositorio]).codigo === 0, 'svnadmin create falhou');
    const copia = join(temporaria, 'copia-svn');
    const url = `file:///${repositorio.replace(/\\/g, '/').replace(/^\//, '')}`;
    esperar(rodar(svn, ['checkout', '-q', url, copia]).codigo === 0, 'svn checkout falhou');
    const saida = node(join(CENTRAL, 'scripts', 'configuracao.mjs'), ['api-teste'], { cwd: copia });
    esperar(saida.saida.includes('repositorio: repo-svn-xyz'), `não usou o nome do repositório SVN: ${saida.saida}`);
});

teste('atualizar-acbr: detecta as personalizações e reaplica sobre o oficial novo', () => {
    const pasta = join(temporaria, 'acbr');
    const escrever = (raiz, arquivos) => {
        for (const [nome, conteudo] of Object.entries(arquivos)) {
            mkdirSync(dirname(join(raiz, nome)), { recursive: true });
            writeFileSync(join(raiz, nome), conteudo);
        }
    };
    const linhas = (...itens) => `${itens.join('\r\n')}\r\n`;
    // oficial na revisão da última sincronização
    escrever(join(pasta, 'base'), {
        'igual.pas': linhas('a'),
        'sem-mudanca-no-oficial.pas': linhas('a', 'b', 'c'),
        'mescla.pas': linhas('1', '2', '3', '4', '5', '6', '7', '8'),
        'incorporado.pas': linhas('x'),
        'conflito.pas': linhas('p', 'q', 'r'),
        'bin/removido.txt': 'lixo',
    });
    // empresa = base + personalizações (com LF, como vem do svn:eol-style de outra máquina)
    escrever(join(pasta, 'tel'), {
        'igual.pas': 'a\n',
        'sem-mudanca-no-oficial.pas': linhas('a', 'B empresa', 'c'),
        'mescla.pas': 'EMPRESA\n2\n3\n4\n5\n6\n7\n8\n',
        'incorporado.pas': linhas('x corrigido'),
        'conflito.pas': linhas('p', 'q empresa', 'r'),
        'novo-da-empresa.pas': 'meu',
    });
    const scripts = join(SKILLS, 'atualizar-acbr', 'scripts');
    const saida = join(pasta, 'personalizacoes');
    const deteccao = node(join(scripts, 'personalizacoes.mjs'), ['--oficial', join(pasta, 'base'), '--tel', join(pasta, 'tel'), '--saida', saida]);
    esperar(deteccao.codigo === 0, deteccao.saida);
    const tipos = Object.fromEntries(JSON.parse(readFileSync(join(saida, 'personalizacoes.json'), 'utf8')).map((item) => [item.arquivo, item.tipo]));
    esperar(!tipos['igual.pas'], 'diferença só de CRLF não é personalização');
    esperar(tipos['novo-da-empresa.pas'] === 'so-empresa' && tipos['bin/removido.txt'] === 'removido-na-empresa', JSON.stringify(tipos));
    // a pasta da empresa recebe o oficial novo (o espelhamento) e as personalizações voltam
    rmSync(join(pasta, 'tel'), { recursive: true });
    escrever(join(pasta, 'tel'), {
        'igual.pas': linhas('a'),
        'sem-mudanca-no-oficial.pas': linhas('a', 'b', 'c'),
        'mescla.pas': linhas('1', '2', '3', '4', '5', '6', '7', 'OFICIAL'),
        'incorporado.pas': linhas('x corrigido'),
        'conflito.pas': linhas('p', 'q oficial', 'r'),
        'bin/removido.txt': 'lixo',
    });
    mkdirSync(join(pasta, 'tel', 'bin', 'Debug', 'vazia'), { recursive: true }); // pasta do oficial sem arquivos
    const reaplicacao = node(join(scripts, 'reaplicar.mjs'), ['--tel', join(pasta, 'tel'), '--personalizacoes', saida]);
    esperar(reaplicacao.codigo === 1, `deveria sair com 1 pelo conflito: ${reaplicacao.saida}`);
    const situacoes = Object.fromEntries(JSON.parse(readFileSync(join(saida, 'reaplicacao.json'), 'utf8')).map((item) => [item.arquivo, item.situacao]));
    esperar(situacoes['sem-mudanca-no-oficial.pas'] === 'aplicado', JSON.stringify(situacoes));
    esperar(situacoes['mescla.pas'] === 'mesclado', JSON.stringify(situacoes));
    esperar(situacoes['incorporado.pas'] === 'incorporado-pelo-oficial', JSON.stringify(situacoes));
    esperar(situacoes['conflito.pas'].startsWith('conflito'), JSON.stringify(situacoes));
    esperar(situacoes['novo-da-empresa.pas'] === 'restaurado' && situacoes['bin/removido.txt'] === 'removido-de-novo', JSON.stringify(situacoes));
    const mesclado = readFileSync(join(pasta, 'tel', 'mescla.pas'), 'latin1');
    esperar(mesclado === linhas('EMPRESA', '2', '3', '4', '5', '6', '7', 'OFICIAL'), `merge errado ou sem CRLF: ${JSON.stringify(mesclado)}`);
    esperar(!existsSync(join(pasta, 'tel', 'bin')), 'a pasta do arquivo removido deveria ter sido apagada');
});

teste('api-teste/usuario-teste.mjs: modelos argos e iris, reaproveitamento e hash', () => {
    const script = join(SKILLS, 'api-teste', 'scripts', 'usuario-teste.mjs');
    for (const modelo of ['argos', 'iris']) {
        const pasta = join(temporaria, `usuario-${modelo}`);
        mkdirSync(join(pasta, 'dados'), { recursive: true });
        writeFileSync(join(pasta, 'dados', 'AppUsuarios.json'), '﻿{"usuarios":[{"login":"outro"}]}');
        const primeira = node(script, ['preparar', pasta, '--dados', join(pasta, 'dados'), '--modelo', modelo]);
        esperar(primeira.codigo === 0, `${modelo}: ${primeira.saida}`);
        const usuarios = JSON.parse(readFileSync(join(pasta, 'dados', 'AppUsuarios.json'), 'utf8')).usuarios;
        const criado = usuarios.find((u) => u.login === 'teste-validacao');
        esperar(usuarios.length === 2 && criado, `${modelo}: usuário não criado`);
        esperar(/^pbkdf2-sha256\$600000\$[A-Za-z0-9+/=]{24}\$[A-Za-z0-9+/=]{44}$/.test(criado.hashSenha), `${modelo}: hash fora do formato`);
        esperar(modelo === 'argos' ? criado.colaborador?.sigla === 'TST' : criado.tipo === 'Interno' && criado.ativo === true, `${modelo}: campos do modelo`);
        const segunda = node(script, ['preparar', pasta, '--dados', join(pasta, 'dados'), '--modelo', modelo]);
        esperar(segunda.saida.includes('já existe'), `${modelo}: deveria reaproveitar`);
    }
    esperar(node(script, ['preparar', temporaria, '--dados', temporaria, '--modelo', 'outro']).codigo !== 0, 'modelo inválido deveria falhar');
});

teste('api-teste/copiar-postgres.mjs: travas antes de tocar no banco', () => {
    const script = join(SKILLS, 'api-teste', 'scripts', 'copiar-postgres.mjs');
    const semTeste = node(script, ['--origem', 'a', '--destino', 'producao']);
    esperar(semTeste.codigo === 1 && semTeste.saida.includes('precisa ter "teste"'), 'destino sem "teste" deveria ser recusado');
    const mesmo = node(script, ['--origem', 'a_teste', '--destino', 'a_teste']);
    esperar(mesmo.codigo === 1 && mesmo.saida.includes('não pode ser o de origem'), 'origem igual ao destino deveria ser recusada');
    esperar(node(script, []).codigo === 1, 'sem argumentos deveria mostrar o uso');
});

teste('validar-rebase/linhas-perdidas.mjs: acha a linha do commit de fora removida pelo local', () => {
    const pasta = novoRepositorio('rebase');
    writeFileSync(join(pasta, 'x.txt'), 'a\nb\n');
    git(pasta, 'add', '.');
    git(pasta, 'commit', '-qm', 'base');
    writeFileSync(join(pasta, 'x.txt'), 'a\nb\nnova1\nnova2\n');
    git(pasta, 'commit', '-qam', 'fora');
    writeFileSync(join(pasta, 'x.txt'), 'a\nb\nnova1\nlocal\n');
    git(pasta, 'commit', '-qam', 'local');
    const saida = node(join(SKILLS, 'validar-rebase', 'scripts', 'linhas-perdidas.mjs'), ['HEAD~1', 'HEAD~2', 'HEAD'], { cwd: pasta }).saida;
    esperar(saida.includes('- nova2') && saida.includes('1 linha(s) para explicar') && !saida.includes('- nova1'), saida);
});

teste('sincronizar-gitconfig: estados, CRLF e trocas nos dois sentidos', () => {
    const script = join(SKILLS, 'sincronizar-gitconfig', 'scripts', 'sincronizar-gitconfig.mjs');
    const casa = join(temporaria, 'casa');
    mkdirSync(casa);
    const repo = novoRepositorio('gitconfig');
    git(repo, 'commit', '-q', '--allow-empty', '-m', 'inicio');
    const env = { ...process.env, USERPROFILE: casa, HOME: casa };
    const sync = (...argumentos) => node(script, [...argumentos, '--repo', repo], { env });
    const estado = () => sync('estado').saida.match(/estado: (\S+)/)?.[1];
    const local = join(casa, '.gitconfig');
    writeFileSync(local, '[alias]\n\tst = status\n');
    esperar(estado() === 'primeira-vez', 'esperava primeira-vez');
    sync('para-repositorio');
    git(repo, 'add', '.gitconfig');
    git(repo, 'commit', '-qm', 'a');
    sync('marcar');
    esperar(estado() === 'igual', 'esperava igual');
    writeFileSync(local, '[alias]\r\n\tst = status\r\n');
    esperar(estado() === 'igual', 'CRLF não deveria contar como mudança');
    writeFileSync(local, '[alias]\n\tst = status\n\tco = checkout\n');
    esperar(estado() === 'maquina-mais-nova', 'esperava maquina-mais-nova');
    writeFileSync(local, '[alias]\n\tst = status\n');
    writeFileSync(join(repo, '.gitconfig'), '[alias]\n\tst = status\n\tlg = log\n');
    esperar(estado() === 'repositorio-mais-novo', 'esperava repositorio-mais-novo');
    sync('para-maquina');
    esperar(readFileSync(local, 'utf8').includes('lg = log') && existsSync(`${local}.antes-da-sincronizacao`), 'para-maquina não atualizou');
    esperar(estado() === 'igual', 'esperava igual depois de para-maquina');
    writeFileSync(join(repo, '.gitconfig'), '[alias]\n\tst = status\n\tlg = log\n\tbr = branch\n');
    writeFileSync(local, '[alias]\n\tst = status\n\tlg = log\n\tx = y\n');
    esperar(estado() === 'conflito', 'esperava conflito');
    esperar(sync('marcar').codigo !== 0, 'marcar com diferença deveria falhar');
});

teste('sintaxe: scripts Node e PowerShell', () => {
    for (const script of [join(SKILLS, 'medir-layout', 'scripts', 'medir-layout.js'), join(SKILLS, 'revisar-padroes', 'scripts', 'verificar-imports.mjs'),
        join(CENTRAL, 'projetos', 'dashboard-frt', 'api-teste', 'scripts', 'ambiente-teste.mjs')]) {
        const resultado = rodar(process.execPath, ['--check', script]);
        esperar(resultado.codigo === 0, `${script}: ${resultado.saida}`);
    }
    const powershell = [join(SKILLS, 'doc-sync', 'scripts', 'kb-tools.ps1'), join(CENTRAL, 'projetos', 'cargas', 'doc-sync', 'scripts', 'auditoria.ps1'),
        join(SKILLS, 'iniciar-dashboard-frt', 'scripts', 'instalar-alias.ps1'), join(SKILLS, 'iniciar-dashboard-frt', 'scripts', 'executar.ps1'),
        join(SKILLS, 'validar-xml-dfe', 'scripts', 'validar-xsd.ps1'), join(SKILLS, 'validar-xml-dfe', 'scripts', 'compilar-roundtrip.ps1'),
        join(SKILLS, 'limpar-disco', 'scripts', 'medir-disco.ps1'), join(SKILLS, 'limpar-disco', 'scripts', 'compactar-docker.ps1'),
        join(CENTRAL, 'instalar.ps1'), join(CENTRAL, 'verificar-projetos.ps1')];
    const lista = powershell.map((p) => `'${p.replaceAll("'", "''")}'`).join(',');
    const comando = `$total = 0; foreach ($p in @(${lista})) { $e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($p, [ref]$null, [ref]$e); if ($e.Count) { Write-Output "$p : $($e[0].Message)"; $total += $e.Count } }; exit $total`;
    const resultado = rodar('powershell', ['-NoProfile', '-Command', comando]);
    esperar(resultado.codigo === 0, resultado.saida.trim());
});

teste('revisar-padroes/verificar-imports.mjs: aponta pirâmide fora de ordem', () => {
    const certo = join(temporaria, 'certo.ts');
    const errado = join(temporaria, 'errado.ts');
    writeFileSync(certo, "import { a } from 'a';\nimport { bb } from 'bb';\n");
    writeFileSync(errado, "import { bb } from 'bb';\nimport { a } from 'a';\n");
    const script = join(SKILLS, 'revisar-padroes', 'scripts', 'verificar-imports.mjs');
    esperar(node(script, ['--verificar', certo]).codigo === 0, 'arquivo certo foi apontado');
    esperar(node(script, ['--verificar', errado]).codigo === 1, 'arquivo errado não foi apontado');
});

teste('revisar-padroes/verificar-codigo-morto.mjs: export usado só no próprio arquivo ou só em teste', () => {
    const src = join(temporaria, 'codigo-morto', 'src');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'util.ts'), 'export function usada(): number { return 1; }\nexport function soTeste(): number { return 2; }\n');
    writeFileSync(join(src, 'tela.ts'), "import { usada } from './util';\nexport const valor = usada();\nconsole.log(valor);\n");
    writeFileSync(join(src, 'util.test.ts'), "import { soTeste } from './util';\nsoTeste();\n");
    writeFileSync(join(src, 'tipos.ts'), 'export interface Espelho { chave: number }\n');
    const script = join(SKILLS, 'revisar-padroes', 'scripts', 'verificar-codigo-morto.mjs');
    const resultado = node(script, [src]);
    esperar(resultado.codigo === 1, 'export morto não falhou');
    esperar(/tela\.ts: valor \(exportado e usado só no próprio arquivo\)/.test(resultado.saida), `valor não foi apontado: ${resultado.saida}`);
    esperar(/aviso: .*soTeste/.test(resultado.saida), 'export usado só no teste não virou aviso');
    esperar(!/usada|Espelho/.test(resultado.saida), `apontou export em uso ou de tipos.ts: ${resultado.saida}`);
});

teste('revisar-padroes/verificar-botoes.mjs: botão sem ícone e IconButton sem aria-label', () => {
    const src = join(temporaria, 'botoes', 'src');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'Tela.tsx'), [
        'export function Tela(): null {',
        '    return (',
        '        <>',
        '            <Button onClick={() => {}}>Sem ícone</Button>',
        '            <Button',
        '                startIcon={<Icone />}',
        '                onClick={() => { if (a > b) fazer(); }}>Com ícone</Button>',
        '            <IconButton onClick={fechar}><Icone /></IconButton>',
        '            <IconButton aria-label="fechar" onClick={fechar}><Icone /></IconButton>',
        '            <Button {...props}>Repassado</Button>',
        '        </>',
        '    );',
        '}',
    ].join('\n'));
    const script = join(SKILLS, 'revisar-padroes', 'scripts', 'verificar-botoes.mjs');
    const resultado = node(script, [src]);
    esperar(resultado.codigo === 1, 'botões fora do padrão não falharam');
    esperar(/Tela\.tsx:4: <Button> sem ícone/.test(resultado.saida), `botão sem ícone não foi apontado: ${resultado.saida}`);
    esperar(/Tela\.tsx:8: <IconButton> sem aria-label/.test(resultado.saida), `IconButton sem aria-label não foi apontado: ${resultado.saida}`);
    esperar(resultado.saida.trim().split('\n').length === 2, `apontou botão correto ou repassado: ${resultado.saida}`);
});

teste('revisar-padroes/substituir.mjs: mantém CRLF e BOM e não altera nada se um trecho falhar', () => {
    const pasta = join(temporaria, 'substituir');
    mkdirSync(pasta, { recursive: true });
    const arquivo = join(pasta, 'Tela.tsx');
    const original = '﻿import a from \'a\';\r\nconst x = 1;\r\nconst y = 2;\r\n';
    writeFileSync(arquivo, original);
    const script = join(SKILLS, 'revisar-padroes', 'scripts', 'substituir.mjs');
    const pares = join(pasta, 'pares.json');
    writeFileSync(pares, JSON.stringify([['const x = 1;\nconst y = 2;', 'const x = 10;\nconst y = 20;\nconst z = 30;'], { antigo: 'import a', novo: 'import b' }]));
    const ok = node(script, [arquivo, pares]);
    esperar(ok.codigo === 0, `falhou: ${ok.saida}`);
    const esperado = '﻿import b from \'a\';\r\nconst x = 10;\r\nconst y = 20;\r\nconst z = 30;\r\n';
    esperar(readFileSync(arquivo, 'utf8') === esperado, `conteúdo errado: ${JSON.stringify(readFileSync(arquivo, 'utf8'))}`);
    writeFileSync(pares, JSON.stringify([['const x = 10;', 'const x = 100;'], ['const', 'let']]));
    const falha = node(script, [arquivo, pares]);
    esperar(falha.codigo === 1, 'trecho repetido não falhou');
    esperar(/par 2: trecho aparece 3 vez/.test(falha.saida), `erro não explicado: ${falha.saida}`);
    esperar(readFileSync(arquivo, 'utf8') === esperado, 'alterou o arquivo apesar da falha');
});

teste('validar-xml-dfe: XSD do CT-e com modal e comparação dos campos antes e depois do ACBr', () => {
    const pasta = join(temporaria, 'validar-xml-dfe');
    const schemas = join(pasta, 'schemas');
    const original = join(pasta, 'original');
    const regenerado = join(pasta, 'regenerado');
    for (const p of [schemas, original, regenerado]) mkdirSync(p, { recursive: true });
    const ns = 'http://www.portalfiscal.inf.br/cte';
    writeFileSync(join(schemas, 'cte_v4.00.xsd'), `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="${ns}" xmlns="${ns}" elementFormDefault="qualified">
  <xs:element name="CTe"><xs:complexType><xs:sequence><xs:element name="infCte"><xs:complexType><xs:sequence>
    <xs:element name="emit"><xs:complexType><xs:sequence><xs:element name="CNPJ" type="xs:string"/><xs:element name="xNome" type="xs:string"/></xs:sequence></xs:complexType></xs:element>
    <xs:element name="infModal"><xs:complexType><xs:sequence><xs:any processContents="skip"/></xs:sequence><xs:attribute name="versaoModal" type="xs:string"/></xs:complexType></xs:element>
  </xs:sequence><xs:attribute name="versao" type="xs:string"/><xs:attribute name="Id" type="xs:string"/></xs:complexType></xs:element></xs:sequence></xs:complexType></xs:element>
</xs:schema>`);
    writeFileSync(join(schemas, 'cteModalRodoviario_v4.00.xsd'), `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="${ns}" xmlns="${ns}" elementFormDefault="qualified">
  <xs:element name="rodo"><xs:complexType><xs:sequence><xs:element name="RNTRC" type="xs:string"/></xs:sequence></xs:complexType></xs:element>
</xs:schema>`);
    const cte = (emit, modal) => `<?xml version="1.0" encoding="UTF-8"?><CTe xmlns="${ns}"><infCte versao="4.00" Id="CTe1">${emit}<infModal versaoModal="4.00">${modal}</infModal></infCte></CTe>`;
    writeFileSync(join(original, 'ok.xml'), cte('<emit><CNPJ>1</CNPJ><xNome>Emissão</xNome></emit>', '<rodo><RNTRC>123</RNTRC></rodo>'));
    writeFileSync(join(original, 'erro.xml'), cte('<emit><xNome>X</xNome><CNPJ>1</CNPJ></emit>', '<rodo><xNome>sem RNTRC</xNome></rodo>'));
    const validar = rodar('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(SKILLS, 'validar-xml-dfe', 'scripts', 'validar-xsd.ps1'), '-Pasta', original, '-SchemasCTe', schemas]);
    esperar(validar.codigo === 1, `XML fora do schema não falhou: ${validar.saida}`);
    esperar(/=== ok\.xml: OK/.test(validar.saida), `XML válido não passou: ${validar.saida}`);
    esperar(/CTe\/infCte\/emit\/xNome/.test(validar.saida) && /\[modal rodo\]/.test(validar.saida), `erros de ordem e do modal não apontados: ${validar.saida}`);

    writeFileSync(join(regenerado, 'ok.xml'), cte('<emit><CNPJ>1</CNPJ><xNome>Emissao</xNome></emit>', '<rodo><RNTRC>123</RNTRC></rodo>').replace('Id="CTe1"', 'Id="CTe2"'));
    const comparar = join(SKILLS, 'validar-xml-dfe', 'scripts', 'comparar-xml.mjs');
    const diferente = node(comparar, [original, regenerado]);
    esperar(diferente.codigo === 1, `diferenças não falharam: ${diferente.saida}`);
    esperar(/- CTe\/infCte\/emit\/xNome=Emissão/.test(diferente.saida) && /sem arquivo regenerado/.test(diferente.saida), `diferença ou arquivo faltando não apontados: ${diferente.saida}`);
    rmSync(join(original, 'erro.xml'));
    const igual = node(comparar, [original, regenerado, '--sem-acentos', '--ignorar', 'infCte@Id=']);
    esperar(igual.codigo === 0 && /=== ok\.xml: igual/.test(igual.saida), `acento ou campo ignorado ainda aparecem: ${igual.saida}`);
});

teste('retomar-codex: lista a sessão do usuário, sem o revisor, e oculta segredos', () => {
    const codex = join(temporaria, 'codex');
    const pasta = join(codex, 'sessions', '2026', '01', '01');
    mkdirSync(pasta, { recursive: true });
    const gravar = (nome, ...itens) => writeFileSync(join(pasta, nome), `${itens.map((item) => JSON.stringify(item)).join('\n')}\n`);
    const em = (minuto, type, payload) => ({ timestamp: `2026-01-01T10:${minuto}:00Z`, type, payload });
    gravar('usuario.jsonl', em('00', 'session_meta', { cwd: temporaria, source: 'vscode' }), em('01', 'event_msg', { type: 'task_started' }),
        em('02', 'event_msg', { type: 'item_completed', item: { type: 'UserMessage', content: [{ type: 'text', text: 'ajuste a API senha=abc123' }] } }),
        em('03', 'response_item', { type: 'function_call', name: 'exec', arguments: 'git status' }),
        em('04', 'event_msg', { type: 'task_complete', error: { message: 'limite atingido', codex_error_info: 'usage_limit_exceeded' } }));
    gravar('revisor.jsonl', em('09', 'session_meta', { cwd: temporaria, source: { subagent: { other: 'guardian' } } }));
    const script = join(SKILLS, 'retomar-codex', 'scripts', 'sessao.mjs');
    const lista = node(script, ['listar', '--pasta', temporaria, '--codex', codex]);
    esperar(lista.codigo === 0 && lista.saida.includes('usuario.jsonl') && lista.saida.includes('usage_limit_exceeded'), lista.saida);
    esperar(!lista.saida.includes('revisor.jsonl'), 'listou a sessão do revisor automático');
    const conversa = node(script, ['mostrar', join(pasta, 'usuario.jsonl'), '--codex', codex]);
    esperar(conversa.saida.includes('PAROU: limite atingido') && conversa.saida.includes('ajuste a API'), conversa.saida);
    esperar(!conversa.saida.includes('abc123'), 'exibiu a senha');
    const ultimas = node(script, ['acoes', join(pasta, 'usuario.jsonl'), '--codex', codex]);
    esperar(ultimas.saida.includes('git status'), ultimas.saida);
});

teste('atualizar-repositorios: avança, alinha origem reescrita e preserva o trabalho local', () => {
    const base = join(temporaria, 'atualizar');
    const projetos = join(base, 'projetos');
    const config = join(base, 'config');
    const origem = join(base, 'origem', 'repo-x.git');
    const autor = join(base, 'autor');
    const maquina = join(projetos, 'repo-x');
    for (const pasta of [origem, projetos, join(config, 'repo-x')]) mkdirSync(pasta, { recursive: true });
    const commit = (pasta, texto) => git(pasta, 'commit', '-q', '--allow-empty', '-m', texto);
    const hash = (pasta, ref) => git(pasta, 'rev-parse', ref).saida.trim();
    git(origem, 'init', '-q', '--bare', '-b', 'main');
    rodar('git', ['clone', '-q', origem, autor]);
    git(autor, 'checkout', '-q', '-b', 'main');
    commit(autor, 'base');
    for (const branch of ['reescrito', 'divergente', 'orfao']) {
        git(autor, 'checkout', '-q', '-b', branch, 'main');
        commit(autor, `${branch} 1`);
    }
    git(autor, 'push', '-q', 'origin', '--all');
    rodar('git', ['clone', '-q', '-b', 'main', origem, maquina]);
    for (const branch of ['reescrito', 'divergente', 'orfao']) git(maquina, 'branch', '-q', '--track', branch, `origin/${branch}`);
    git(maquina, 'checkout', '-q', 'divergente');
    commit(maquina, 'só na máquina');
    git(maquina, 'checkout', '-q', 'main');
    const local = hash(maquina, 'divergente');

    git(autor, 'checkout', '-q', 'main');
    commit(autor, 'novo');
    git(autor, 'branch', '-q', 'gm/projeto');
    git(autor, 'branch', '-q', '-f', 'reescrito', 'main');
    git(autor, 'checkout', '-q', 'divergente');
    commit(autor, 'na origem');
    git(autor, 'push', '-q', '--force', 'origin', '--all');
    git(autor, 'push', '-q', 'origin', '--delete', 'orfao');

    const script = join(SKILLS, 'atualizar-repositorios', 'scripts', 'atualizar.mjs');
    const executar = (comando) => node(script, [comando, '--pasta', projetos, '--config', config]);
    const antes = hash(maquina, 'main');
    const sem = executar('atualizar');
    esperar(sem.saida.includes('SEM CONFIGURACAO') && hash(maquina, 'main') === antes, `sem configuração alterou: ${sem.saida}`);
    writeFileSync(join(config, 'repo-x', 'atualizar-repositorios.md'), 'Principais: main\nDa máquina: reescrito, divergente\nCheckout: main\n');
    executar('ver');
    esperar(hash(maquina, 'main') === antes, 'ver alterou o main');

    writeFileSync(join(maquina, 'pendente.txt'), 'x');
    const sujo = executar('atualizar');
    esperar(hash(maquina, 'main') === antes && git(maquina, 'branch', '--show-current').saida.trim() === 'main' && sujo.saida.includes('PULADO: 1 '), `mexeu com alteração pendente: ${sujo.saida}`);
    rmSync(join(maquina, 'pendente.txt'));
    const retido = executar('atualizar');
    esperar(hash(maquina, 'main') === antes && hash(maquina, 'divergente') === local && retido.saida.includes('divergente: DIVERGENTE'), `mexeu com commit não enviado: ${retido.saida}`);
    writeFileSync(join(config, 'repo-x', 'atualizar-repositorios.md'), 'Principais: main\nDa máquina: reescrito\nCheckout: main\n');
    const { saida } = executar('atualizar');
    for (const branch of ['main', 'reescrito', 'gm/projeto']) {
        esperar(hash(maquina, branch) === hash(origem, branch), `${branch} não ficou igual à origem: ${sujo.saida}${saida}`);
    }
    esperar(hash(maquina, 'divergente') === local && saida.includes('divergente: FORA DA CONFIGURACAO'), `mexeu no divergente: ${saida}`);
    esperar(/orfao: ORFAO.*; 1 commit/.test(saida) && hash(maquina, 'orfao').length === 40, `órfão: ${saida}`);
    esperar(git(maquina, 'branch', '--show-current').saida.trim() === 'gm/projeto', `checkout final: ${saida}`);
});

teste('atualizar-repositorios: processo só com autorização, árvore limpa e commit novo', () => {
    const base = join(temporaria, 'processos');
    const [projetos, config, origem] = [join(base, 'projetos'), join(base, 'config'), join(base, 'repo-p.git')];
    const maquina = join(projetos, 'repo-p');
    for (const pasta of [origem, projetos, join(config, 'repo-p')]) mkdirSync(pasta, { recursive: true });
    git(origem, 'init', '-q', '--bare', '-b', 'main');
    rodar('git', ['clone', '-q', origem, maquina]);
    git(maquina, 'checkout', '-q', '-b', 'main');
    const execucoes = join(base, 'execucoes.txt');
    const publicar = (conteudo) => {
        writeFileSync(join(maquina, 'instalar.ps1'), conteudo);
        git(maquina, 'add', '.');
        git(maquina, 'commit', '-q', '-m', 'instalador');
        git(maquina, 'push', '-q', '-u', 'origin', 'main');
    };
    const registrar = "Add-Content -LiteralPath (Join-Path $PSScriptRoot '..\\..\\execucoes.txt') -Value 'x'\n";
    const vezes = () => (existsSync(execucoes) ? readFileSync(execucoes, 'utf8').trim().split(/\r?\n/).length : 0);
    const configurar = (processo) => writeFileSync(join(config, 'repo-p', 'atualizar-repositorios.md'), `Principais: main\nCheckout: main\nProcesso: outro.ps1\nProcesso (REPO-P): ${processo}\n`);
    const script = join(SKILLS, 'atualizar-repositorios', 'scripts', 'processos.mjs');
    const executar = (...argumentos) => node(script, [...argumentos, '--pasta', projetos, '--config', config, '--estado', join(base, 'estado.json')]);
    const confere = (resultado, texto, total) => esperar(resultado.saida.includes(texto) && vezes() === total, `esperava "${texto}" e ${total} execução(ões), houve ${vezes()}: ${resultado.saida}`);

    publicar(registrar);
    configurar('instalar.ps1');
    confere(executar('ver'), 'PERGUNTAR: instalar.ps1', 0);
    confere(executar('executar', 'repo-p'), 'não autorizado', 0);
    executar('decidir', 'repo-p', 'não');
    confere(executar('ver'), 'NAO nesta máquina', 0);
    confere(executar('executar', 'repo-p'), 'não autorizado', 0);
    executar('decidir', 'repo-p', 'sim');
    writeFileSync(join(maquina, 'pendente.txt'), 'x');
    confere(executar('ver'), 'PULADO: 1 alteração', 0);
    confere(executar('executar', 'repo-p'), 'PULADO', 0);
    rmSync(join(maquina, 'pendente.txt'));
    confere(executar('executar', 'repo-p'), 'feito', 1);
    confere(executar('ver'), 'EM DIA', 1);
    confere(executar('executar', 'repo-p'), 'já em dia', 1);

    publicar(`${registrar}exit 3\n`);
    const falha = executar('executar', 'repo-p');
    confere(falha, 'FALHOU', 2);
    esperar(falha.codigo === 1, 'a falha deveria sair com 1');
    confere(executar('ver'), 'EXECUTAR: instalar.ps1', 2);
    git(maquina, 'commit', '-q', '--allow-empty', '-m', 'não enviado');
    confere(executar('executar', 'repo-p'), 'não está igual à origem', 2);
    git(maquina, 'push', '-q');
    configurar('skill sincronizar-gitconfig');
    confere(executar('ver'), 'PERGUNTAR: skill', 2);
    executar('decidir', 'repo-p', 'sim');
    confere(executar('ver'), 'USAR A SKILL sincronizar-gitconfig', 2);
});

teste('limpar-disco: mede sem alterar e não compacta sem autorização', () => {
    const scripts = join(SKILLS, 'limpar-disco', 'scripts');
    const ps = (script, ...argumentos) => rodar('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(scripts, script), ...argumentos]);
    const pasta = join(temporaria, 'disco com espaço');
    mkdirSync(join(pasta, 'grande'), { recursive: true });
    mkdirSync(join(pasta, 'pequena'));
    writeFileSync(join(pasta, 'grande', 'a.bin'), Buffer.alloc(30 * 1024 * 1024));
    writeFileSync(join(pasta, 'pequena', 'b.txt'), 'b');
    const medida = ps('medir-disco.ps1', '-Pasta', pasta, '-MinimoGB', '0.01');
    esperar(medida.codigo === 0 && /0[.,]03 GB\s+grande/.test(medida.saida), `não mediu: ${medida.saida}`);
    esperar(!/GB\s+pequena/.test(medida.saida), `listou abaixo do mínimo: ${medida.saida}`);
    esperar(existsSync(join(pasta, 'grande', 'a.bin')) && existsSync(join(pasta, 'pequena', 'b.txt')), 'a medição alterou a pasta');
    esperar(ps('medir-disco.ps1', '-Pasta', join(pasta, 'nao-existe')).codigo === 1, 'pasta inexistente deveria falhar');
    const semAutorizacao = ps('compactar-docker.ps1');
    esperar(semAutorizacao.codigo === 2 && semAutorizacao.saida.includes('-Autorizado'), `rodou sem autorização: ${semAutorizacao.saida}`);
});

rmSync(temporaria, { recursive: true, force: true });
for (const r of resultados) console.log(`${r.ok ? 'ok   ' : 'FALHA'} ${r.nome}${r.ok ? '' : `\n      ${r.detalhe}`}`);
const falhas = resultados.filter((r) => !r.ok).length;
console.log(`${resultados.length - falhas}/${resultados.length} testes passaram`);
process.exitCode = falhas ? 1 : 0;
