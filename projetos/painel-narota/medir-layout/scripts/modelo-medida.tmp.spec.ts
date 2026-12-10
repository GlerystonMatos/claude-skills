import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
registerLocaleData(localePt, 'pt-BR');
import { TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRoute } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import Lara from '@primeng/themes/lara';

const espera = () => new Promise(r => setTimeout(r, 500));

function medir(nome: string, seletores: string[] = []): void {
    const doc = document.documentElement;
    const partes = [`janela=${innerWidth}x${innerHeight}`, `pagina+${doc.scrollHeight - innerHeight}v/${doc.scrollWidth - innerWidth}h`];
    document.querySelectorAll<HTMLElement>('body *').forEach(e => {
        const cs = getComputedStyle(e);
        const nomeEl = (e.className || e.tagName).toString().slice(0, 40);
        if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1)
            partes.push(`rolaV[${nomeEl}]=${e.scrollHeight - e.clientHeight}`);
        if (/(auto|scroll)/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1)
            partes.push(`rolaH[${nomeEl}]=${e.scrollWidth - e.clientWidth}`);
    });
    console.log('MEDIDA ' + nome + ' :: ' + partes.join(' | '));
    if (seletores.length)
        console.log('ALT ' + nome + ' :: ' + seletores.map(q => {
            const e = document.querySelector(q);
            if (!e)
                return q + '=x';
            const r = e.getBoundingClientRect();
            return `${q}=${Math.round(r.top)}+${Math.round(r.height)}`;
        }).join(' '));
}

describe('Medida', () => {
    async function montar() {
        document.body.style.margin = '0';
        await TestBed.configureTestingModule({
            imports: [],
            providers: [provideRouter([]), provideHttpClient(), provideNoopAnimations(), MessageService, ConfirmationService,
                providePrimeNG({ theme: { preset: Lara, options: { cssLayer: { name: 'primeng', order: 'primeng' }, darkModeSelector: 'none' } } }),
                { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null }, queryParamMap: { get: () => null } } } }]
        }).compileComponents();
        const f = TestBed.createComponent(Object as never);
        f.detectChanges(); await espera(); f.detectChanges(); await espera();
        return f;
    }

    it('caso', async () => {
        await montar();
        medir('caso', ['.pagina-janela', '.area-tabela']);
        expect(true).toBeTrue();
    });
});
