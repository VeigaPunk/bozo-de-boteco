# Showcase

| Arquivo | O que é |
| --- | --- |
| `bozo-de-boteco-vertical-pt.mp4`, `bozo-de-boteco-wide-pt.mp4` | Vídeo de 40 s, narrado em português do Brasil (1080x1920 e 1920x1080). |
| `bozo-de-boteco-vertical-en.mp4`, `bozo-de-boteco-wide-en.mp4` | O mesmo vídeo, com textos e narração em inglês dos EUA. |
| `card-pt.png`, `card-en.png` | Capa (1920x1080). |
| `post-pt.md` | Texto do post em português: título, legenda curta, descrição longa, links e hashtags. |
| `narration-pt.txt`, `narration-en.txt` | O roteiro da narração. |
| `audio/` | As gravações da narração (ElevenLabs v4) e a música de fundo (ElevenLabs Music). |
| `stage/` | O palco: a página que filma o jogo de verdade, quadro a quadro. |

## Filmar de novo

O vídeo é o próprio jogo, jogado por um roteiro (`stage/stage.js`). Só os dados são combinados.

```sh
python3 -m http.server 4310 &
node showcase/stage/capture.mjs vertical pt /tmp/take 40      # quadros + registro dos sons
node showcase/stage/sfx.mjs /tmp/take/sounds.json /tmp/sfx.wav  # os sons do jogo
showcase/stage/mix.sh /tmp/take pt /tmp/sfx.wav out.mp4        # narração + sons + música
node showcase/stage/capture.mjs card pt /tmp/card              # a capa
```

Precisa do pacote `playwright` (ou `PLAYWRIGHT=/caminho/playwright/index.mjs`) e do `ffmpeg`.
