# Insumos Lab 2.0

Sistema interno de solicitação e acompanhamento de insumos, com arquitetura simples inspirada no funcionamento do JARVIS: interface estática, uma API serverless, Neon PostgreSQL e SQL idempotente. Não usa Next.js nem Prisma.

## O que inclui

- Cadastro aberto de técnicos com nome, registro único, turno e senha. Turnos disponíveis: 1º turno (manhã) e 2º turno (noite).
- Login de técnico por registro e senha.
- Login da gestão por uma senha configurada no servidor.
- Sessão em cookie HttpOnly; token aleatório armazenado apenas como hash no Neon.
- Solicitações diretas para a fila da gestão, com vários itens, quantidade, unidade, prioridade, justificativa e data necessária.
- Catálogo inicial com materiais candidatos de IEC 60335-1 e partes 2-XX, incluindo um grupo dedicado à IEC 60335-2-14: cargas alimentícias de ensaio e reagentes do Anexo AA. Os itens da 2-14 exibem cláusulas e contexto de aplicação; não são exigências universais para todos os aparelhos.
- Gestão pode cadastrar novos materiais; o técnico pode marcar um item personalizado para solicitar sua inclusão no catálogo.
- Unidades comerciais padronizadas: unidade, kg, g, mg, L, mL, pacote, caixa, frasco, rolo, metro, m², par, kit, folha, placa, bobina, saco, galão e cilindro.
- Histórico de cada mudança de status, com responsável e data.
- Gestão consulta todos os pedidos, técnicos, catálogo e indicadores.
- Técnico consulta apenas os próprios pedidos.
- Banco criado automaticamente na primeira chamada da API, sem Prisma, migração CLI ou `DIRECT_URL`.

## Introdução normativa: IEC 60335-2-14

A Parte 2-14 cobre máquinas elétricas de cozinha de uso doméstico e similar. A lista de escopo inclui liquidificadores, juicers, espremedores cítricos, moinhos de café, batedores, mixers, processadores, moedores de carne, fabricantes de massas, descascadores, raladores, trituradores e fatiadores. A cláusula 3.1.9.101 a 3.1.9.119 define cargas de ensaio distintas por tipo/função do aparelho. O Anexo AA especifica uma formulação de detergente para o ensaio químico de peneiras de juicers centrífugos. Esses materiais não são universais: a seleção depende do aparelho e do ensaio. Confirmar sempre a edição controlada da norma e os procedimentos internos antes de comprar ou ensaiar.

## Configuração simples

1. Extraia a pasta e abra no VS Code/Antigravity.
2. Copie `.env.example` para `.env`.
3. Preencha somente `DATABASE_URL` (Neon) e `MANAGEMENT_PASSWORD`.
4. Execute `npm install` uma única vez.
5. Execute `npm run dev`.
6. Abra http://localhost:3000.

As tabelas são criadas automaticamente na primeira utilização da API. O SQL equivalente está em `db/001_init.sql` para auditoria e administração.

## GitHub e Vercel

1. Faça commit de todos os arquivos; `.env` está ignorado pelo Git.
2. Importe o repositório na Vercel.
3. Em Settings → Environment Variables, configure `DATABASE_URL` e `MANAGEMENT_PASSWORD`.
4. Faça Deploy. O `vercel.json` configura o site estático em `public` e a função `api/gateway.js`.

Não é necessário configurar `DIRECT_URL`, `SESSION_SECRET`, Prisma, schema generation, seed ou comandos de migração.

## Scripts

- `npm run dev`: servidor local e API local.
- `npm run check`: valida sintaxe JavaScript.
- `npm test`: executa testes automatizados.

## Segurança

- Não envie `.env` ao GitHub.
- Use senha de gestão forte e exclusiva.
- As senhas dos técnicos são armazenadas com scrypt e salt individual.
- Cookies de sessão são HttpOnly, SameSite Strict e Secure em produção.
- A API valida origem, tamanho das requisições e limita tentativas de autenticação.
- Cadastro é aberto conforme requisito; proteja o endereço do sistema se for necessário restringir o acesso à organização.

## Observação sobre dados

Os 35 materiais iniciais são candidatos de estoque identificados no levantamento preliminar. Cada registro fica com referência normativa 'A VALIDAR'; norma e cláusula só devem ser preenchidas após conferência da edição aplicável da IEC 60335-1 ou da parte 2-XX correspondente.


## Versão 3.2.0 — correções de solicitações e equipe

- Corrigida a consulta dos pedidos do técnico: a sessão do PostgreSQL expõe `technician_id`; a listagem agora aceita o nome de campo retornado pela sessão. Isso corrige pedidos que chegavam à gestão, mas não apareciam para o solicitante.
- Solicitação de inclusão no catálogo destacada em um bloco próprio nos cartões de pedido, sem o texto antigo anexado à descrição do item.
- Gestão pode cadastrar no catálogo diretamente a partir do item solicitado; o item passa a apontar para o cadastro e deixa de aparecer como pendência de inclusão.
- Formulário de solicitação tem busca por nome, categoria e norma, com opções agrupadas por categoria e contador de materiais ativos.
- Gestão pode remover acesso de técnico (desativação lógica); histórico e pedidos anteriores são preservados e sessões são encerradas.
- Turnos permanecem limitados a `MORNING` e `NIGHT`.

A alteração do banco é aplicada pelo `ensureSchema` já existente. Não foi executada nenhuma alteração no banco de produção durante a preparação desta pasta.


## Versão 3.4 — gestão de técnicos e catálogo

- Removida a opção de alteração de senha pelo próprio técnico.
- A gestão seleciona um técnico na tela Equipe técnica, define uma senha provisória e redefine o acesso. As sessões anteriores são encerradas.
- A gestão pode desativar o acesso do técnico; o histórico de solicitações permanece preservado.
- A gestão pode editar individualmente cada insumo do catálogo: nome, categoria, unidade comercial, nome técnico, norma, cláusula e descrição.
- As operações administrativas são autorizadas no servidor. Senhas são armazenadas com hash scrypt.

Após redefinir a senha, a gestão deve comunicar a senha provisória ao técnico por canal seguro e recomendar que não a compartilhe.
