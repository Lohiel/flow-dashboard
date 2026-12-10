# Evolução do registro de tempo

## Referências consultadas

- https://support.toggl.com/en-us/article/toggl-track-desktop-app-for-windows-5w1y5/ — descrição, início, navegação por teclado e continuação no histórico.
- https://docs.toggl.com/toggl-2-0-desktop-app — ações rápidas e atribuição do tempo ao dia correto; a documentação atual descreve Windows/macOS, não um contrato de integração Linux.
- https://toggl.com/features — acompanhamento manual e relatórios pessoais adaptados ao escopo local.
- A imagem indicada não foi obtida pelo navegador; o media toolkit redirecionou para About Us. Não são declarados como referências visuais inspecionadas nesta etapa.

## Diagnóstico e decisões

| Prioridade | Evidência | Mudança | Risco e validação |
| --- | --- | --- | --- |
| P0 | Leitura ignorava JSON inválido; uma gravação posterior apagaria as linhas ignoradas | Recusar mutação de arquivo malformado, preservar bytes originais e propagar erro de fsync | Teste Rust com arquivo isolado corrompido |
| P1 | Relatório atribuía toda sessão ao dia de início | Recortar por intervalos diários e somar a parcela efetivamente dentro de hoje/semana | Teste de sessão atravessando meia-noite |
| P2 | Flow tinha início regressivo, sem caminho de registro crescente claro | Modo Cronômetro/Foco, categoria e tag opcionais, sugestões locais, histórico aberto | Testes de início manual e falha de persistência |
| P2 | Cronômetro ativo competia com um regressivo ocioso | Exibir regressivo apenas quando ativo; atividade manual mostra tempo crescente | Build TypeScript e regressão |

O modelo existente `sessions.jsonl` permanece a fonte de atividades. Iniciar uma atividade manual cria `origem=manual`; o foco cria `origem=flow` no mesmo arquivo. Categoria reutiliza `trilha`; uma tag reutiliza `tag`. Não foram adicionados armazenamento, dependências ou serviços externos. O regressivo continua planejando o bloco; o registro persistido mede início até encerramento e inclui pausas/suspensão. A interface explicita isso; esse total não demonstra concentração efetiva. Não há marcador persistido que prove conclusão pelo limite planejado nos registros antigos.

O cronômetro inicia com descrição opcional; categoria e tag não exigem um formulário separado. O histórico permite continuar uma atividade quando não há outra ativa; edição detalhada e exclusão continuam em Sessões. Os scripts de lazer e sono mantêm seus contratos. O atalho interno registrado pelo Tauri continua Ctrl+Shift+F; Super+Shift+F depende da configuração externa GNOME/arquivo-sinal já existente.

## Limitações conhecidas

Validação executada neste incremento: 86 testes frontend, 38 testes Rust, TypeScript/build Vite, ESLint e `git diff --check` passaram. O Vite conserva o aviso de tamanho do pacote Recharts (aproximadamente 542 kB). Os testes novos usam mocks e arquivos temporários. A composição nova do cronômetro ainda precisa de revisão visual na sessão desktop.

- O regressivo ainda usa localStorage; a atividade crescente recupera timestamps do backend. Migrar o regressivo para uma sessão persistida com identidade explícita continua necessário para eliminar toda dependência da janela principal.
- Durações são wall clock: suspensão e pausa do regressivo integram o registro. Alterações do relógio para trás são limitadas a zero; não existe medição de atenção.
- A consulta do relatório mantém o intervalo existente por início da sessão; registros que começaram antes desse intervalo precisam de uma futura consulta por sobreposição.
- Nenhuma operação destrutiva real de `/etc/hosts` ou systemd foi executada. Capturas anteriores documentam a etapa de redesign, não a nova composição deste incremento.
