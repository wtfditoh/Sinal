# SINAL — o que mudou e como publicar

## 1. Variáveis no Netlify (Site settings → Environment variables)
- `FIREBASE_SERVICE_ACCOUNT` (já existia) · `GROQ_API_KEY` (já existia)
- `ALLOWED_ORIGIN` = https://SEU-SITE.netlify.app   ← novo (CORS)
- `SITE_URL` = https://SEU-SITE.netlify.app          ← novo (links das notificações)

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

## 5. Pendências conhecidas
- Chaves imgbb ficam no front (`estudio.js`, `dashboard.js`, `formulario.js`): limite o uso no painel do imgbb.
- Visual das telas antigas (Cultos, Escala, Cartazes etc.) segue o mesmo; só teve ajuste de contraste/toque.

## 6. Atualização visual SINAL Design 2.0
- Nova camada `design-refresh.css` aplicada às telas internas, Estúdio e Administração.
- Identidade atualizada para azul-marinho profundo, violeta e verde-água, com estados de status preservados.
- Componentes com superfícies, bordas, botões, campos, navegação inferior e cartões padronizados.
- Layout desktop mais amplo e ajustes responsivos para telas pequenas.
- Cache do service worker atualizado para `sinal-design-v2`, evitando que o aparelho continue preso aos arquivos estáticos antigos.
- Esta rodada é uma atualização visual e de consistência. Os fluxos de Firebase/Netlify não foram testados em produção; validar login, permissões, upload, notificações e gravações após o deploy.
