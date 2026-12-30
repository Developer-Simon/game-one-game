# Spielekiste

**[Kiste öffnen](https://developer-simon.github.io/game-one-game/)**

Kleine Koop-Spiele für den Browser. Ohne Installation und ohne Build-Schritt.

| Spiel | Ordner | |
|---|---|---|
| Sendepause Deluxe | [`spiele/sendepause-deluxe`](spiele/sendepause-deluxe) | Neue Grafik mit Texturen, Händen und Mimik |
| Sendepause | [`spiele/sendepause`](spiele/sendepause) | Die erste 3D-Version, bleibt wie sie ist |

- Starten: `npm start`, dann http://localhost:8080 öffnen
- Regeln aller Spiele testen: `npm test`

## Neues Spiel dazulegen

1. Ordner unter `spiele/` anlegen. Jedes Spiel bringt alles selbst mit, auch seine Bibliotheken in `vendor/`. So kann eine Änderung kein anderes Spiel kaputt machen.
2. In `index.html` einen `<article>` kopieren und anpassen, das Bild kommt nach `bilder/`.

Alte Raumlinks der Form `/sendepause/#raumcode` leitet die Startseite an die erste Version weiter.

## Lizenz

[MIT](LICENSE). Die Lizenzen der mitgelieferten Bibliotheken liegen in den `vendor/`-Ordnern.
