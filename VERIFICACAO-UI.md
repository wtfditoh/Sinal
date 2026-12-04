# SINAL — verificação da nova interface

## Ambiente e limites

Testes de interface em Chromium, com serviços Firebase e Netlify substituídos por respostas simuladas no navegador. Não houve acesso ou alteração no banco real da igreja. As respostas simuladas não fazem parte do app entregue.

## Telas e responsividade

| Tela | 1440 px | 390 px | 320 px | Erros de execução |
|---|---|---|---|---|
| index | OK | OK | OK | Nenhum |
| cadastro | OK | OK | OK | Nenhum |
| inicio | OK | OK | OK | Nenhum |
| dashboard | OK | OK | OK | Nenhum |
| escala | OK | OK | OK | Nenhum |
| criar | OK | OK | OK | Nenhum |
| equipe | OK | OK | OK | Nenhum |
| cartazes | OK | OK | OK | Nenhum |
| logos | OK | OK | OK | Nenhum |
| metricas | OK | OK | OK | Nenhum |
| eventos | OK | OK | OK | Nenhum |
| comunidade | OK | OK | OK | Nenhum |
| checklist | OK | OK | OK | Nenhum |
| estudio | OK | OK | OK | Nenhum |
| admin | OK | OK | OK | Nenhum |
| formulario | OK | OK | OK | Nenhum |
| agenda | OK | OK | OK | Nenhum |
| tv | OK | OK | OK | Nenhum |
| landing | OK | OK | OK | Nenhum |
| manutencao | OK | OK | OK | Nenhum |
| logo | OK | OK | OK | Nenhum |

As larguras foram medidas no DOM, com tolerância de 1 pixel. As telas principais também passaram por revisão visual; páginas auxiliares foram verificadas estruturalmente.

## Fluxos exercitados

- Nome obrigatório: validado.
- Foto do pregador: seleção, upload simulado e remoção.
- Oito etapas, opcionais puláveis e revisão de sete respostas: validados; texto escapado.
- Correção na revisão preserva os outros campos.
- Letra maior: classe e aria-pressed funcionando.
- Envio: payload conferido e tela de sucesso exibida (persistência simulada).
- Estados de link ausente e já respondido.
- Cultos: três cards reais, contadores, acordeão por teclado, abrir/fechar modal de formulário.
- Novo culto e detalhes por teclado preservados.
- Perfil: abertura e fechamento.
- Escala: mês anterior/próximo e modal de nova escala.
- Admin: troca de seção e prévia da notificação.
- Estúdio: abas IA e upload.
- Login: mostrar/ocultar senha.
- Admin no celular: acesso a todas as seções, inclusive Configurações.
- Nova ação no cabeçalho: posição medida, sem botão flutuante sobre os formulários.

## Preservação do projeto

- 79 arquivos originais mantidos; nenhum excluído.
- Todos os identificadores originais de elementos HTML mantidos.
- Referências locais de folhas de estilo e scripts conferidas.
- Sintaxe dos 50 JavaScript da raiz validada como módulos.
- Funções Netlify, regras Firestore e configuração Firebase mantidas.
- Removidos manipuladores executáveis embutidos em atributos; os comportamentos de imagem e download passaram para eventos JavaScript.
- Os módulos antes embutidos em páginas agora são arquivos externos, sem retirar a lógica correspondente.

## Validar após publicar

- Autenticação real e permissões de administrador, membro e visitante.
- Gravação real de culto, escala, solicitação e resposta.
- Confirmação e recusa de escala; rodízio automático.
- Upload real de imagens com as variáveis Netlify configuradas.
- Push, autorização de notificações e registro de dispositivos.
- Geração de texto no Estúdio e operações administrativas que dependem do servidor.
- Download de imagens, imagem compartilhável da escala e QR do modo TV.
- Cache PWA/offline e retomada no aplicativo instalado.

A preservação da implementação não significa que essas integrações foram testadas em produção.
