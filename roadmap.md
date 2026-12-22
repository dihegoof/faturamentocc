# Tarefas
- [x] Primeiro cadastro vira admin; admin cria usuários com senha no painel.
- [x] Faturamento: busca central, histórico em faixa por dias, Carga de franquia sem DT, cópia em um clique, título da carga, bloqueio em tempo real, botão Ações, status no card, carta de correção.
- [x] Remessa: faixa com cargas do dia, destino sem prefixos (SPAL).
- [x] Cores de card por status, sem pills.
- [x] V2: histórico por dia com seletor 3/5/15/30d e período; fonte IBM Plex; NF/ordens em etiquetas com salvamento automático; CT-e com e-mails por transportadora, cópia fixa, novo texto e várias cargas no mesmo e-mail; Finalizada única com/sem saída; MB só na Remessa por caixas; Painel com clientes, e-mails de CT-e, produtos e usuários; admin acessa todas as telas.
- [x] E-mail de importação em texto puro, SKUs da mesma carga juntos e linha em branco entre cargas.
- [x] Excluir devolução na lista usada pelo app e aproveitar o SKU identificado pelo parser da NFD.
- [x] Olho ao lado do DT antigo abre verso animado, vermelho claro e somente leitura da carga.
- [x] NFD: vincular cliente pelo CNPJ emitente, aceitar natureza Devolução/Dev. e relacionar produtos pela descrição.
- [x] Troca de DT: alternar antigo/atual no mesmo campo, mantendo o olho e o restante do card.
- [x] Importação por texto na Remessa com barra de progresso igual à da agenda.

- [x] Retirar cabeçalho extra do verso e manter alternância pelo DT.
- [x] Restaurar alerta de paletes e abrir histórico por placa pelo baú.
- [x] Aplicar série -2 nas NFs sem série e preservar na cópia.
- [x] Importação de franquia: localizar o código do cliente pela sigla do centro ou pelo nome do destino.
- [x] Confirmar liquidação e atualizar imediatamente a cor dos cards do lote.
- [x] Aplicar atualizações em tempo real sem recarregar a lista a cada clique ou foco da janela.
- [x] Abrir cargas liquidadas para consulta completa, mantendo todas as edições desabilitadas.
- [x] Avisar por som o Faturamento sobre importações da Remessa e a Remessa sobre erros marcados pelo Faturamento.
- [x] Faturamento e Remessa: som somente com ícone e ações no menu ⋮ ao lado de Sair.
- [x] Bloquear centro/nome de destino divergentes na importação da Remessa e apenas avisar divergência válida contra a agenda.
- [x] Centralizar os textos visíveis e os modelos de e-mail em `src/lib/messages.ts`, com marcadores para dados variáveis.

- [x] Separar a tela compartilhada de login das rotas para eliminar o aviso LoginPage, preservando a proteção existente.

- [x] Acelerar agenda em lotes transacionais, preservando verificações, progresso e tempo real; testes e conferência na tela com gravações simuladas aprovados.

- [x] Remover o e-mail da conta logada de Para e Cc nos quatro fluxos de e-mail, preservando os grupos; testes com destinatários e abertura simulada aprovados.
- [x] Incluir os membros de todos os grupos marcados para receber a importação da Remessa, inclusive os dois e-mails da Torre, nos fluxos por texto e franquia.
- [x] E-mail da Remessa: preservar as células coladas sem barras, usar quebra suave entre SKUs e separar cargas em blocos.

- [x] Ajustar devoluções: nove tipos de produto, copo MB/50 caixas, referência opcional, natureza abreviada e quantidades; cinco PDFs conferidos no navegador sem gravações.
