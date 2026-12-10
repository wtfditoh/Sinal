# Atualização SINAL — comprovante e tamanhos de camisa

## Arquivos para substituir
- `admin.html`
- `admin.js`
- `admin-eventos.js`
- `admin-eventos.css`
- `inscricao.html`
- `inscricao.js`
- `inscricao.css`
- `ingresso.html`

Extraia o ZIP na raiz do repositório, mantendo os caminhos. Faça commit e push depois.

## O que mudou
- Corrigido o fechamento da tag `<title>` em `ingresso.html`, que podia fazer o navegador interpretar incorretamente o restante da página e resultar em tela branca.
- O link individual do ingresso agora é guardado no armazenamento local do navegador após a inscrição.
- Ao abrir novamente a página do evento no mesmo aparelho/navegador, a seção “Já fez sua inscrição?” permite recuperar o link informando o mesmo WhatsApp.
- Para inscrições pagas, o link pode ser recuperado, mas a página do ingresso continua bloqueada até o pagamento ser confirmado; depois, basta atualizar a página.
- Administração de criação e edição permite marcar visualmente os tamanhos PP, P, M, G, GG e XGG.
- O participante seleciona o tamanho no formulário, e essa informação fica salva na inscrição e aparece na lista de pagamentos do administrador.
- Texto da opção de QR foi corrigido para não mencionar envio por e-mail.

## Limitação importante
A recuperação do link é feita no mesmo aparelho e navegador, porque o token individual é guardado localmente. Se o participante trocar de aparelho, limpar os dados do navegador ou usar navegação anônima, deverá guardar/copiar o link individual ou pedir ajuda à organização. Não existe recuperação segura entre aparelhos sem um canal de verificação de identidade (por exemplo, e-mail ou SMS).

## Teste recomendado
1. Publique o deploy.
2. Crie um evento de teste, ative QR e adicione a imagem da camisa.
3. Marque os tamanhos disponíveis.
4. Faça uma inscrição gratuita, selecione um tamanho e conclua.
5. Feche a página, abra novamente o mesmo link do evento no mesmo navegador, informe o WhatsApp e recupere o ingresso.
6. Teste o link em `ingresso.html`; depois teste inscrição paga e confirme o pagamento no painel antes de atualizar o ingresso.
