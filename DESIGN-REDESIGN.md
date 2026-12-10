# Flow Dashboard — decisões de interação

## Diagnóstico do código (4 nov. 2026)

O aplicativo usa React/TypeScript em duas janelas Tauri: `main` e `mini-timer`. A página Flow mantém `useTimer`, com timestamps em `localStorage`; o backend grava sessões em `sessions.jsonl`. Scripts locais controlam lazer, sono, ambiente e ritual. Cinco áreas principais continuam acessíveis; Sessões é uma área adicional de registros.

Problemas de maior impacto encontrados na implementação existente:

1. O Flow era desmontado ao navegar. Isso suspendia o processamento da conclusão do timer e dos comandos remotos do mini timer.
2. O início mostrava a contagem antes de `start_session` confirmar o registro. Uma falha podia criar um timer sem sessão.
3. O modo imersivo podia parar só o relógio, deixando a sessão no backend ativa.
4. O status do lazer transformava erro de leitura do script em `active: false`, comunicando um estado que não havia sido confirmado.
5. O anel recebia um valor de cor CSS inválido (`var()` com tripla RGB sem `rgb()`), e o tempo mudava para amarelo/vermelho conforme se aproximava de zero, mesmo sem condição de erro.
6. Textos auxiliares de 11 px e a cor Tokyo Night original de comentário tinham legibilidade baixa. Pulsos contínuos e “dias limpos” acrescentavam estímulo e julgamento sem ajudar uma decisão.

Esses pontos foram confirmados pelo código. A hipótese de que a nova hierarquia reduz o tempo até o início de uma sessão precisa de observação de uso; nenhum dado de comportamento foi coletado.

## Arquitetura e princípios

Flow responde “qual é a próxima ação e quanto tempo resta?”. A microtarefa e o início ficam juntos no estado ocioso. Durante a sessão, tarefa, tempo e controles dominam; respiração, ambiente e histórico ficam disponíveis sob demanda. Sessões conserva registros. Leisure apresenta modo, duração e status confirmado pelo script. Relatórios mostra registros de trabalho e lazer separadamente. Sono distingue agendamento de execução. Ajustes agrupa preferências e diagnósticos. O mini timer consulta o mesmo estado persistido, com mutações encaminhadas à janela principal/backend.

O padrão visual é Tokyo Night com cores semânticas, texto secundário legível, foco visível, controles com rótulos e movimento reduzido. Azul indica ação e progresso do timer. Amarelo e vermelho ficam reservados para condições concretas de atenção e erro. Métricas de lazer descrevem registros; não avaliam o usuário.

| Elemento | Ação e comportamento | Contexto e hierarquia | Feedback, exceção e validação |
| --- | --- | --- | --- |
| Campo + “Começar foco” | Registrar uma próxima ação e iniciar | Flow ocioso; ação principal | Contagem só após confirmação da sessão; erro visível; teclado Enter; validar com falha simulada do backend |
| Tempo + tarefa | Consultar estado e voltar ao trabalho | Flow ativo e mini timer; destaque alto | Mesmo timestamp, pausa explícita e rótulo; testar troca de página e reabertura |
| “Encerrar sessão” | Interromper conscientemente | Flow e imersivo; ação secundária | Encerramento confirmado antes de parar o relógio; erro visível; testar backend indisponível |
| Seleção de lazer | Escolher modo e duração | Leisure antes do início | Status só após resposta do script; erro de consulta explícito; testar script ausente |
| Métricas | Interpretar ocorrências | Relatórios, sem competir com Flow | Rótulos descritivos e estado vazio; conferir registros e agregações |
| Avisos de sono | Entender próximo horário | Sono, apresentação estável | Horário proveniente do status real; conferir timer do systemd |
| Ajustes | Controlar preferências | Uso ocasional | Prévia de tema, salvar confirmado, reversão ao sair sem salvar; testar persistência |

## Validação e limites

`npm run lint`, `npm test` (83 testes), `npm run build`, `cargo build -q` e `cargo test -q` (37 testes) passaram. O build do Vite avisa que o pacote Recharts excede 500 kB; é um custo de carregamento a avaliar. `npm run tauri dev` não iniciou: o sandbox rejeitou a abertura de `127.0.0.1:1420` com `EPERM`. O binário compilado e uma tentativa sob Xvfb não conseguiram inicializar GTK. Os cinco scripts esperados estão presentes e executáveis; a consulta real do lazer falhou porque `sudo` é bloqueado pelo ambiente, e a consulta real do sono falhou porque o barramento de usuário do systemd está inacessível. O backend agora propaga falhas de status de lazer, inclusive código de saída diferente de zero, para impedir que a interface mostre “inativo” sem confirmação. Assim, capturas visuais, operação real sob GNOME/Wayland, integração com bandeja, atalhos, scripts e systemd permanecem sem validação manual nesta execução. Verificar esses fluxos no desktop é a próxima etapa necessária. A pesquisa citada orienta escolhas de projeto; não comprova uma mudança de hábito causada por esta versão.

### Retomada com permissão gráfica

Com a execução fora do sandbox, `npm run tauri dev` iniciou o Vite na porta 1420 e compilou o binário. Uma instância instalada já estava ativa; o plugin de instância única encaminhou a abertura para ela, então a nova instância de desenvolvimento terminou. `gnome-screenshot` falhou ao capturar o compositor Wayland e também ao recorrer a X11, sem gerar imagem. A consulta real `leisure-mode.sh status` confirmou modo inativo e concluiu com código 0. `sleep-manager status` concluiu com código 0 e mostrou nenhum timer de desligamento agendado. Isso substitui as limitações anteriores sobre acesso a `sudo` e ao barramento de usuário, mas ainda não valida a aparência ou os fluxos interativos da versão de desenvolvimento. Para isso, é preciso inspecionar a janela da versão recém-compilada em uma sessão gráfica que permita captura ou interação.

### Validação visual isolada e correções

Uma segunda sessão DBus com Xvfb e `GDK_BACKEND=x11` permitiu executar o binário recém-compilado. Foram inspecionadas capturas das seis telas (Flow, Sessões, Leisure, Relatórios, Sono e Ajustes). Sono foi corrigida para manter a saída bruta do serviço sob “Detalhes técnicos”. Para testar sem alterar registros reais, outra instância usou `HOME` temporário. Nela, iniciar foco abriu o mini timer automaticamente; pausar, retomar e encerrar pelo mini timer sincronizaram as duas janelas e fecharam o registro. A captura [foco-e-mini-timer.png](docs/visual-validation/foco-e-mini-timer.png) registra o estado ativo corrigido.

Esses testes encontraram e corrigiram: mini timer com altura inicial insuficiente, percentual de progresso invertido, tempo principal pequeno, painel duplicado da sessão ativa, divergência de um segundo ao pausar e rótulo que confundia sessão encerrada manualmente com sessão concluída pelo tempo. Após as correções, lint, 83 testes frontend, build Vite, 37 testes Rust, build Cargo e `git diff --check` passaram.

Permanece uma limitação de plataforma: a captura disponível veio de Xvfb/X11. Não foi possível automatizar inspeção visual do compositor GNOME/Wayland real, nem executar ações reais de bloqueio de sites ou agendamento de desligamento sem alterar o sistema do usuário. A implementação trata posição e “sempre no topo” do mini timer como dependentes do compositor. Essas condições ainda exigem uma verificação no desktop real; portanto, não há evidência para afirmar 100% de validação em Wayland ou mudança comportamental observada.

### Refinamento visual

O sistema visual passou a aplicar tokens de tipografia como tamanho real em vez de cor, o que corrige textos reduzidos e inconsistentes nas telas. A navegação recebeu rótulo de contexto, superfícies perderam sombras redundantes, o contraste do tema claro foi ajustado e os chips de estado passaram a manter o indicador e o texto em dimensões separadas. Flow, Sessões, Lazer, Relatórios, Sono e Ajustes foram revisadas em um display isolado. Os relatórios agora usam uma lista de distribuição por modo, com nome e quantidade, no lugar do gráfico de rosca; Lazer separa seleção do estado confirmado pelo script; e conteúdo recolhido deixa de participar de teclado e leitura visual.
