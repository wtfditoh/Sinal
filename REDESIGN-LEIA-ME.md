# SINAL — nova interface

O projeto completo foi atualizado, não apenas uma proposta visual. Os arquivos originais, as funções Netlify, as regras Firestore e a configuração Firebase continuam no pacote.

## O que mudou

- **Identidade:** azul-marinho, violeta e verde-água preservados; superfícies mais limpas, tipografia organizada, contraste e espaçamento consistentes.
- **Navegação:** menu lateral nas telas internas em computadores maiores; barra inferior no celular. Os mesmos destinos continuam disponíveis.
- **Início:** apresentação mais clara do próximo culto, preparativos, escalas e atalhos.
- **Cultos:** novo cabeçalho, resumo de publicações, cards em duas colunas no desktop e uma no celular. A área de formulários dos líderes permanece ligada ao fluxo de solicitações.
- **Escala:** calendário dentro de uma superfície própria; lista de pessoas, confirmação, recusa, rodízio e download preservados.
- **Criar e Equipe:** novos cards de navegação com ícones e descrição dos recursos.
- **Biblioteca, Cartazes, Comunidade, Métricas e Eventos:** cabeçalhos, abas, resumos, estados vazios, cards e controles padronizados.
- **Estúdio:** nova apresentação dos controles de upload e IA, com retorno para o espaço criativo.
- **Administração:** visual alinhado ao app. No celular, a barra de seções rola horizontalmente e permite acessar inclusive as configurações.
- **Login e cadastro:** nova composição editorial no desktop e adaptação para o celular.
- **Ações de adicionar:** movidas para o cabeçalho para não cobrir cards e formulários.
- **Acessibilidade:** zoom liberado, nomes acessíveis nos controles, suporte a teclado, foco nos diálogos e respeito à preferência de movimento reduzido.

## Formulário dos líderes

A tela pública foi reconstruída com a identidade do SINAL:

- introdução própria e layout de duas colunas no computador;
- apresentação vertical no celular;
- progresso, porcentagem e indicação das oito etapas;
- nome, pregador, tema, versículo, duas fotos, algo especial e revisão;
- perguntas opcionais continuam puláveis;
- seleção, envio, troca e remoção de fotos continuam disponíveis;
- revisão com botões de correção;
- letra maior mantida;
- telas de carregamento, link indisponível, já respondido, erro e sucesso mantidas;
- foco na pergunta ao mudar de etapa, sem abrir automaticamente o teclado do celular;
- a gravação e a notificação continuam no controlador original de envio.

## Publicar no projeto existente

1. Faça um backup ou crie uma branch antes de substituir os arquivos.
2. Extraia este ZIP e substitua o conteúdo do projeto pelos arquivos da pasta **Sinal-main**, incluindo os novos arquivos CSS e JavaScript. Não copie apenas o CSS.
3. Faça o deploy pelo fluxo que você já usa no Netlify. Mantenha as mesmas variáveis de ambiente, o mesmo projeto Firebase e as mesmas regras Firestore.
4. Não é necessário recriar coleções nem migrar os dados para aplicar este redesign.
5. Reabra o app após o deploy. O cache foi versionado para a nova interface. Se algum aparelho mantiver uma tela antiga, feche e abra o app ou atualize a página.
6. Valide uma conta de administrador, uma de membro e uma de visitante no ambiente publicado.

O arquivo **LEIA-ME.md** original continua explicando as variáveis e integrações do projeto. Os módulos antes embutidos em algumas páginas agora estão em arquivos separados; esses arquivos também precisam ir para o deploy.

**Não abra os HTMLs por duplo clique para testar as integrações.** O app usa módulos JavaScript e recursos do servidor; teste pelo site publicado ou por um servidor local de desenvolvimento.

## Verificação feita

- As 21 páginas foram carregadas em navegador com serviços Firebase/Netlify simulados.
- Larguras de 1440, 390 e 320 pixels: sem transbordamento horizontal acima da tolerância de 1 pixel.
- Nenhum identificador original de elemento foi perdido e nenhum arquivo original foi excluído.
- Referências locais de CSS e JavaScript conferidas.
- Sintaxe dos 50 arquivos JavaScript da raiz conferida como módulos.
- Fluxos de formulário, upload simulado, revisão, correção, envio simulado, login visual, calendário, perfil, modais, navegação administrativa e abas do Estúdio exercitados.

Veja **VERIFICACAO-UI.md** para o escopo detalhado.

**Limite importante:** os testes não acessaram nem alteraram o banco real da igreja. Login real, permissões, armazenamento de fotos, envio de push, geração por IA, persistência, QR do modo TV e funcionamento offline precisam ser conferidos depois do deploy. Preservar a implementação não equivale a testar essas integrações em produção.
