# Insumos Lab 3.4

## Alterações

1. Removida a opção de alteração de senha no perfil do técnico.
2. Gestão pode selecionar um técnico e redefinir sua senha para uma senha provisória de no mínimo 8 caracteres. As sessões anteriores são revogadas.
3. Gestão pode remover/desativar o acesso de um técnico, preservando pedidos e histórico.
4. Gestão pode editar cada linha do catálogo, incluindo nome, categoria, unidade comercial, nome técnico, norma, cláusula e descrição.
5. Todas as ações administrativas são validadas no backend.

## Publicação

Não exige alteração no esquema SQL atual. Preserve `.env` e `.git` ao substituir os arquivos do repositório.
