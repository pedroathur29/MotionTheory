# MOTION THEORY: direção criativa

## A ideia

Um único objeto, uma forma de cerâmica, atravessa a experiência inteira e se transforma. Cada capítulo é uma lei do movimento demonstrada pelo próprio objeto, não explicada por texto.

> Todo movimento começa e termina num ponto.

A jornada abre com **um ponto** (o loader). O ponto cresce e vira **forma**. A forma sofre inércia, vira **linha**, se divide em **ritmo**, se funde e se **deforma**, e por fim volta a ser **um ponto**, que é literalmente o ponto final da última frase.

O Premotio usa um conjunto de cards que muda de formação. O MOTION THEORY usa **um corpo** que muda de natureza: ponto, volume, trajetória, multiplicidade, matéria e ponto.

## Jornada

| | Capítulo | O objeto | O visitante |
|---|---|---|---|
| 0 | **Origin** | O ponto cobalto cresce e vira uma forma de cerâmica, sanduichada entre MOTION (atrás) e THEORY (na frente) | Rola para começar |
| I | **Inertia** | Desliza para a direita; segue o cursor com massa e atraso, esticando com a velocidade | Move o cursor |
| II | **Trajectory** | Encolhe, vira tinta (cobalto) e desenha uma linha 3D pelo espaço conforme o scroll | O scroll desenha a linha |
| III | **Rhythm** | A linha é absorvida; o corpo se divide numa fileira de ecos em onda. O scroll aumenta a frequência | Passa o cursor pela onda |
| IV | **Deformation** | Os ecos se fundem num corpo maior, que torce com o scroll | Pressiona e segura para afundar a matéria |
| V | **Rest** | Volta a ser tinta, encolhe e pousa como o ponto final de "…and ends in a point●" | Fim, com a opção de recomeçar |

## Linguagem visual

- **Papel claro** `#ECE9E2`, **tinta** `#141414` e **uma cor só**, o cobalto `#2340FF`, que significa "o ponto, a tinta, o rastro".
- **Matéria:** cerâmica fosca e quente, com luz principal suave, especular nítido e luz refletida cobalto vinda de baixo. Uma sombra de contato discreta dá chão ao objeto.
- **Tipografia:** uma família só, Bricolage Grotesque variável (eixos de largura e peso). O texto **chega e se acomoda**: entra condensado e leve e se expande até a forma final, como se a própria tipografia tivesse inércia. Nunca divido texto em letras, para que a tradução automática continue funcionando.
- **Composição:** cada capítulo muda o lugar do texto em relação ao objeto. Há sempre muito ar e só um protagonista por vez.

## Movimento

- Um único valor contínuo `J` (de 0 a 6), derivado do scroll e amortecido, rege tudo. Cada transição é uma interpolação entre estados, nunca um corte.
- A posição do objeto é uma mola física (rigidez e amortecimento variam por capítulo). Na inércia ela é pesada e passa do ponto; na trajetória é rígida.
- O esticamento (squash & stretch) vem da velocidade real da mola.
- Os ecos têm atraso individual e entram e saem em ordem do centro para as bordas.

## Arquitetura

- **Vite, React e TypeScript.** O React monta o DOM semântico; um motor em TypeScript puro roda tudo em um único `requestAnimationFrame`, sem re-render.
- **three.js puro, sem React Three Fiber.** É uma única cena controlada por código imperativo, então o R3F não acrescentaria nada. O three é carregado sob demanda.
- **Shaders próprios** para a forma (ruído, torção, mola, afundamento, material), a linha e a sombra.
- **Sem GSAP e sem Lenis.** O scroll é nativo, o que mantém acessibilidade e mobile. A suavidade vem do amortecimento dos valores que consumo, e as poucas transições de interface são CSS.
- **Fallback sem WebGL:** a mesma coreografia aplicada a uma forma CSS.
- **Movimento reduzido:** os capítulos viram estados estáticos, sem interpolação nem animação ociosa.

## Revisão 2 — mais personalidade, jornada mais longa

A jornada passou de cinco para sete movimentos, sem trocar o vocabulário (um corpo, uma linha, um cobalto):

| J | Capítulo | O que o corpo faz |
|---|---|---|
| 2 | **Gravity** (novo) | Um chão é desenhado; o corpo cai e quica três vezes, cada vez mais baixo. No impacto ele achata e o chão cede sob ele. A física é exata, sem mola. |
| 4 | **Frames** (novo) | Um obturador percorre a linha desenhada e a converte em 26 fotogramas (como numa placa de cronofotografia). Um contador "Plate 00 / 26" acompanha. Os fotogramas viram a onda do Rhythm. |
| 6→7 | **Inundação** | No fim da Deformation, o corpo fica cobalto e cresce até cobrir a tela. Papel e tinta trocam de lugar (o texto fica claro) e tudo se contrai até o ponto final. |

Assinaturas pequenas: o cursor é o próprio ponto cobalto (estica com a velocidade e vira anel sobre controles). Em MOTION / THEORY, o cursor funciona como uma gangorra de largura variável entre as duas palavras.
