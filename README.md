# Bozó de Boteco

O jogo de dados do boteco, no celular: cinco dados, um copo de couro e a cartela. Contra a casa, na mesma mesa passando o celular, ou em sala com os amigos, cada um no seu aparelho.

**[Baixar para Android](https://veigapunk.github.io/bozo-de-boteco/app/)** · **[Jogar no navegador](https://veigapunk.github.io/bozo-de-boteco/)** · [English](#english)

![Bozó de Boteco](showcase/card-pt.png)

## Instalar com um toque

Abra **<https://veigapunk.github.io/bozo-de-boteco/app/>** no celular e toque em **Baixar**. O Android pergunta se pode instalar um app vindo do navegador: permita, instale e pronto. O link direto do APK é sempre o mesmo:

<https://github.com/VeigaPunk/bozo-de-boteco/raw/downloads/bozo-de-boteco.apk>

- Android 8.0 ou mais novo. O app tem cerca de 240 KB.
- Não pede cadastro e não guarda nada fora do seu aparelho.
- Assinatura do certificado (SHA-256): `57c95b6fde121e39ccd8fd1548dbdc5ae131172993d42d52fb92485f96a53a18`

## iPhone e iPad

O mesmo jogo, na mesma mesa online, em `ios/` (iOS 16 ou mais novo). Não está na App Store: o arquivo `.ipa` se instala com SideStore, AltStore ou Sideloadly, que o assinam com o seu Apple ID. Com um Apple ID gratuito a assinatura vale 7 dias e o SideStore e o AltStore a renovam.

O GitHub Actions (`.github/workflows/ios.yml`) compila num Mac, confere o `.ipa` e joga uma rodada inteira no simulador de iPhone; o arquivo sai no artefato `bozo-de-boteco-ipa`. Ainda não foi testado num iPhone de verdade. Em segundo plano o iOS mantém uma mesa online por cerca de 30 segundos.

## Como se joga

Cada jogador tem uma cartela com dez casas. Na sua vez você tem até **três lances**:

1. Chacoalhe o copo e vire na mesa.
2. Levante o copo. Segure os dados que servem e jogue os outros de novo, até duas vezes.
3. Marque uma casa da cartela. Casa marcada não muda mais. Se nada serve, você **risca** uma casa e ela vale zero.

| Casa | Vale |
| --- | --- |
| Ás, Duque, Terno, Quadra, Quina, Sena | a soma dos dados daquele número |
| Fu (trinca e par) | 20 |
| Seguida (1 a 5 ou 2 a 6) | 30 |
| Quadrada (quatro iguais) | 40 |
| General (cinco iguais) | 50 |

- **De boca:** Fu, Seguida, Quadrada ou General feitos no primeiro lance valem 5 pontos a mais.
- **Pedir baixo** (opcional): no primeiro lance, antes de levantar o copo, você pode pedir baixo. Aí valem os números de baixo dos dados (o 1 vira 6, o 2 vira 5, o 3 vira 4).
- **General de boca ganha a partida** (opcional, desligado por padrão).

Quando todas as cartelas estão cheias, ganha quem somou mais.

## Jeitos de jogar

- **Contra a casa:** você contra o Seu Zé e a turma do balcão.
- **Na mesma mesa:** de 2 a 6 lugares num celular só, passando de mão em mão. Dá para misturar gente e casa.
- **Sala:** um cria a sala e manda o código de seis letras ou o link. Os outros entram cada um no seu celular, até 6 pessoas. O celular de quem criou a sala é quem manda no jogo; os aparelhos conversam direto por WebRTC e só usam o servidor público do PeerJS para se encontrar.

## Apoie

O jogo é grátis. Se quiser apoiar, conheça o Open Design pelo link abaixo. É um **link de afiliado**: se você assinar por ele, o autor do jogo ganha uma comissão, sem custo a mais para você.

<https://go.open-design.ai/?utm_source=affiliate&utm_medium=creator&utm_campaign=affiliate_evergreen&utm_content=aff_043&ref=88c238593f8e430784a0777a6ea27868>

## Por dentro

É uma página estática, sem etapa de build: `index.html`, `style.css` e módulos em `src/`.

| Caminho | O que é |
| --- | --- |
| `src/logic.js` | As regras, a pontuação e a casa (o jogador automático). Sem DOM. |
| `src/room.js` | O protocolo da sala: o anfitrião decide, os convidados pedem. |
| `src/net.js` | A ponte com o PeerJS (WebRTC). |
| `src/app.js` | As telas e as animações. |
| `src/i18n.js` | Os textos em português e inglês. |
| `android/` | O app Android: um WebView que serve os mesmos arquivos de dentro do APK. |
| `app/` | A página de download com um toque. |
| `showcase/` | Os vídeos de divulgação, o roteiro da narração, o texto do post e o palco usado para filmar. |

```sh
python3 -m http.server 4310        # jogar em http://127.0.0.1:4310/
node tests/logic.mjs               # regras
node tests/room.mjs                # sala
tools/build-apk.sh                 # APK assinado (precisa do Android SDK e de uma chave sua)
```

A chave de assinatura não fica no repositório. `tools/build-apk.sh` lê o caminho dela de `~/.config/bozo-de-boteco/signing.properties` ou da variável `BOZO_SIGNING`.

### De terceiros

- [PeerJS](https://peerjs.com/) 1.5.5, licença MIT, em `vendor/peerjs/`.
- Fontes Bungee, Caveat e Barlow, licença SIL Open Font 1.1, em `assets/fonts/`.

---

## English

**Bozó** is the dice game played in bars all over Brazil: five dice, a leather cup and a score card. This is a free Android app (and web page) of it, with play against the house, pass-and-play around one table, and rooms for up to six phones.

**[Get it for Android](https://veigapunk.github.io/bozo-de-boteco/app/)** · **[Play in the browser](https://veigapunk.github.io/bozo-de-boteco/)**

**How to play.** On your turn you get up to three throws. Shake the cup, slam it down, lift it. Keep the dice you like and throw the rest again, up to twice. Then write the throw into one box of your card; a box is written once. If nothing fits, you scratch a box and it scores zero.

| Box | Scores |
| --- | --- |
| Ás, Duque, Terno, Quadra, Quina, Sena (ones to sixes) | the sum of the dice showing that number |
| Fu (three of a kind and a pair) | 20 |
| Seguida (1 to 5 or 2 to 6) | 30 |
| Quadrada (four of a kind) | 40 |
| General (five of a kind) | 50 |

Fu, Seguida, Quadrada and General made on the first throw are "de boca" and score 5 more. With "pedir baixo" on, you may call the bottom before lifting the cup on your first throw, and the faces underneath count instead. When every card is full, the highest total wins.

**Playing together.** "Na mesma mesa" seats 2 to 6 on one phone. "Criar sala" opens a room and gives you a six-letter code and a link; friends join from their own phones. The phones talk to each other directly over WebRTC and use the public PeerJS server only to find each other.

**Support.** The game is free. The Open Design link in the app and above is an **affiliate link**: the author earns a commission if you subscribe through it, at no extra cost to you.

**Install.** Open the download page on your phone, tap the button, allow your browser to install apps when Android asks. Android 8.0 or newer. Certificate SHA-256: `57c95b6fde121e39ccd8fd1548dbdc5ae131172993d42d52fb92485f96a53a18`.
