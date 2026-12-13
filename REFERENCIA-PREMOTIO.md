# Premotio: análise da referência

Explorado em 13/12/2026, em premotio.com, no desktop (1440×900). Percorri o site inteiro: o preloader, a primeira tela, as 9 cenas e o fim da página, com capturas a cada ~1.500–4.500 px de scroll. Também testei o hover na lista de categorias.

**Limites desta análise:**
- Não gravei vídeo quadro a quadro, então os tempos e easings abaixo são estimativas a partir das capturas.
- Não testei mobile nem tablet.

---

## 1. Estrutura: um palco, nove cenas

- **Página e cenas:** a página tem ~50.700 px de altura, cerca de 56 telas. As cenas não ficam empilhadas umas abaixo das outras. Todas estão fixas no mesmo lugar (posição `0`), e o scroll ativa uma de cada vez com a classe `is-on`:
  `hero → library → categories → shortcut → customization → distortion → agents → devices → export`
  Depois vêm `pricing` e `start`, que rolam normalmente.
- **O scroll como linha do tempo:** cada cena ocupa de 3 a 7 telas de scroll. O usuário não "desce a página": ele avança a reprodução de um filme.
- **Ferramentas:** scroll suave com Lenis e 5 canvas WebGL. Há uma régua de progresso (ticks verticais) fixa na borda direita, que funciona como timeline.
- **Ritmo:** as cenas alternam entre momentos só visuais (o anel de cards, o campo de cards em perspectiva) e momentos de leitura (uma frase grande sozinha, uma lista). Nunca aparecem os dois com o mesmo peso na mesma tela.

## 2. O fio condutor: o mesmo objeto se transforma

Esta é a principal razão de a experiência funcionar. **O mesmo conjunto de ~20 cards (capas editoriais) atravessa o site inteiro**, mudando de formação a cada cena:

| Momento | Formação dos cards |
|---|---|
| Entrada | Os cards surgem com motion blur forte e aberração cromática, e se organizam num **anel vertical** em volta do centro |
| Scroll inicial | O anel deita e vira um **cilindro horizontal** (carrossel 3D) |
| Hero → Library | O cilindro se desfaz num **plano inclinado em perspectiva** (grade infinita) que cobre metade da tela; a outra metade é reservada para o texto |
| Library | A grade se dispersa em **pequenos clusters** que flutuam no espaço |
| Categories | Lista tipográfica à esquerda (Carousels, Rings, Grids, Rolls, Fields, Reveals, Trails); à direita, os cards **demonstram** a categoria em foco |
| Shortcut | Os cards se empilham num **leque** atrás da frase "Take the shortcut. Kill the (template) look" |
| Distortion | Um card ocupa a tela e sofre **distorção de lente** (Flare / Prism / Bend), com controles reais |
| Export | Os cards formam uma **elipse orbital** em volta de um painel |

Como o objeto nunca some, cada cena nova parece consequência da anterior, e não uma seção nova. **A continuidade vem do objeto, não do layout.**

## 3. Tipografia e composição

- **Fonte:** uma família só (Inter Tight), peso 500, com hierarquia feita apenas por tamanho. O h1 tem 100 px e entrelinha 0,9, quase sólido.
- **Hero:** o título é dividido em dois blocos, "Designed already" no canto superior esquerdo e "Now make it (move)" alinhado à direita. O centro da tela fica livre para o objeto 3D, e a tipografia **emoldura** o objeto em vez de competir com ele.
- **A palavra "(move)" se embaralha:** as letras trocam de lugar e "dançam" (`( move)`, `(e mov\`, `(ve mo`). É uma palavra animada sozinha, que faz a frase demonstrar o que diz.
- **Texto de apoio:** blocos pequenos (~14 px), em escada diagonal na parte de baixo da tela, que levam o olho do canto esquerdo para o centro.
- **Títulos de cena:** entram com **desfoque por letra** ("Start w…", "Connect your AI", "On eve…"). As letras passam de cinza claro desfocado para nítido, da esquerda para a direita, conforme o scroll. O texto se forma como uma imagem entrando em foco.
- **Paleta:** praticamente monocromática, fundo `#F5F5F7` e texto `#1D1D1F`. Toda a cor vem do conteúdo, as capas em vermelho, preto e bege. A interface é neutra e o conteúdo é a cor.
- **Ar:** muito espaço vazio. Em várias cenas, mais de 50% da tela não tem nada.

## 4. Movimento: o que dá a sensação de fluidez

1. **Tudo é guiado pelo scroll e tem inércia.** Lenis suaviza o scroll, e as transformações dos cards seguem com atraso, como se tivessem massa.
2. **Motion blur e aberração cromática na velocidade.** Quando os cards se movem rápido, eles borram e separam em RGB; ao parar, ficam nítidos. Isso dá peso físico e esconde as transições.
3. **Transições por transformação, não por corte.** Não há fade de seção para seção: a formação de uma cena se dissolve diretamente na seguinte.
4. **Um gesto de cada vez.** Em cada momento só uma coisa acontece de forma protagonista: ou os cards se reorganizam, ou o texto entra em foco.
5. **Movimento contínuo, mas calmo.** Mesmo parado, o anel gira devagar. Nada pisca nem pulsa.
6. **O fim vira o começo do produto.** No final, "Keep scrolling to open premotio" leva para a interface real do app. O scroll termina dentro do produto.

## 5. Interações e microinterações

- **Lista de categorias:** o item em foco fica preto e os outros ficam cinza; aparece uma seta "→" ao lado do item ativo. Ao trocar de item, os cards à direita mudam com um rastro de luz/blur horizontal.
- **Distorção:** chips de opção (Off, Flare, Prism, Bend) e um slider "Amount" aplicam o efeito ao vivo. O visitante brinca com o produto dentro da própria página.
- **Header:** uma pílula branca flutuante com sombra suave e um CTA preto. Discreto, nunca disputa atenção.
- **Régua lateral:** ticks finos na borda direita indicam o progresso no filme.

## 6. Por que funciona (os princípios, não a forma)

1. **Um único protagonista visual** que se transforma ao longo de tudo, dando continuidade narrativa.
2. **O scroll é o controle de reprodução** de uma sequência coreografada, não navegação entre blocos.
3. **A tipografia emoldura e reage**, mas não compete: poucas palavras, muito grandes, muito espaço.
4. **A física percebida** (inércia, blur por velocidade, aberração) torna o movimento crível e esconde as costuras.
5. **A interface é neutra e o conteúdo é a cor.**
6. **O visitante participa** (hover, controles reais) em momentos pontuais, não o tempo todo.
7. **Uma voz consistente:** a mesma fonte, a mesma paleta, o mesmo tipo de movimento em todas as cenas, mesmo com composições muito diferentes.

## 7. O que NÃO levar para o MOTION THEORY

- Fundo cinza-claro com Inter Tight e header em pílula: isso é a identidade deles.
- Cards de capas editoriais em anel, cilindro ou grade: é o objeto deles.
- A sequência de cenas e o título dividido "esquerda / direita": é o layout deles.
- A palavra entre parênteses que se embaralha: é a assinatura deles.

O que levar são os **princípios** da seção 6, aplicados a um objeto, uma paleta e uma tipografia próprios.
