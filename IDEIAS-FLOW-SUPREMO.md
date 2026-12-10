# IDEIAS — FLOW SUPREMO + SALA BRANCA
## Motor de ideas para o Flow Dashboard e o ambiente Ubuntu
Criado: 18/10/2026 · Influências: Rian Doris / Flow Research Collective + psicologia comportamental estilo Sala Branca (Ayanokoji)
Status: IDEIAS — nada disto está implementado. Cada ideia traz a base concreta para implementação futura.

---

## 0. PRINCÍPIOS-REITOR (os 5 axiomas)

1. **Ambiente > força de vontade.** A Sala Branca não confia em disciplina: ela projeta o ambiente
   para que o comportamento desejado seja o caminho de menor resistência. Toda ideia abaixo remove
   decisão no momento de execução — a decisão foi tomada ontem, pelo sistema.
2. **O ciclo de flow é uma unidade de treino.** Struggle → Release → Flow → Recovery (Rian Doris).
   Quem treina só o "bloco de 50min" treina metade do ciclo. A struggle é fisiológica
   (hipofrontalidade transitória descendo), não sinal de tarefa errada.
3. **Consequência objetiva > motivação.** Créditos, custos e perdas concretas. O eu das 15h
   não negocia com o eu das 8h.
4. **Medir antes de otimizar — e mudar UMA coisa por semana.** Otimizar o sistema é a
   procrastinação mais sofisticada que existe (a meta-armadilha). O relatório semanal propõe
   exatamente 1 mudança. Kaizen, não revolução.
5. **Zero autoengano.** O dashboard é um espelho frio, não uma torcida. Métrica que não muda
   comportamento é métrica de vaidade — cortada na revisão semanal.

---

## 1. INVENTÁRIO — O QUE JÁ EXISTE (base para não duplicar)

Dashboard (Tauri v2 + React + TS, Tokyo Night):
- Páginas: Flow, Leisure, Sleep, Triggers, Settings
- Comandos Tauri: get/add_flow_sessions, read/write_micro_task, triggers, leisure
  (start/stop/status), sleep_manager, run_env_reset, ritual_entrada, watcher (diagnóstico)
- Hooks: useBreathing, useTimer, useData (polling 10–15s)

Scripts (~/.local/bin):
- flow-start.sh — protocolo de entrada 5min (env-reset → box breathing → gum goal →
  checklist → watson start + break-reminder)
- break-reminder.sh — 50/10, pausa longa a cada 4 ciclos
- leisure-mode.sh — /etc/hosts + timer + brown noise + aviso 1min antes
- revisar-gatilhos.sh, env-reset.sh, sleep-manager, add-focus-blocks.sh, watson (time tracking)

Dados: ~/.local/share/leisure-mode/ (triggers.log, leisure-mode.log, current-micro-task.txt)

OBS: a ponte Tauri→JS não recebe emit/listen (Tauri 2.12) — qualquer feature nova de tempo real
usa o polling do useData como fonte de verdade.

---

## 2. AS IDEIAS (priorizadas por ROI)

### A. MOTOR DE CICLO DE FLOW — as 4 fases explícitas ★★★
**Conceito.** O bloco de 50min deixa de ser um retângulo e vira um ciclo com coaching por fase:
- STRUGGLE (0–15min): banner "isto é fisiológico, não desista" — proibido trocar de tarefa
- RELEASE (micro-pausa consciente de 2min se flow não chegou aos 20min: respiração, levantar)
- FLOW (usuário marca "entrei no flow" com 1 tecla — ou inferido: sem troca de janela >25min)
- RECOVERY (pós-bloco obrigatório: NSDR/caminhada — sem começar bloco novo sem recovery logado)

**Por quê.** Time-to-flow (minutos até o flow) é A métrica treinável do flow. Quem registra
as fases encurta a struggle semana a semana. Recovery negligenciado = bloco seguinte destruído.

**Base de implementação.**
- Estado: ~/.local/share/flow-sessions/cycle-state.json (fase, t0, task)
- FlowPage: indicador de fase + botão "entrei no flow" (tecla global opcional)
- break-reminder.sh escreve a fase no arquivo a cada transição
- FlowSession ganha campo time_to_flow_min → gráfico de tendência semanal
- Esforço: médio · Impacto: altíssimo (é o coração do produto)

### B. ECONOMIA DE FLOW CREDITS — o lazer custa ★★★
**Conceito.** Blocos de 50min concluídos (validados pelo watson, não por honra) geram créditos.
Leisure mode custa créditos (ex.: 2 créditos por 30min). Saldo zero = `leisure` recusado com
mensagem: "Saldo insuficiente. Flow primeiro." O prazer vira salário, não direito automático.

**Por quê.** Pre-commitment estilo Sala Branca: consequência objetiva e reversível. Mata o
"leisure compulsivo" sem proibições — o custo só existe porque o trabalho existiu.

**Base de implementação.**
- Ledger: ~/.local/share/leisure-mode/credits.json (saldo, entries[], regra de ganho)
- leisure-mode.sh valida saldo antes de abrir (falha clara no stderr)
- FlowPage/LeisurePage: saldo visível + extrato
- Regra inicial: 1 crédito por bloco concluído · 30min de lazer = 2 créditos
- Esforço: baixo-médio · Impacto: alto

### C. AUTÓPSIA DE GATILHOS + IF-THEN ★★☆
**Conceito.** Hoje o gatilho é logado e esquecido. Virar autópsia: cada gatilho recorrente exige
uma intenção de implementação ("SE <gatilho> ENTÃO <ação concreta>") criada na revisão; o
dashboard mede a taxa de recorrência DEPOIS da criação — um gatilho que não morre em 3 semanas
vira mudança estrutural de ambiente (proposta automática no relatório semanal).

**Por quê.** If-then planning (Gollwitzer) é a intervenção com maior evidência para
comportamento automático. Gatilho sem plano é só diário de derrota.

**Base de implementação.**
- TriggerEntry ganha campos: if_then, created_at, occurrences_after_plan
- TriggersPage: heatmap hora×dia dos top-3 gatilhos (recharts) + taxa de recorrência
- revisar-gatilhos.sh: prompt gum para criar o if-then na hora
- Esforço: médio · Impacto: alto

### D. MODO SALA BRANCA — lockdown determinístico de 1 comando ★★★
**Conceito.** `whiteroom on <min>` deixa o ambiente sem UMA variável: DND, hosts no máximo,
dock oculto (just-perfection), workspace única, app em fullscreen, brown noise, timer visível.
E o essencial: **checksum do ambiente** — dump gsettings + lista de janelas antes/depois;
o watcher compara a cada ciclo de polling e alerta violação em tempo real
("AMBIENTE ALTERADO: dock reapareceu"). O ambiente observa você — não o contrário.

**Por quê.** A Sala Branca funciona porque não há variáveis não controladas. Determinismo
ambiental é o que separa "bloquear sites" de "sala de controle".

**Base de implementação.**
- ~/.local/bin/whiteroom.sh (orquestra env-reset + gsettings + hosts + fullscreen)
- Snapshot: dconf dump /org/gnome/ → baseline; watcher.rs compara e notifica violação
- Saída: restauração automática do baseline (mesmo padrão de restore do leisure-mode)
- Esforço: médio · Impacto: altíssimo

### E. HEMINGWAY HOOK — parar no meio para reentrar barato ★★★
**Conceito.** Minuto 40–45 do bloco: o dashboard pergunta "qual é o PRÓXIMO passo?" e instrui
parar no meio de uma frase/tarefa. A próxima sessão abre com a tela de reentrada mostrando
essa nota — a ativação da struggle despenca porque o cérebro já sabe exatamente de onde retoma.

**Por quê.** A struggle é mais pesada na reentrada do que no início. O hook transforma
"código aberto" em rampa de lançamento. Truco de Hemingway, validado por Zeigarnik.

**Base de implementação.**
- FlowSession ganha campo next_hook (texto)
- break-reminder.sh + notificação no min 40; FlowPage mostra hook antes do timer iniciar
- Esforço: baixo · Impacto: alto (melhor custo/benefício da lista)

### F. MAPA DE ENERGIA ULTRADIANA — biological prime time ★★☆
**Conceito.** 2× ao dia (notificação, 3 toques): energia 1–5. Após 2 semanas, heatmap
hora×dia cruzado com o watson (flow real por horário). O motor sugere: "seus picos são
9h–11h e 15h–16h30 — agende deep work ali, admin fora".

**Por quê.** 50/10 assume que todas as horas valem o mesmo. Não valem. Lutar contra o
ritmo circadiano é treinar flow no horário errado.

**Base de implementação.**
- energy.jsonl (timestamp, 1–5) via notificação + atalho global
- Heatmap na FlowPage; correlação simples com add_flow_sessions (script Python)
- systemd timer (não cron — user service, padrão do skill focus-management)
- Esforço: médio · Impacto: médio-alto (composto com o tempo)

### G. TREINO DE TÉDIO + DESCONFORTO CALCULADO ★☆☆
**Conceito.** Passo opcional no ritual-entrada: sentar 5min sem estímulo nenhum (contador na
tela), subindo 1min por semana até 15min. Primeira sessão do dia sem música/consumo.
Cada exposição voluntária ao tédio recalibra o ponto de referência de dopamina — o trabalho
profundo fica relativamente estimulante.

**Por quê.** A Sala Branca treina tolerância deliberadamente. A capacidade de ficar entediado
sem fugir É a capacidade de entrar em flow em tarefas chatas.

**Base de implementação.**
- Estender ritual-entrada.sh (passo gum choose, contador, boredom.log)
- Streak de aderência na FlowPage
- Esforço: baixo · Impacto: médio (composto)

### H. PISTAS CONDICIONADAS — o ritual idêntico condiciona flow ★★☆
**Conceito.** Mesmo som (brown noise já existe), mesma luz, mesmo objeto na mesa, mesma bebida
— sempre. O dashboard mede "aderência de pistas %" (streak de rituais idênticos) e cruza com
time-to-flow da ideia A. Hipótese a validar: pistas consistentes = flow mais rápido.

**Por quê.** Condicionamento clássico: estímulos repetidos antes do estado alvo viram
gatilho do próprio estado. É como a Sala Branca induz estados sob demanda.

**Base de implementação.**
- cues.json (playlist, luz, item) · script cue-start tocado no flow-start
- Métrica de consistência no relatório semanal
- Esforço: baixo · Impacto: médio

### I. RELATÓRIO SALA BRANCA SEMANAL — metacognição fria ★★☆
**Conceito.** Domingo 18h: script agrega tudo (watson, sessões, gatilhos, energia, créditos,
pistas, violações do watcher) → markdown no Obsidian + aba nova no dashboard. Estrutura:
fatos frios → o que morreu / o que não morreu → EXATAMENTE 1 mudança para a próxima semana.
Sem elogios. O relatório lê você como o grupo lê Ayanokoji: dados, não narrativa.

**Por quê.** Axiomas 4 e 5. É o loop de controle do sistema inteiro — sem ele, o resto
derapa em otimização infinita.

**Base de implementação.**
- scripts/weekly-white-room.py (agrega os jsonl/json existentes)
- systemd timer domingo 18h → ~/Obsidian/<para>/white-room-YYYY-WW.md
- ReportsPage nova no dashboard (lê o mesmo markdown)
- Esforço: médio · Impacto: altíssimo (multiplicador de tudo)

### J. CAPTURA DE RUÍDO MENTAL — zero open loops ★★★
**Conceito.** Atalho global → popup de 1 linha → arquivo, fecha. Durante o bloco, todo
pensamento intrusivo ("preciso responder X", "ideia de projeto") é capturado em <3s e
voltar. Na pausa (nunca durante), revisa e despacha. Contador: loops capturados vs resolvidos.

**Por quê.** Residência de atenção: cada loop aberto cobra imposto de background. Externalizar
rápido mantém a hipofrontalidade — o custo de "vou lembrar disso depois" é o flow.

**Base de implementação.**
- Atalho GNOME custom (Settings → Keyboard → Custom Shortcuts) → ~/flow-dashboard/scripts/capture.sh
- open-loops.jsonl · revisão guiada na pausa do break-reminder.sh
- Esforço: baixo · Impacto: alto

### K. SENTINELA — watcher de violação em tempo real ★★☆
**Conceito.** O watcher.rs hoje é diagnóstico. Evoluir para sentinela: detecta app proibido
em foco >Xs, DND desligado, hosts alterados, desbloqueio de tela durante sessão ativa →
notificação crítica + violacoes.jsonl + contagem no relatório semanal.

**Por quê.** Violação sem consequência registrada é permissão. O log frio é a testemunha.

**Base de implementação.**
- watcher.rs + whitelist de janelas em SettingsPage
- Integração direta com o checksum do Modo Sala Branca (ideia D)
- Esforço: médio · Impacto: alto

### L. SONO → FLOW — correlação e dose adaptativa ★☆☆
**Conceito.** SleepPage já existe. Cruzar consistência de bedtime × time-to-flow × minutos
em flow. Score de sono baixo NÃO cancela a sessão — adapta a dose: tarefa 4% mais fácil,
não dia perdido (challenge-skill balance dinâmico).

**Base de implementação.**
- Correlação de Pearson em script sobre sleep-manager logs + sessões
- Sugestão de dose no flow-start ("ontem dormiu 5h30 → primeira tarefa -1 nível")
- Esforço: baixo-médio · Impacto: médio

---

## 3. ARQUITETURA DE DADOS PROPOSTA (consistente com o que existe)

```
~/.local/share/leisure-mode/          # já existe
  triggers.log · credits.json (B) · violacoes.jsonl (K)
~/.local/share/flow-sessions/         # novo
  cycle-state.json (A) · sessions.jsonl (E: next_hook, A: time_to_flow)
  energy.jsonl (F) · boredom.log (G) · open-loops.jsonl (J)
~/.config/flow/                       # novo: cues.json (H), whiteroom baseline (D)
~/Obsidian/<para>/white-room-YYYY-WW.md  (I)
```
Regras: append-only nos .jsonl (mesma filosofia do triggers.log) · tudo legível pelo Tauri via
storage.rs · polling useData como ponte (emit/listen não chega ao JS — Tauri 2.12).

## 4. ROADMAP SUGERIDO

- **Fase 1 — núcleo do ciclo (maior ROI, ~1 semana):** E (hook) → J (captura) → A (fases) → D básico
- **Fase 2 — consequência e vigília:** B (créditos) → K (sentinela) → G (tédio)
- **Fase 3 — inteligência do sistema:** F (energia) → C (autópsia) → H (pistas) → L (sono) → I (relatório)

## 5. ANTI-PADRÕES (o que NÃO fazer)

- Métrica de vaidade: streak bonito que não muda comportamento — cortar na revisão semanal
- Over-engineering do dashboard: trabalhar NO dashboard é procrastinar COM o dashboard
  (regra: mudanças de sistema só via relatório semanal, ideia I)
- Pausa com tela: recovery com scroll = recuperação falsa (dopamina sobe, NSDR não)
- Bloqueio sem custo: proibir sem a economia de créditos (B) só move a guerra para o tédio
- Autoengano de validação: bloco "concluído" exige watson, não memória
