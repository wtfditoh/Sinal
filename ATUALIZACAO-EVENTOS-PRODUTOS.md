# SINAL — atualização do módulo de eventos e produtos

## O que muda

- O cadastro e a edição deixam de pedir listas em formato `Nome | Preço | Vagas`.
- Ingressos, programação e perguntas frequentes passam a ser criados em cartões com campos separados.
- O organizador pode cadastrar produtos com preço, estoque e descrição.
- Uma opção de inscrição pode ser um ingresso normal, um combo/kit com produtos incluídos ou uma opção de compra de produtos sem acesso ao evento.
- Na inscrição, o participante escolhe quantidades de ingressos e de produtos. O total Pix inclui os produtos extras.
- Cada participante com acesso recebe seu próprio QR Code. Os produtos de um combo ficam vinculados ao QR Code de cada participante.
- Produtos adicionais comprados junto com ingressos ficam vinculados ao primeiro QR Code do pedido. A página de inscrição avisa isso ao comprador.
- Para comprar somente produtos, o formulário cria um pedido com um QR Code de retirada, sem contar como vaga/participante do evento.
- O leitor tem uma operação separada chamada **Retirar produtos**. Ela mostra os itens e registra a retirada de todos os produtos vinculados àquele QR Code de uma vez. Entrada e retirada continuam independentes.
- A confirmação de pagamento de um pedido atualiza todos os participantes daquele pedido.
- O estoque é reservado na criação do pedido, inclusive enquanto o Pix aguarda confirmação. Ao excluir uma inscrição antes da retirada, as unidades ainda não entregues voltam ao estoque.
- A edição do evento preserva o estoque mais recente se uma compra acontecer enquanto o modal de edição estiver aberto.

## Arquivos

- `admin.html`
- `admin.js`
- `admin-eventos.js`
- `admin-eventos.css`
- `evento-campos.js` (novo)
- `inscricao.html`
- `inscricao.js`
- `inscricao.css`
- `ingresso.html`
- `ingresso.js`
- `ingresso.css`
- `ler-qr.html`
- `ler-qr.js`
- `ler-qr.css`
- `sw.js`
- `netlify/functions/criar-inscricao-evento.js` (novo)
- `netlify/functions/validar-ingresso.js`
- `netlify/functions/dados-ingresso.js`
- `netlify/functions/gerenciar-inscricao.js`

## Implantação

1. Extraia o ZIP na raiz do repositório, mantendo as pastas e caminhos.
2. Faça commit e push para o GitHub.
3. Aguarde o deploy do Netlify.
4. No painel do SINAL, edite um evento de teste e salve. Se houver produtos ou combos, o controle por QR Code é ativado automaticamente.
5. Em **Eventos**, gere/copiei o link do leitor para a equipe.
6. Faça um teste com um evento de teste: ingresso normal, combo, produto extra, compra somente de produtos, confirmação de pagamento, entrada, retirada de produtos e exclusão de uma inscrição pendente.

Não há nova variável de ambiente. A função nova usa a mesma `FIREBASE_SERVICE_ACCOUNT` já usada pelas demais funções Netlify.

## Observações importantes

- A retirada de produtos é confirmada em uma única ação por QR Code; esta versão não faz entrega parcial de uma linha de produtos.
- Produtos extras do pedido ficam no QR Code do primeiro participante. Produtos incluídos em combos ficam no QR Code de cada participante.
- Produtos genéricos usam estoque total. Os tamanhos PP/P/M/G/GG/XGG já existentes para camisa continuam funcionando no fluxo antigo de camisa; não há controle de estoque separado por tamanho no catálogo genérico.
- Pedidos pagos/pendentes só liberam a entrada e a retirada depois que a equipe confirma o pagamento, como já acontecia com os ingressos.
- O código foi verificado sintaticamente com Node.js. Isso não substitui teste real no Firebase/Netlify após o deploy.
