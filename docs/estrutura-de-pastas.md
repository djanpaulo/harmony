# Estrutura de pastas do projeto

Diagrama da estrutura atual do Harmonia Lab. As pastas `node_modules/` e `dist/`
foram omitidas: a primeira contém dependências instaladas e a segunda é gerada
pelo build.

```text
harmonia-lab/
├── .github/
│   └── workflows/
│       ├── deploy.yml
│       └── jekyll-docker.yml
├── docs/
│   ├── estrutura-de-pastas.md
│   └── estrutura-e-plano-arquitetural.md
├── src/
│   ├── app/
│   │   ├── bootstrap.js
│   │   ├── navigation.js
│   │   └── theme.js
│   ├── components/
│   │   ├── bass-highway.js
│   │   ├── chromatic-pad.js
│   │   └── tonal-wheel-svg.js
│   ├── core/
│   │   ├── audio/
│   │   │   ├── engine.js
│   │   │   ├── scheduler.js
│   │   │   └── synths.js
│   │   ├── state/
│   │   │   ├── actions.js
│   │   │   ├── selectors.js
│   │   │   └── store.js
│   │   ├── fretboard-engine.js
│   │   ├── music-theory.js
│   │   └── store.js
│   ├── dev/
│   │   └── viewport-switcher.js
│   ├── domains/
│   │   ├── bass/
│   │   │   └── bass-exercise.js
│   │   ├── chords/
│   │   │   └── voicings.js
│   │   ├── composition/
│   │   │   ├── chord-suggestions.js
│   │   │   ├── harmonic-substitutions.js
│   │   │   ├── melody-editor.js
│   │   │   ├── melody-generator.js
│   │   │   └── voice-leading.js
│   │   ├── export/
│   │   │   └── midi-exporter.js
│   │   └── import/
│   │       └── midi-importer.js
│   ├── generators/
│   │   └── bass-gen.js
│   ├── styles/
│   │   ├── modules/
│   │   │   ├── bass-studio.css
│   │   │   ├── diagrams.css
│   │   │   ├── melody.css
│   │   │   └── wheel.css
│   │   ├── base.css
│   │   └── tokens.css
│   ├── views/
│   │   ├── bass/
│   │   │   ├── fretboard-view.js
│   │   │   ├── mount.js
│   │   │   └── playback-controls.js
│   │   ├── bass-view.js
│   │   ├── chords-view.js
│   │   ├── composition-player.js
│   │   ├── melody-view.js
│   │   ├── progressions-view.js
│   │   ├── scales-view.js
│   │   └── wheel-view.js
│   └── main.js
├── tests/
│   ├── bass-exercise.test.js
│   ├── bass-gen.test.js
│   ├── chord-suggestions.test.js
│   ├── chord-voicings.test.js
│   ├── chords-view.test.js
│   ├── composition-player.test.js
│   ├── composition.test.js
│   ├── harmonic-substitutions.test.js
│   ├── integration.test.js
│   ├── melody-editor.test.js
│   ├── midi-exporter.test.js
│   ├── midi-importer.test.js
│   ├── music-theory.test.js
│   ├── store.test.js
│   ├── synths.test.js
│   └── voice-leading.test.js
├── .gitignore
├── index.html
├── package-lock.json
├── package.json
├── README.md
└── vite.config.js
```

## Responsabilidade das pastas

| Pasta | Conteúdo |
|---|---|
| `.github/workflows/` | Automação de deploy e CI do GitHub Actions |
| `docs/` | Documentação técnica e diagramas do projeto |
| `src/app/` | Inicialização da aplicação, navegação e tema |
| `src/components/` | Componentes visuais reutilizáveis |
| `src/core/` | Fundamentos compartilhados, teoria musical, áudio e estado |
| `src/dev/` | Ferramentas de desenvolvimento |
| `src/domains/` | Regras de domínio para baixo, acordes, composição e MIDI |
| `src/generators/` | Geração de padrões musicais |
| `src/styles/` | Estilos globais, tokens e estilos específicos por módulo |
| `src/views/` | Views e montagem das telas da aplicação |
| `tests/` | Testes unitários e de integração |

`index.html` é o ponto de entrada do Vite; `src/main.js` inicia a aplicação.
Os scripts de desenvolvimento, build, preview e teste estão definidos em
`package.json`.
