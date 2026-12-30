# Sendepause

**[Jetzt spielen](https://developer-simon.github.io/game-one-game/)**

Ihr seid die Crew eines miesen Lokalsenders und haltet dreieinhalb Minuten lang eine Live-Sendung am Leben. Eine Ziege frisst den Teleprompter, der Moderator flucht, und der Senderchef schaut auch noch vorbei. Koop-Spiel für 2 bis 8 Leute, am besten nebenbei im Voice-Chat.

## Mitspielen

1. Einer öffnet das Spiel am Rechner, gibt seinen Namen ein und klickt auf „Raum erstellen“.
2. Er schickt den Link aus der Lobby an die anderen. Installieren muss niemand etwas.
3. Der Host lässt seinen Tab offen, denn das Spiel läuft in seinem Browser. Schließt er ihn, ist die Runde vorbei.

Gebraucht werden Maus und Tastatur. Klappt die Verbindung nicht, hilft es oft, wenn jemand anderes hostet.

**Gut zu wissen:** Die Rechner verbinden sich direkt miteinander, dabei kann der Host die IP-Adressen der Mitspieler sehen und umgekehrt. Teilt den Raumlink also nur mit Leuten, denen ihr traut. Zum Verbindungsaufbau dient der öffentliche Vermittlungsserver von PeerJS.

## Selbst starten und ändern

Kein Build-Schritt.

- Starten: `npm start`, dann http://localhost:8080 öffnen
- Regeln testen: `npm test`
- Ohne Maussteuerung testen: `?debug` an die Adresse hängen (macht `me`, `world` und `game` in der Konsole verfügbar)

| Datei | Inhalt |
|---|---|
| `mishaps.js` | Ablaufplan der Sendung, Pannen, alle Texte |
| `rules.js` | Spielregeln, laufen nur beim Host |
| `emotes.js` | Emotes auf den Tasten 1 bis 6 |
| `layout.js` | Raumplan, Hindernisse, Positionen |
| `world.js`, `people.js` | 3D-Studio und Figuren |
| `sounds.js` | Geräusche und Musik, im Browser erzeugt. Eigene Aufnahmen lassen sich oben in der Datei eintragen |
| `net.js` | Direktverbindung zum Host über PeerJS |
| `main.js` | Steuerung, Anzeige, Ablauf |

## Bedienung

WASD laufen, Maus umschauen, E oder Klick benutzen (manches gedrückt halten), Esc Einstellungen.
1 bis 6 Emotes (Liste mit Q). Schaut man jemanden an: E für High five oder zum Weitergeben, F zum Schubsen.
Ein High five klappt nur, wenn beide kurz nacheinander drücken, und macht beide kurz schneller.

Den Schwierigkeitsgrad stellt der Host in der Lobby ein. Wie oft Pannen kommen, hängt zusätzlich von der Spielerzahl ab (`tuning` in `mishaps.js`).

## Lizenz

[MIT](LICENSE). In `vendor/` liegen [Three.js](https://threejs.org) und [PeerJS](https://peerjs.com), beide unter MIT-Lizenz.
