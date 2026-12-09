# SINAL — o que mudou e como publicar

## 1. Variáveis no Netlify (Site settings → Environment variables)
- `FIREBASE_SERVICE_ACCOUNT` (JSON completo da conta de serviço)
- `GROQ_API_KEY` (chave da API Groq)
- `IMGBB_API_KEY` (chave privada da API ImgBB; usada somente pela função Netlify)
- `ALLOWED_ORIGIN` = https://SEU-SITE.netlify.app (origem do site)
- `SITE_URL` = https://SEU-SITE.netlify.app (links das notificações)

## 2. Firestore
- Cole `firestore.rules` em Firestore → Regras → Publicar. TESTE logado como membro, admin e visitante.
- Seu usuário precisa ter `papel: "admin"` em `usuarios/{uid}` (já tem).
- Se o console pedir índice em alguma consulta, clique no link do erro pra criar.

## 3. Estrutura nova
- Abas: Início · Cultos · Escala · Criar · Equipe (menu único em `nav.js`).
- Checklist: `checklist.html` (por culto) + editor em Admin → Configurações.
- Escala: botões "confirmo" / "não posso" (`escala-status.js`). Imagem compartilhada NÃO foi alterada.
- Biblioteca (`logos.html`): Logos, Senhas e a nova aba Mídias.

## 4. Segunda rodada
- Formulário do líder refeito: 1 pergunta por tela, letra grande, botão "Letra maior", tela de conferência.
- Comunidade (Atividade, Mural, Ajuda interna) agora em Equipe → Comunidade. "Links pra líderes" continua em Cultos (ligado a aplicar a resposta no culto).
- Início (admin): quando alguém recusa a escala, aparecem sugestões de quem pode cobrir e o botão de trocar.
- Offline: `sw.js` + cache local do Firestore. Sem internet abre o que já foi visto; salvar algo novo exige conexão.
- Nova função `lista-espera` (cadastros da landing vão pra coleção `listaEspera` do Firestore; só o admin vê, pelo console).
- Checklist de culto usa o campo `checklistCulto` (o mini-checklist foto/story/feed do card continua igual).

## 5. Upload de imagens
- Os cinco fluxos de upload usam `imgbb-upload.js` e a função `netlify/functions/upload-imgbb.js`.
- Configure `IMGBB_API_KEY` no Netlify. Não coloque a chave em arquivos do repositório.
- Para respeitar o limite de payload das funções Netlify, o upload aceita imagens de até 4MB (JPG, PNG, WEBP ou GIF).
- O formulário público de envio também usa essa função; proteja a chave e monitore o uso/limites da conta ImgBB.
- Se a chave antiga do ImgBB já esteve no GitHub, revogue-a no painel do ImgBB e mantenha somente a nova variável no Netlify.

## 6. Atualização visual SINAL Design 2.0
- Nova camada `design-refresh.css` aplicada às telas internas, Estúdio e Administração.
- Identidade atualizada para azul-marinho profundo, violeta e verde-água, com estados de status preservados.
- Componentes com superfícies, bordas, botões, campos, navegação inferior e cartões padronizados.
- Layout desktop mais amplo e ajustes responsivos para telas pequenas.
- Cache do service worker atualizado para `sinal-design-v2`, evitando que o aparelho continue preso aos arquivos estáticos antigos.
- Esta rodada é uma atualização visual e de consistência. Os fluxos de Firebase/Netlify não foram testados em produção; validar login, permissões, upload, notificações e gravações após o deploy.


## 7. Biblioteca renovada
- A tela `logos.html` agora usa a identidade visual das telas Início, Cultos e Escala.
- Mantém Logos, Mídias e Acessos, e adiciona a seção Arquivos para links de PDFs, documentos, planilhas, apresentações e materiais úteis.
- Os materiais são salvos na coleção `biblioteca` do Firestore, com título, link, categoria, tipo, descrição e tags.
- Para publicar, atualize também as regras do Firestore usando o arquivo `firestore.rules` incluído nesta versão.
- Os arquivos ficam hospedados no serviço de origem (ex.: Drive/Canva); o SINAL organiza os links, não faz upload dos PDFs para o Firebase.
