window.medirPainel = (() => {
    const espera = (ms) => new Promise((resolver) => setTimeout(resolver, ms));
    const moldura = () => document.getElementById('moldura-medicao');
    const janela = () => moldura().contentWindow;
    const doc = () => moldura().contentDocument;
    const estilo = (elemento) => janela().getComputedStyle(elemento);
    const visivel = (elemento) => {
        const caixa = elemento.getBoundingClientRect();
        return caixa.width > 0 && caixa.height > 0;
    };
    const foraDeModal = (elemento) => visivel(elemento) && !elemento.closest('.p-dialog, .p-drawer, .p-popover, .p-overlay');

    async function abrir(largura, altura, usuario, senha) {
        let quadro = moldura();
        if (!quadro) {
            document.body.innerHTML = '';
            document.body.style.margin = '0';
            quadro = document.createElement('iframe');
            quadro.id = 'moldura-medicao';
            quadro.style.cssText = 'border:0;display:block;transform-origin:0 0';
            document.body.appendChild(quadro);
            quadro.src = '/#/login?retorno=%2Fhome';
            await new Promise((resolver) => { quadro.onload = resolver; });
            await espera(2500);
            const preencher = (campo, valor) => {
                campo.focus();
                campo.value = valor;
                campo.dispatchEvent(new (janela().Event)('input', { bubbles: true }));
                campo.dispatchEvent(new (janela().Event)('blur', { bubbles: true }));
            };
            const campos = [...doc().querySelectorAll('input')];
            preencher(campos[0], usuario);
            preencher(campos.find((campo) => campo.type === 'password'), senha);
            doc().querySelector('button[type=submit], .login-submit').click();
            await espera(4000);
        }
        quadro.style.width = `${largura}px`;
        quadro.style.height = `${altura}px`;
        quadro.style.transform = largura > window.innerWidth ? `scale(${window.innerWidth / largura})` : '';
        await espera(800);
        return `${janela().innerWidth}x${janela().innerHeight}`;
    }

    async function ir(rota, ms = 3200) {
        janela().location.hash = `#/${rota}`;
        await espera(ms);
        janela().scrollTo(0, 0);
    }

    function rolagemDaJanela() {
        const rolavel = doc().scrollingElement;
        return { vertical: rolavel.scrollHeight - rolavel.clientHeight, horizontal: rolavel.scrollWidth - rolavel.clientWidth };
    }

    function tabelasComRolagemLateral(raiz) {
        return [...raiz.querySelectorAll('.p-datatable-table-container')]
            .filter(visivel)
            .filter((container) => container.scrollWidth > container.clientWidth + 1)
            .map((container) => {
                const titulos = [...container.querySelectorAll('thead th')].map((th) => th.textContent.trim()).filter(Boolean);
                return `tabela [${titulos.slice(0, 3).join('/')}] passa ${container.scrollWidth - container.clientWidth}px`;
            });
    }

    function controlesFora(raiz, filtro) {
        const seletor = 'input.p-inputtext, .p-select, .p-multiselect, .p-selectbutton .p-togglebutton, p-button > button.p-button';
        return [...raiz.querySelectorAll(seletor)]
            .filter(filtro)
            .filter((elemento) => !elemento.closest('table, .p-datatable, .p-paginator, .p-tablist, .p-dialog-header, .p-drawer-header'))
            .filter((elemento) => !/p-button-(sm|lg|link|rounded)/.test(elemento.className))
            .filter((elemento) => !(elemento.classList.contains('p-button-icon-only') && elemento.classList.contains('p-button-text')))
            .filter((elemento) => Math.abs(elemento.getBoundingClientRect().height - 40) > 1)
            .map((elemento) => `${Math.round(elemento.getBoundingClientRect().height)}px (${(elemento.textContent || elemento.placeholder || '').trim().slice(0, 14)})`);
    }

    function fontesFora(raiz, filtro) {
        const regras = [
            ['input.p-inputtext, .p-select-label, p-button .p-button-label', 16],
            ['.p-datatable-tbody > tr > td:not(.tabela-vazia)', 14],
            ['.p-datatable-thead > tr > th, label:not(.p-checkbox-label), .rotulo-campo', 13]
        ];
        return regras.flatMap(([seletor, tamanho]) => [...raiz.querySelectorAll(seletor)]
            .filter(filtro)
            .filter((elemento) => !elemento.closest('.p-button-sm, .opcao-configuracao, .check, .opcao-emitente'))
            .filter((elemento) => Math.round(parseFloat(estilo(elemento).fontSize)) !== tamanho)
            .map((elemento) => `fonte ${Math.round(parseFloat(estilo(elemento).fontSize))}px em "${elemento.textContent.trim().slice(0, 14)}" (esperado ${tamanho})`))
            .slice(0, 4);
    }

    function celulasQuebrando(raiz, filtro) {
        return [...raiz.querySelectorAll('.p-datatable-tbody > tr > td, .p-datatable-thead > tr > th')]
            .filter(filtro)
            .filter((celula) => !celula.classList.contains('quebra-texto') && !celula.classList.contains('tabela-vazia'))
            .filter((celula) => estilo(celula).whiteSpace !== 'nowrap').length;
    }

    async function tabelasQueRolamAJanela() {
        const inicial = Math.max(rolagemDaJanela().vertical, 0);
        const resultado = [];
        for (const tabela of [...doc().querySelectorAll('.layout-body .p-datatable')].filter(foraDeModal)) {
            if (tabela.closest('p-table')?.hasAttribute('apppaginacaoporaltura')) continue;
            const corpo = tabela.querySelector('.p-datatable-tbody');
            if (!corpo) continue;
            const linha = doc().createElement('tr');
            linha.innerHTML = '<td style="height:3000px">x</td>';
            corpo.appendChild(linha);
            await espera(150);
            if (rolagemDaJanela().vertical > inicial + 5) resultado.push('tabela faz a janela rolar');
            linha.remove();
        }
        return resultado;
    }

    async function tela() {
        const problemas = [];
        const rolagem = rolagemDaJanela();
        if (rolagem.vertical > 0) problemas.push(`janela rola ${rolagem.vertical}px na vertical`);
        if (rolagem.horizontal > 0) problemas.push(`janela rola ${rolagem.horizontal}px na horizontal`);
        const raiz = doc().querySelector('.layout-body .pagina-janela, .layout-body .pagina-conteudo');
        if (!raiz?.classList.contains('pagina-janela')) problemas.push('raiz sem pagina-janela');
        if (!doc().querySelector('.layout-body app-cabecalho-pagina')) problemas.push('sem app-cabecalho-pagina');
        if (raiz?.classList.contains('pagina-janela')) {
            const blocos = [...raiz.children].filter(foraDeModal).filter((bloco) => estilo(bloco).position !== 'absolute');
            const distancias = new Set(blocos.slice(1).map((bloco, i) => Math.round(bloco.getBoundingClientRect().top - blocos[i].getBoundingClientRect().bottom)));
            if ([...distancias].some((distancia) => distancia !== 16)) problemas.push(`blocos a ${[...distancias].join('/')}px`);
        }
        const corpo = doc().querySelector('.layout-body');
        problemas.push(...controlesFora(corpo, foraDeModal).map((item) => `controle ${item}`));
        problemas.push(...fontesFora(corpo, foraDeModal));
        const quebrando = celulasQuebrando(corpo, foraDeModal);
        if (quebrando) problemas.push(`${quebrando} células quebrando linha`);
        problemas.push(...tabelasComRolagemLateral(corpo));
        problemas.push(...await tabelasQueRolamAJanela());
        return problemas;
    }

    async function abas(rota) {
        await ir(rota, 3500);
        const saida = [];
        for (const aba of [...doc().querySelectorAll('.layout-body [role=tab]')].filter((aba) => aba.getAttribute('data-p-disabled') !== 'true')) {
            aba.click();
            await espera(1800);
            janela().scrollTo(0, 0);
            const problemas = await tela();
            saida.push(`${rota} > ${aba.textContent.trim().slice(0, 30)}: ${problemas.join('; ') || 'ok'}`);
        }
        return saida.join('\n');
    }

    async function varrer(rotas) {
        const saida = [];
        for (const rota of rotas) {
            await ir(rota);
            const problemas = await tela();
            if (problemas.length) saida.push(`${rota}: ${problemas.join('; ')}`);
        }
        return saida.join('\n') || 'todas no padrão';
    }

    function medirModal(modal) {
        const problemas = [];
        const caixa = modal.getBoundingClientRect();
        const painel = modal.classList.contains('p-drawer');
        if (caixa.top < -1 || caixa.bottom > janela().innerHeight + 1) problemas.push('passa da altura da janela');
        if (caixa.left < -1 || caixa.right > janela().innerWidth + 1) problemas.push('passa da largura da janela');
        const conteudo = modal.querySelector('.p-dialog-content, .p-drawer-content');
        const rodape = modal.querySelector('.p-dialog-footer, .p-drawer-footer');
        if (conteudo && !painel && !conteudo.querySelector('p-tabs')) {
            const filhos = [...conteudo.children].filter(visivel);
            if (filhos.length) {
                const topo = Math.round(filhos[0].getBoundingClientRect().top - conteudo.getBoundingClientRect().top + conteudo.scrollTop);
                if (Math.abs(topo - 12) > 2) problemas.push(`primeiro bloco a ${topo}px do título`);
                if (rodape && visivel(rodape) && conteudo.scrollHeight <= conteudo.clientHeight + 1) {
                    const base = Math.round(conteudo.getBoundingClientRect().bottom - filhos[filhos.length - 1].getBoundingClientRect().bottom);
                    if (Math.abs(base - 12) > 2) problemas.push(`último bloco a ${base}px do rodapé`);
                }
            }
            if (conteudo.scrollWidth > conteudo.clientWidth + 1) problemas.push('conteúdo rola na horizontal');
        }
        if (rodape && visivel(rodape)) {
            const meio = (caixaRodape) => (caixaRodape.top + caixaRodape.bottom) / 2;
            const centro = meio(rodape.getBoundingClientRect());
            if ([...rodape.querySelectorAll('.p-button')].filter(visivel).some((botao) => Math.abs(meio(botao.getBoundingClientRect()) - centro) > 1.5)) problemas.push('botões do rodapé fora do centro');
        }
        problemas.push(...controlesFora(modal, visivel).map((item) => `controle ${item}`));
        const quebrando = celulasQuebrando(modal, visivel);
        if (quebrando) problemas.push(`${quebrando} células quebrando linha`);
        problemas.push(...tabelasComRolagemLateral(modal));
        const titulo = (modal.querySelector('.p-dialog-header, .p-drawer-header')?.innerText || '').trim().split('\n')[0].slice(0, 40);
        return `${painel ? 'painel' : 'diálogo'} "${titulo}" ${Math.round(caixa.width)}x${Math.round(caixa.height)}: ${problemas.join('; ') || 'ok'}`;
    }

    async function modais(rota, filtro = () => true) {
        await ir(rota, 3500);
        const saida = [];
        const elementos = [...doc().querySelectorAll('p-dialog, p-drawer')].filter((elemento) => !elemento.closest('app-sidebar')).filter(filtro);
        for (const elemento of elementos) {
            const componente = janela().ng.getComponent(elemento);
            componente.visible = true;
            janela().ng.applyChanges(elemento);
            await espera(900);
            const modal = [...doc().querySelectorAll('.p-dialog, .p-drawer')].filter(visivel).filter((m) => !m.classList.contains('menu-lateral')).pop();
            if (modal) {
                modal.style.setProperty('transform', 'none', 'important');
                modal.style.setProperty('opacity', '1', 'important');
                await espera(150);
                saida.push(medirModal(modal));
            } else {
                saida.push('não abriu (depende de dados ou de uma aba)');
            }
            componente.visible = false;
            janela().ng.applyChanges(elemento);
            await espera(500);
            doc().querySelectorAll('.p-dialog-mask, .p-drawer-mask').forEach((mascara) => mascara.remove());
        }
        return `${rota}:\n  ${saida.join('\n  ')}`;
    }

    async function menu() {
        [...doc().querySelectorAll('button')].find((botao) => botao.getAttribute('aria-label') === 'Abrir navegação')?.click();
        await espera(1500);
        const cadastros = [...doc().querySelectorAll('.menu-lateral .p-panelmenu-header')].find((grupo) => grupo.textContent.includes('Cadastros'));
        if (cadastros && cadastros.getAttribute('aria-expanded') !== 'true') cadastros.querySelector('.p-panelmenu-header-content').click();
        await espera(1200);
        const conteudo = doc().querySelector('.menu-lateral .p-drawer-content');
        const resultado = conteudo ? `menu ${conteudo.scrollHeight}/${conteudo.clientHeight}px${conteudo.scrollHeight > conteudo.clientHeight + 1 ? ' (rola)' : ''}` : 'menu não abriu';
        doc().querySelector('.menu-lateral .p-drawer-close-button, .menu-lateral [aria-label=Close], .menu-lateral [aria-label=Fechar]')?.click();
        await espera(800);
        return resultado;
    }

    return { abrir, ir, tela, abas, varrer, modais, menu, medirModal, rolagemDaJanela, tabelasComRolagemLateral: () => tabelasComRolagemLateral(doc()) };
})();
