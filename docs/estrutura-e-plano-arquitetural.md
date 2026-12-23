# Estrutura do projeto e plano de execução arquitetural

Este documento registra a estrutura observada após a execução do plano arquitetural, as responsabilidades de cada área, as validações realizadas e as pendências restantes. O projeto segue com JavaScript modular, HTML e CSS, sem migração para React.

## Resultado da validação

| Verificação | Resultado |
|---|---|
| `npm.cmd test -- --reporter=dot` | 9 arquivos e 42 testes aprovados |
| `npm.cmd run build` | Build Vite concluído; `dist/index.html` gerado |
| `git diff --check` | Sem erros de whitespace |
| Revisão estrutural | Bootstrap, store, domínios e view de baixo foram separados; pendências listadas abaixo |

A validação cobre build, testes existentes e inspeção estática do código. Não inclui revisão manual dos fluxos no navegador.

## Estrutura atual

```text
harmonia-lab/
├── .github/workflows/          # Build e publicação automatizados
├── docs/                       # Documentação técnica do projeto
├── dist/                       # Saída gerada pelo build; não editar manualmente
├── tests/                      # Testes de teoria, estado, domínios, áudio e timeline
├── src/
│   ├── app/
│   │   ├── bootstrap.js        # Monta views, liga serviços e descarta a aplicação
│   │   ├── navigation.js       # Navegação de abas e etapas de composição
│   │   └── theme.js            # Aplicação e sincronização do tema
│   ├── components/
│   │   ├── bass-highway.js     # Renderizador canvas da tablatura de baixo
│   │   └── tonal-wheel-svg.js  # Renderização reutilizável da roda tonal
│   ├── core/
│   │   ├── audio/              # Engine Web Audio, sintetizadores e scheduler
│   │   ├── state/
│   │   │   ├── actions.js      # Ações nomeadas (ainda sem uso disseminado)
│   │   │   ├── selectors.js    # Seletores de estado (ainda sem uso disseminado)
│   │   │   └── store.js        # Store encapsulado e estado inicial
│   │   ├── fretboard-engine.js # Cálculo de shapes de escala no braço
│   │   ├── music-theory.js     # Notas, escalas, acordes e intervalos
│   │   └── store.js            # Fachada de compatibilidade para core/state
│   ├── dev/
│   │   └── viewport-switcher.js# Ferramenta de viewport carregada em desenvolvimento
│   ├── domains/
│   │   ├── bass/bass-exercise.js
│   │   ├── chords/voicings.js  # Shapes, instrumentos e busca de voicings
│   │   └── composition/
│   │       ├── melody-editor.js
│   │       └── melody-generator.js
│   ├── generators/
│   │   └── bass-gen.js         # Geração e validação de padrões de baixo
│   ├── styles/                 # Tokens, base e estilos por módulo
│   ├── views/
│   │   ├── bass/
│   │   │   ├── fretboard-view.js
│   │   │   ├── mount.js
│   │   │   └── playback-controls.js
│   │   ├── bass-view.js        # Fachada de compatibilidade para view de baixo
│   │   ├── chords-view.js
│   │   ├── composition-player.js
│   │   ├── melody-view.js
│   │   ├── progressions-view.js
│   │   ├── scales-view.js
│   │   ├── voicings.js         # Duplicata sem consumidores conhecidos
│   │   └── wheel-view.js
│   └── main.js                 # Carrega estilos e inicia bootstrap
├── index.html                  # Entrada oficial do Vite
├── package.json                # Scripts e dependências
├── README.md                   # Ainda menciona HTML removidos e execução sem build
└── vite.config.js              # Configuração do servidor e build
```

Os arquivos `harmonia_lab.html` e `harmony.html` foram removidos. A entrada atual é `index.html`, que carrega `src/main.js`. O README ainda não reflete essa mudança. `dist/` é gerado pelo build e não deve receber alterações manuais.

## Responsabilidades por camada

| Local | Responsabilidade | Evitar |
|---|---|---|
| `src/app/` | Bootstrap, navegação, tema e composição das dependências | Regras de teoria ou geração musical |
| `src/core/music-theory.js` | Cálculos puros de notas, escalas e acordes | DOM, áudio e estado global |
| `src/core/fretboard-engine.js` | Cálculos de shapes de escala | Montagem de HTML e controles |
| `src/core/audio/` | Web Audio, síntese, mixagem e agendamento | Navegação e conteúdo visual |
| `src/core/state/` | Estado, persistência, assinaturas, ações e seletores | Renderização das telas |
| `src/domains/` | Regras de acordes, composição e exercício de baixo | Manipulação direta do DOM |
| `src/generators/` | Geração de padrões musicais | Estado de interface |
| `src/views/` | Eventos, leitura de controles e renderização de telas | Algoritmos musicais extensos |
| `src/components/` | Renderizadores reutilizáveis | Estado global implícito |
| `src/styles/` | Tokens e apresentação | Regras de negócio |
| `tests/` | Testes de domínio, estado, serviços e fluxos | Lógica de produção |
| `docs/` | Decisões e instruções de manutenção | Artefatos de build |

## Ações executadas e localização

1. **Bootstrap, tema e navegação:** extraídos para `src/app/bootstrap.js`, `theme.js` e `navigation.js`. `src/main.js` agora importa estilos, inicia o bootstrap e carrega a ferramenta de viewport somente em desenvolvimento.
2. **Estado encapsulado:** implementado em `src/core/state/store.js`, com estado inicial injetável e cópia de valores em leituras e escritas. `src/core/store.js` preserva uma fachada de compatibilidade.
3. **Domínio de acordes:** extraído para `src/domains/chords/voicings.js`, com testes em `tests/chord-voicings.test.js`.
4. **Domínio de composição:** geração e edição extraídas para `src/domains/composition/`; testes adicionados em `tests/composition.test.js`.
5. **Exercício de baixo:** regras extraídas para `src/domains/bass/bass-exercise.js`, com testes em `tests/bass-exercise.test.js`.
6. **View de baixo:** separada entre `src/views/bass/mount.js`, `fretboard-view.js` e `playback-controls.js`; a fachada `src/views/bass-view.js` continua compatível com o bootstrap.
7. **Descarte:** `src/app/bootstrap.js` mantém as montagens e devolve `destroy()`. Navegação, tema e módulos montados também têm contratos de descarte, mas ainda cabe verificar a limpeza de cada listener, timer e recurso de áudio.
8. **Testes e build:** validados nesta revisão; 42 testes aprovados e build de produção concluído.

## Pendências estruturais encontradas

### 1. Atualizar o README

`README.md` ainda diz que o app consiste em HTMLs independentes e que não há dependências/build, além de citar `harmonia_lab.html` e `harmony.html`, que foram excluídos. Atualizar para explicar `npm install`, `npm run dev`, `npm run build` e `npm run preview`, e apontar `index.html` como entrada Vite.

### 2. Remover a duplicação de voicings

`src/views/voicings.js` contém cópia da lógica que agora está em `src/domains/chords/voicings.js`. A busca de imports não encontrou consumidores do arquivo em `views/`. Remover a cópia ou convertê-la numa fachada temporária explícita; manter uma única fonte de verdade.

### 3. Adotar ou remover ações e seletores

`src/core/state/actions.js` e `selectors.js` foram criados, mas as views continuam importando a store e chamando `get()`, `getAll()`, `set()` e `updateBass()` diretamente. Os seletores e boa parte das ações não têm consumidores encontrados. Decidir se essas APIs serão o contrato oficial e migrar consumidores gradualmente, ou remover a abstração que não será usada.

### 4. Reduzir dependência de singletons nas views

Views ainda importam diretamente `store` e/ou `audioEngine`. Isso mantém acoplamento ao processo global e torna montagem isolada mais difícil. Injetar essas dependências nas views onde testes isolados ou múltiplas instâncias tragam benefício concreto; não é necessário fazer uma migração mecânica de todos os módulos.

### 5. Verificar o ciclo de vida completo

Confirmar que todo `destroy()` remove assinaturas, listeners, timers, observers, animações de canvas e playback. Adicionar testes de montagem/descarte e, se o app puder ser reinicializado, verificar que desmontar e montar novamente não duplica handlers.

### 6. Cobrir integração entre módulos

Os testes atuais cobrem store e domínios, mas falta cobertura explícita para envio de progressão ao baixo, mudanças de contexto que atualizam progressões e o ciclo de vida completo das views. `sendProgressionToBass()` permanece dentro do store e conhece conceitos de harmonia e baixo; avaliar extraí-lo para um caso de uso/orquestrador da aplicação caso a integração cresça.

## Sequência recomendada para concluir

1. Atualizar README para a estrutura executável atual.
2. Consolidar `src/views/voicings.js` com `src/domains/chords/voicings.js`.
3. Escolher e documentar o contrato de ações/seletores; migrar os consumidores ou remover APIs ociosas.
4. Auditar e testar `destroy()` de todas as views e serviços.
5. Adicionar testes de integração para progressão → baixo e para montagem/descarte.
6. Injetar dependências apenas nos módulos que precisem de isolamento ou reuso real.

Faça cada etapa em uma alteração pequena, preserve o comportamento atual e execute os testes relacionados e o build.
