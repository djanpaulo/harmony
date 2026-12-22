# Harmonia Lab

Harmonia Lab é uma aplicação web educacional para explorar teoria musical, construir acordes, montar progressões e gerar ideias melódicas diretamente no navegador.

O projeto não requer backend, dependências ou processo de build. Toda a interface, a lógica musical e a reprodução de áudio estão concentradas em arquivos HTML únicos.

## Funcionalidades

- Círculo de quintas com tonalidades maiores e menores relativas.
- Consulta de escalas maiores, menores e modais.
- Exibição das notas, graus e acordes diatônicos da tonalidade selecionada.
- Reprodução ascendente e descendente de escalas com Web Audio API.
- Construtor de acordes com fundamental, qualidade e inversão.
- Reprodução simultânea e arpejo de acordes.
- Montagem manual de progressões harmônicas.
- Presets de progressões populares, clássicas, de jazz, menores e blues.
- Geração simples de melodias com base na escala e nos acordes da progressão.
- Interface responsiva para navegador desktop e dispositivos móveis.

## Arquivos

- `harmonia_lab.html`: versão principal do projeto.
- `harmony.html`: versão alternativa/legado da aplicação.

Ambos podem ser usados independentemente. Abra o arquivo desejado diretamente no navegador.

## Como executar

1. Clone o repositório:

```bash
git clone https://github.com/djanpaulo/harmony.git
cd harmony
```

2. Abra `harmonia_lab.html` no navegador.

Também é possível abrir uma cópia local por meio de um servidor estático:

```bash
python3 -m http.server 8000
```

Em seguida, acesse `http://localhost:8000/harmonia_lab.html`.

## Uso

### Círculo de quintas

Selecione uma tonalidade no círculo. O anel externo representa tonalidades maiores e o interno representa relativas menores.

Escolha uma escala no painel lateral e ajuste o andamento em BPM. Use os botões de reprodução para ouvir a escala ascendente ou descendente.

### Acordes

Escolha a fundamental, a qualidade e a inversão do acorde. Use **Tocar acorde** para ouvir todas as notas simultaneamente ou **Arpejo** para tocá-las em sequência.

Qualidades disponíveis:

- Maior
- Menor
- Diminuto
- Aumentado
- Sus2
- Sus4
- Dominante 7
- Maior 7
- Menor 7
- Meio-diminuto
- Diminuto 7

### Progressões

Adicione acordes individualmente clicando nos acordes disponíveis ou carregue uma progressão sugerida. Clique em um acorde da sequência atual para removê-lo.

Os presets incluem fórmulas como I–V–vi–IV, vi–IV–I–V, ii–V–I e i–VI–III–VII.

### Melodias

Defina a quantidade de compassos e a densidade das notas. Ative **Considerar os acordes da progressão** para favorecer notas presentes nos acordes da sequência.

Clique em **Gerar melodia** para criar uma nova ideia e em **Ouvir melodia** para reproduzi-la.

## Tecnologias

- HTML5
- CSS
- JavaScript
- SVG
- Web Audio API

Não há framework, compilador ou gerenciador de pacotes.

## Estrutura técnica

O estado principal da aplicação é controlado por variáveis JavaScript:

- `key`: tonalidade atual em número de classe de altura.
- `mode`: tipo de escala ou modo selecionado.
- `prog`: progressão harmônica atual.
- `melody`: sequência gerada pelo módulo de melodias.
- `ctx`: contexto de áudio do navegador.

As classes de altura são representadas por valores de 0 a 11, onde C corresponde a 0 e B corresponde a 11. Fórmulas de escala e acordes são armazenadas em semitons a partir da fundamental.

## Compatibilidade

É necessário um navegador moderno com suporte a Web Audio API. Em iOS e Safari, a reprodução geralmente começa após uma interação do usuário, como tocar em um botão.

## Limitações

- Os acordes diatônicos são apresentados com regras simplificadas e não substituem uma análise harmônica completa.
- A geração de melodias é aleatória e didática, não um motor de composição profissional.
- Os sons são sintetizados pelo navegador e não usam samples reais de instrumentos.
- Não há persistência de projetos, exportação de áudio ou exportação em MIDI.

## Licença

Nenhuma licença foi definida para este projeto. Adicione um arquivo de licença antes de permitir uso, redistribuição ou contribuição comercial.
