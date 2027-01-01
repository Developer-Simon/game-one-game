# Spielekiste

**[Kiste öffnen](https://developer-simon.github.io/game-one-game/)**

Kleine Koop-Spiele für den Browser. Ohne Installation und ohne Build-Schritt.

| Spiel | Ordner | |
|---|---|---|
| Sendepause Deluxe | [`games/sendepause-deluxe`](games/sendepause-deluxe) | Neue Grafik mit Texturen, Händen und Mimik |
| Sendepause | [`games/sendepause`](games/sendepause) | Die erste 3D-Version, bleibt wie sie ist |
| Nachtclub | [`games/nightclub`](games/nightclub) | Leerer Club als Probe für den gemeinsamen Kern |

- Figur bauen: [`character/`](character), der Editor für die Figur, die alle Spiele nutzen
- Starten: `npm start`, dann http://localhost:8080 öffnen
- Regeln aller Spiele testen: `npm test`

## Spielstand sichern

Name, Figur und Erfahrung liegen nur in diesem Browser. Auf der Startseite speichert **Spielstand sichern** alles in eine Datei `game-one-game-spielstand.json`, und **Spielstand laden** zeigt vor dem Ersetzen, was in der Datei steht. Die Erfahrung in der Datei ist gegen Änderungen geprüft. Nach einem Levelaufstieg in Sendepause Deluxe bietet der Bildschirm am Ende der Sendung dasselbe an.

## Neues Spiel dazulegen

1. Ordner unter `games/` anlegen. Was ein Spiel ausmacht (Raum, Regeln, Szene), liegt dort. Steuerung, Verbindung, Figuren, Emotes, Soundboard und Anzeige kommen aus [`core/`](core), das kein Spiel importiert. Wer am Kern etwas ändert, prüft alle Spiele, die ihn nutzen. Die erste Sendepause nutzt ihn nicht und bringt alles selbst mit.
2. In `index.html` einen `<article>` kopieren und anpassen, das Bild kommt nach `images/`.
3. Figuren der Mitspieler kommen aus `createLooks` in [`core/looks.js`](core/looks.js). Ein Startblatt mit Link zum Editor ruft `editorLink` aus [`core/lobby.js`](core/lobby.js) auf, das den Namen mitnimmt.

Alte Raumlinks der Form `/sendepause/#raumcode` leitet die Startseite an die erste Version weiter.

## Lizenz

[MIT](LICENSE). Die Lizenzen der mitgelieferten Bibliotheken liegen in den `vendor/`-Ordnern.
