# Validação — Insumos Lab 3.3

- `node --check public/app.js`: aprovado.
- `node --check lib/gateway.mjs`: aprovado.
- `node --check lib/store.mjs`: aprovado.
- `npm test`: 6 testes aprovados, 0 falhas.
- Alteração de senha implementada para técnicos, com validação da senha atual e hash scrypt.
- Cartão introdutório IEC 60335-2-14 removido da tela do catálogo.
- Textos promocionais removidos do painel fotográfico da tela de login.

Não foi realizado deploy nem teste autenticado contra o banco Neon de produção.
