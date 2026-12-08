# Insumos Lab 3.3 — ajustes de interface e senha

## Alterações
- Painel fotográfico da tela de login sem os textos promocionais; mantém a imagem e o logo SGS.
- Removido do catálogo o cartão introdutório IEC 60335-2-14 solicitado pelo usuário.
- Adicionada opção "Alterar senha" exclusiva para técnicos.
- Alteração de senha exige senha atual, nova senha com mínimo de 8 caracteres e confirmação no navegador.
- Backend valida a sessão, confirma a senha atual e grava novo hash com scrypt. Não há senha em texto puro no banco.

## Banco de dados
Nenhuma tabela ou coluna nova é necessária. A operação atualiza `technicians.password_hash`.

## Publicação
Preservar `.git` e as variáveis de ambiente já configuradas na Vercel. Substituir os arquivos do projeto, fazer commit e push. Não é necessária migração SQL.
