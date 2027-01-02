# Game One Game

**[Spielen](https://developer-simon.github.io/game-one-game/)**

**Viele Games, one Game.** Turn the Game on(e). Koop für den Browser mit einem gemeinsamen Character. Ohne Installation und ohne Build-Schritt.

![Startseite von Game One Game mit dem eigenen Character und den Spielen](images/game-one-game.jpg)

| Spiel | Bild | |
|---|---|---|
| [Sendepause Deluxe](games/sendepause-deluxe) | <img src="images/sendepause-deluxe.jpg" alt="Sendepause Deluxe" width="320"> | Live-Sendung retten, mit Texturen, Händen und Mimik |
| [Nachtclub](games/nightclub) | <img src="images/nightclub.jpg" alt="Nachtclub" width="320"> | Leerer Club als Probe für den gemeinsamen Kern |
| [Sendepause](games/sendepause) | <img src="images/sendepause.jpg" alt="Sendepause" width="320"> | Die erste 3D-Version ohne eigenen Character, bleibt wie sie ist |

- Character bauen: [`character/`](character), der Editor für den Character, den alle Spiele nutzen
- Starten: `npm start`, dann http://localhost:8080 öffnen
- Regeln aller Spiele testen: `npm test`

## Spielstand sichern

Name, Character und Erfahrung liegen nur in diesem Browser. Auf der Startseite speichert **Spielstand sichern** alles in eine Datei `game-one-game-spielstand.json`, und **Spielstand laden** zeigt vor dem Ersetzen, was in der Datei steht. Die Erfahrung in der Datei ist gegen Änderungen geprüft. Nach einem Levelaufstieg in Sendepause Deluxe bietet der Bildschirm am Ende der Sendung dasselbe an.

## Neues Spiel dazulegen

1. Ordner unter `games/` anlegen. Was ein Spiel ausmacht (Raum, Regeln, Szene), liegt dort. Steuerung, Verbindung, Figuren, Emotes, Soundboard und Anzeige kommen aus [`core/`](core), das kein Spiel importiert. Wer am Kern etwas ändert, prüft alle Spiele, die ihn nutzen. Die erste Sendepause nutzt ihn nicht und bringt alles selbst mit.
2. In `index.html` einen `<article>` kopieren und anpassen, das Bild kommt nach `images/`.
3. Charaktere der Mitspieler kommen aus `createLooks` in [`core/looks.js`](core/looks.js). Ein Startblatt mit Link zum Editor ruft `editorLink` aus [`core/lobby.js`](core/lobby.js) auf, das den Namen mitnimmt.

Alte Raumlinks der Form `/sendepause/#raumcode` leitet die Startseite an die erste Version weiter.

## Lizenz

[MIT](LICENSE). Die Lizenzen der mitgelieferten Bibliotheken liegen in den `vendor/`-Ordnern.
