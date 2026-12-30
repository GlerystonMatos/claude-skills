# API e front de teste — Cargas Web

O projeto tem ambiente de teste próprio, em `cargas-testes/ambiente.mjs`: não use a base do Argos nem o `usuario-teste.mjs` (os
documentos têm outros nomes). Ele sobe a API de `bin/Release` numa pasta temporária, com a cópia da base fictícia, senhas aleatórias e
o CEP apontado para um endereço local, e apaga tudo no fim.

1. `dotnet build cargas-back/Cargas.slnx -c Release`.
2. API: `node cargas-testes/api.mjs` e `node cargas-testes/acesso.mjs`. Telas: `telas-clientes.mjs`, `telas-cadastros.mjs`,
   `telas-sistema.mjs` e `matriz.mjs` (`cargas-doc/testes.md`).
3. **Portas**: teste 5260/5273, ou `TESTES_PORTA_API` e `TESTES_PORTA_FRONT` para rodar em paralelo. Do usuário, não derrubar: Docker
   5033/5034/3032 e `dotnet run` 5160.
4. **Caso avulso**: escreva um roteiro no `<scratchpad>` que importe `iniciarAmbiente`, `criarConta` e `entrar` de `ambiente.mjs`, em vez
   de montar outro ambiente. Nunca use a pasta `dados/` da raiz.
5. **Firestore**: emulador da skill `ensaio-migracao-firestore` e `TESTES_FIRESTORE=127.0.0.1:<porta>`.
