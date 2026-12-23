# Harmonia Lab

Harmonia Lab é uma aplicação web educacional para explorar teoria musical, visualizar escalas nos instrumentos, construir acordes, montar progressões, criar ideias melódicas e praticar contrabaixo de 5 cordas diretamente no navegador.

A aplicação não requer backend: toda a síntese de áudio é feita localmente via **Web Audio API**. O projeto é desenvolvido de forma modular com **Vite** e empacotado em um arquivo único (`dist/index.html`) para facilitar o uso offline e em dispositivos móveis.

## Funcionalidades

- **Círculo de quintas (Harmonia):** tonalidades maiores e menores relativas, seleção de acidentes (♯/♭), exibição de notas, graus e acordes diatônicos, além de reprodução ascendente e descendente.
- **Escalas nos instrumentos:** visualização de shapes e digitação para violão/guitarra, baixo 5 cordas e ukulele, com estratégias (*Box*, *3NPS* e *2 oitavas*) e reprodução no andamento escolhido.
- **Construtor de acordes:** fundamental, qualidade, inversão, perfis de shape (compacto, alternativo e avançado), reprodução simultânea e arpejo (por cordas ou por alturas), com diagramas interativos para violão, ukulele, baixo 5 cordas e teclado.
- **Progressões harmônicas:** montagem manual com acordes disponíveis, presets (*Pop/Worship*, *Emocional*, *Clássica*, *Jazz*, *Menor* e *Blues*) e envio direto para o módulo de Treino de Contrabaixo.
- **Melodias (Roda Tonal SVG):** geração procedural guiada pela escala e progressão, além de edição manual interativa via roda tonal com avanço automático do cursor, pausas, *undo/redo*, transposição e player sincronizado com a harmonia.
- **Treino de Contrabaixo (5 cordas · B–E–A–D–G):** módulos técnicos e de estilo, braço interativo com coluna compacta de corda solta e tablatura dinâmica em canvas com 3 modos (*Highway 3 · Modo Estudo*, *Highway 2 · Pista* e *Grade*), *loop* por compasso, metrônomo, bateria e *Speed Trainer*.
- **Temas e timbres globais:** suporte a 4 temas visuais (`studio-dark`, `studio-light`, `midnight` e `high-contrast`) e timbres sintetizados (`steel`, `nylon` e `bass`).

## Como executar

### Requisitos

- **Node.js** 18+ (recomendado 20+)
- **npm**

### Passo a passo

1. Clone o repositório e instale as dependências:

```bash
git clone [https://github.com/djanpaulo/harmony.git](https://github.com/djanpaulo/harmony.git)
cd harmony
npm install