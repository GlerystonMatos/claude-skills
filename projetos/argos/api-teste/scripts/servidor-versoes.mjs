import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [pasta, porta = '5191'] = process.argv.slice(2);

if (!pasta) {
    console.error('Uso: node servidor-versoes.mjs <pasta com distA, distB...> [porta]');
    process.exit(1);
}

const TIPOS = {
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.html': 'text/html',
    '.json': 'application/json',
    '.png': 'image/png',
    '.txt': 'text/plain',
    '.webmanifest': 'application/manifest+json',
};

let versao = 'distA';
let semVersaoPublicada = false;
let faltantes = [];

http.createServer((pedido, resposta) => {
    const url = new URL(pedido.url, 'http://localhost');

    if (url.pathname === '/__trocar') {
        const nova = url.searchParams.get('v') ?? '';
        if (!/^dist\w+$/.test(nova) || !fs.existsSync(path.join(pasta, nova, 'index.html'))) {
            resposta.writeHead(400);
            resposta.end('versão inexistente');
            return;
        }
        versao = nova;
        semVersaoPublicada = url.searchParams.has('sem');
        faltantes = [];
        resposta.end(versao);
        return;
    }
    if (url.pathname === '/__faltantes') {
        resposta.end(JSON.stringify(faltantes));
        return;
    }

    const raiz = path.resolve(url.pathname === '/sessao-teste.txt' ? pasta : path.join(pasta, versao));
    let arquivo = path.join(raiz, decodeURIComponent(url.pathname));
    const existe = arquivo.startsWith(raiz) && fs.existsSync(arquivo) && fs.statSync(arquivo).isFile();
    const deAssets = url.pathname.startsWith('/assets/');
    if ((!existe && deAssets) || (semVersaoPublicada && url.pathname === '/versao.json')) {
        faltantes.push(url.pathname);
        resposta.writeHead(404);
        resposta.end();
        return;
    }
    if (!existe) arquivo = path.join(raiz, 'index.html');
    if (!fs.existsSync(arquivo)) {
        resposta.writeHead(404);
        resposta.end();
        return;
    }
    resposta.writeHead(200, {
        'Content-Type': TIPOS[path.extname(arquivo)] ?? 'application/octet-stream',
        'Cache-Control': deAssets ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    fs.createReadStream(arquivo).pipe(resposta);
}).listen(Number(porta), 'localhost', () => console.log(`http://localhost:${porta} servindo ${versao}`));
