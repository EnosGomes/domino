# Dominó

Dominó para até 4 pessoas. A mesa fica na tela principal (TV, computador ou tablet) e cada jogador entra pelo QR code e vê as próprias peças só no celular dele. Quem estiver sozinho joga contra bots.

## Como jogar

1. Abra o endereço do jogo na tela principal e toque em **Abrir a mesa aqui**.
2. Cada pessoa aponta a câmera do celular para o QR code, escolhe nome, personagem e dominó, e toca em **Entrar**.
3. Todos tocam em **Pronto**, e o líder (quem entrou primeiro) toca em **Começar**. Bots ocupam as vagas.

O treino funciona em um aparelho só, até abrindo o `index.html` com dois cliques. Para jogar com os celulares, o jogo precisa estar publicado.

## Publicar no GitHub Pages

1. Crie um repositório público chamado `domino` e envie todos estes arquivos para a raiz dele.
2. No repositório, abra **Settings > Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**, a branch principal (`main` ou `master`) e a pasta `/ (root)`.
4. Salve. Em um ou dois minutos o jogo fica em `https://enosgomes.github.io/domino/`.

O número da versão no menu vem do portal Tito Games, que conta os commits do repositório `domino`.

## Como os aparelhos se ligam

Não há servidor do jogo. A tela principal comanda a mesa e os celulares se ligam direto nela (WebRTC). O servidor público gratuito do [PeerJS](https://peerjs.com) só apresenta os aparelhos: as peças não passam por ele.

- Todos precisam de internet. O melhor é ficar no mesmo Wi-Fi. No 4G e em redes de escola ou empresa, a ligação pode não funcionar.
- A tela principal precisa ficar aberta. Se ela recarregar, a partida continua. Se for fechada, a mesa acaba.
- Se um celular cair, um bot joga no lugar até ele voltar.

## Regras

- Cada um recebe 7 peças. O maior camburão da mesa começa, em toda rodada. Sem camburão, começa a peça mais pesada.
- Peça que cabe em mais de um lugar: o celular mostra a mesa e quem joga escolhe onde colocar.
- Quem não tem peça que encaixe compra do monte até encaixar. Sem monte, passa. Com 4 jogadores não há monte.
- Jogo fechado: ganha quem tem menos pontos na mão. Empate não pontua.
- **Normal:** cada batida vale 1 ponto, até 3, 5 ou 7.
- **Pontos de 5:** quando a soma das pontas é múltiplo de 5, quem jogou ganha a soma. Camburão na ponta conta os dois lados. O primeiro camburão abre as 4 pontas depois de coberto dos dois lados. A batida vale o que sobrou com os adversários, arredondado para 5. Vai até 50, 100, 125 ou 150.
- Com 4 lugares dá para jogar em duplas ou cada um por si.
- Se o tempo acabar, o jogo escolhe uma jogada válida.

## Controles

- **Celular:** tudo por toque.
- **Tela principal:** toque, mouse, teclado ou controle remoto (setas e OK). Em 2.5D e 3D, as setas ou o mouse giram a mesa. Segurar Tab mostra o placar.

## Arquivos

- `index.html`, `app.js`, `app.css`, `icone.svg`: o jogo pronto
- `fonts/`: letras Anton e DM Sans, com a licença OFL
- `lib/`: biblioteca PeerJS 1.5.4, com a licença MIT
- `.nojekyll`: faz o GitHub Pages servir os arquivos como estão
- `codigo/`: o código-fonte. Só interessa para mudar o jogo: dentro dela, `npm install` e `npm run build` refazem os arquivos da raiz

Desenhos, sons e música foram feitos para este jogo.
