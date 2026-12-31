# Dominó

Dominó para até 4 pessoas. A mesa fica na tela principal (TV, computador ou tablet) e cada jogador entra pelo QR code e vê as próprias peças só no celular dele. Quem estiver sozinho joga contra bots.

## Rodar no computador

Precisa do Node 22.18 ou mais novo.

```
npm install
npm run dev
```

Abra a mesa pelo IP do computador na rede, por exemplo `http://192.168.0.10:3000`. Pelo endereço `localhost` o QR code não funciona nos celulares. Todos precisam estar no mesmo Wi-Fi.

## Publicar no Render

1. Envie esta pasta para um repositório no GitHub chamado `domino`.
2. No Render, escolha **New > Blueprint** e aponte para o repositório. O `render.yaml` cria os dois serviços gratuitos: `domino-servidor` e `domino`.
3. Quando ele pedir `SERVER_URL`, coloque o endereço do servidor, por exemplo `https://domino-servidor.onrender.com`, sem barra no fim.
4. Se o Render der outro endereço ao servidor, corrija `SERVER_URL` no serviço `domino` e use **Manual Deploy**. O valor entra na hora de montar o site, então só vale depois de publicar de novo.
5. Abra o endereço do serviço `domino` na TV.

No plano gratuito, o servidor dorme quando fica parado e a primeira entrada pode demorar cerca de um minuto. As mesas ficam na memória: reiniciar o servidor encerra as partidas abertas.

O número da versão no menu vem do portal Tito Games, que conta os commits da branch `master` do repositório `domino`.

## Regras

- Cada um recebe 7 peças. O maior camburão da mesa começa, em toda rodada. Sem camburão, começa a peça mais pesada.
- Quem não tem peça que encaixe compra do monte até encaixar. Sem monte, passa. Com 4 jogadores não há monte.
- Peça que cabe em mais de um lugar: o celular mostra a mesa e quem joga escolhe onde colocar, mesmo com números iguais nas pontas.
- Jogo fechado: ganha quem tem menos pontos na mão. Empate não pontua.
- **Normal:** cada batida vale 1 ponto, até 3, 5 ou 7.
- **Pontos de 5:** quando a soma das pontas é múltiplo de 5, quem jogou ganha a soma. Camburão na ponta conta os dois lados. O primeiro camburão abre as 4 pontas depois de coberto dos dois lados. A batida vale o que sobrou com os adversários, arredondado para 5. Vai até 50, 100, 125 ou 150.
- Com 4 lugares dá para jogar em duplas ou cada um por si.
- Se o tempo acabar, o jogo escolhe uma jogada válida.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Monta tudo e abre em `http://localhost:3000` |
| `npm test` | Testes das regras, dos bots e das mesas |
| `npm run typecheck` | Confere os tipos |
| `npm run build` | Monta a interface e o servidor em `dist/` |
| `npm run build:demo` | Monta em `dist/web` uma demonstração sem servidor |

## Pastas

- `shared/`: regras, partida, bots, desenho da corrente e salas
- `server/`: servidor das mesas
- `web/`: telas da TV e do celular
- `tests/`: testes

## Licenças

As letras Anton e DM Sans usam a licença OFL, com os textos em `web/public/fonts/`. Desenhos, sons e música foram feitos para este jogo.
