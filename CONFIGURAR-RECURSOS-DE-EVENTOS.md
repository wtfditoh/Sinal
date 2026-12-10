# Recursos novos da aba Eventos

## 1. Imagens, camisa e avisos
- Na criação/edição do evento, a imagem principal continua sendo a capa.
- A galeria aceita várias imagens enviadas de uma vez ou URLs, uma por linha (até 12).
- A camisa oficial é opcional e aceita upload ou URL.
- Os avisos são exibidos na página pública, um por linha (até 20).
- Os campos são opcionais; eventos antigos continuam funcionando sem eles.

## 2. Comprovante e QR Code sem e-mail
1. No cadastro/edição do evento, marque **Ativar controle de entrada por QR Code**.
2. O e-mail do participante passa a ser opcional; não é necessário configurar Resend nem domínio próprio.
3. Ao concluir a inscrição, o participante verá a seção **Suporte e comprovante**, com um botão **Gerar comprovante** para cada pessoa inscrita e a opção de copiar o link individual.
4. O ingresso pode ser aberto e baixado como imagem PNG com a identidade SINAL, QR Code centralizado e nome do participante.
5. Em eventos pagos, o ingresso fica liberado assim que a equipe confirmar o pagamento. O participante deve guardar o link individual apresentado ao concluir a inscrição.
6. O link individual é privado: não o compartilhe publicamente. Se a pessoa perder o link, a organização precisará ajudá-la a recuperar o acesso.

O QR Code contém apenas um identificador aleatório, sem telefone ou e-mail. Cada código só libera uma entrada; uma segunda leitura informa que já foi utilizado.

## 3. Link do leitor para responsáveis
1. Depois de ativar o controle de entrada, abra o evento no painel **Gerenciar eventos**.
2. Clique em **Link do leitor QR**.
3. Envie o link copiado somente aos responsáveis pela entrada.
4. Eles abrem o link no celular, permitem o uso da câmera e leem os ingressos.

O link é uma credencial privada e permanece igual para toda a equipe. Clicar em **Copiar link do leitor** apenas recupera e copia o link atual; ler ingressos não expira nem revoga o acesso. Somente o administrador pode usar **Revogar / gerar novo** para invalidar o link anterior e criar outro. Cada QR Code só libera uma entrada; uma segunda leitura informa que já foi utilizado.

## 4. Compartilhamento no WhatsApp
Os botões **Copiar link** e **WhatsApp** usam `/evento/ID`, uma rota de prévia com Open Graph. Ela apresenta a capa, o nome e a descrição e depois encaminha a pessoa para a inscrição.

## Observações de implantação
- As funções de prévia e validação usam a configuração `FIREBASE_SERVICE_ACCOUNT` já utilizada pelas funções Netlify do projeto.
- A prévia do WhatsApp é uma rota dinâmica do Netlify; teste após o deploy. O WhatsApp pode manter a prévia antiga em cache por algum tempo.
- Não é necessário configurar serviço de e-mail ou domínio próprio para gerar os ingressos.

## Atualização do comprovante sem Resend
Se você já aplicou a versão anterior que enviava por e-mail, apague do projeto o arquivo antigo `netlify/functions/enviar-comprovante.js`. Esta versão não usa mais essa função nem exige `RESEND_API_KEY` ou `RESEND_FROM` no Netlify.
