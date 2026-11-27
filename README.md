# Márcio Chagas Personal Trainer

Aplicativo com dois painéis: **Painel da aluna** e **Painel do personal**.
Os dados ficam no Supabase (banco, login, fotos e vídeos).

## Estrutura

- `index.html`: tela principal e estilos
- `js/config.js`: endereço do projeto e chave publicável (pública por natureza)
- `js/dados.js`: conexão com o Supabase, leitura e gravação
- `js/ui-base.js`, `js/ui-aluna.js`, `js/ui-personal.js`: telas
- `supabase/01_schema.sql`: tabelas, regras de acesso (RLS), funções e armazenamento
- `supabase/02_ajustes.sql`: ajustes do esquema (rodar depois do 01)
- `supabase/03_personal.sql`: liga o login do personal ao painel
- `supabase/functions/criar-aluna`: função que cria o login de cada aluna

## Passo a passo para colocar no ar

1. No SQL Editor do Supabase, rode na ordem: `01_schema.sql`, `02_ajustes.sql`.
2. Faça o deploy da função `criar-aluna` (com "Verify JWT" desligado, pois ela confere o token dentro do código).
3. Crie o login do personal e rode `03_personal.sql` com o e-mail dele.
4. No GitHub, em Settings > Pages, publique a branch `main` (raiz).

## Regras importantes

- Nunca coloque a chave **secreta** (`service_role`) neste repositório. Só a chave publicável fica em `js/config.js`.
- A aluna só lê os próprios dados. Ela só escreve: marcar exercícios (pelo botão de salvar treino), mensagens e pagamento informado.
- Mensalidade: o pagamento é feito pelo link da InfinitePay e registrado quando a aluna clica em "Já paguei". Não há confirmação automática do pagamento ainda.
