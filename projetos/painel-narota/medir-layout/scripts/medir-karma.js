const { spawnSync } = require('child_process');
const path = require('path');

const [spec, ...janelasArg] = process.argv.slice(2);
if (!spec) {
    console.error('Uso: node medir-karma.js <caminho do .tmp.spec.ts> [1311,760 1397,919 1951,1111]');
    process.exit(1);
}
const janelas = janelasArg.length ? janelasArg : ['1311,760', '1397,919', '1951,1111'];
const config = path.join(__dirname, 'karma-medida.cjs');
let falhou = false;
for (const janela of janelas) {
    const r = spawnSync('npx', ['ng', 'test', '--watch=false', `--karma-config=${config}`, `--include=${spec}`], {
        shell: true, encoding: 'utf8', env: { ...process.env, JANELA: janela }, maxBuffer: 64 * 1024 * 1024
    });
    const saida = `${r.stdout}\n${r.stderr}`.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
    const linhas = saida.split(/\r?\n/).map(l => l.match(/(MEDIDA|ALT) .*/)?.[0]?.replace(/'$/, '')).filter(Boolean);
    const erros = saida.split(/\r?\n/).filter(l => /error TS|Error: |FAILED$/.test(l));
    console.log(`== janela ${janela}`);
    linhas.forEach(l => console.log(l));
    if (erros.length || !linhas.length) {
        falhou = true;
        console.log((erros.length ? erros : ['Nenhuma linha MEDIDA: confira o spec.']).slice(0, 8).join('\n'));
    }
}
process.exit(falhou ? 1 : 0);
