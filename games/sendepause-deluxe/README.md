# Sendepause Deluxe

Die aufgehübschte Fassung von Sendepause: gleiche Regeln, aber mit Texturen, beweglichen Fingern, Mimik und eigenen Händen im Bild. Alle Oberflächen malt der Browser beim Laden selbst, es gibt keine Bilddateien.

**[Jetzt spielen](https://developer-simon.github.io/game-one-game/games/sendepause-deluxe/)**

Ihr seid die Crew eines miesen Lokalsenders und haltet zwischen vier und zwanzig Minuten lang eine Live-Sendung am Leben. Eine Ziege frisst den Teleprompter, der Moderator flucht, und der Senderchef schaut auch noch vorbei. Koop-Spiel für 2 bis 8 Leute, am besten nebenbei im Voice-Chat.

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
- Klänge aufnehmen und Musik anhören: `npm run soundlab`, dann http://localhost:8090/soundlab/ öffnen (braucht Node)
- Allein testen, nur lokal (`localhost`): `?sandbox` an die Adresse hängen oder auf der Startseite „Testraum“ wählen. Dort startet man jede Szene einzeln, auf Wunsch ohne Zeitdruck, und wechselt mit Tab durch die Crew. `?sandbox=2` stellt die Zahl der Leute ein (1 bis 8, sonst 4)
- Ohne Maussteuerung testen: `?debug` an die Adresse hängen (macht `me`, `world` und `game` in der Konsole verfügbar)

| Datei | Inhalt |
|---|---|
| `mishaps.js` | Pannen, Schwierigkeit, Texte |
| `rundown.js` | Rubriken, Regieplan (Länge und Auswahl) und ausgeloster Ablauf |
| `flow.js` | Ablauf: Eine Rubrik endet, wenn ihr Auftritt fertig ist, nicht nach fester Zeit |
| `stages.js` | Welche Rubrik welche Art von Auftritt hat, ordnet sie den Regeln zu |
| `overtime.js` | Überziehen: Offene Aufgaben nach Ablauf der Zeit kosten Quote |
| `adbreak.js` | Notfall-Werbepause: Ausruf, Bereitschaft per Daumen, Uhren stehen still |
| `cast.js` | Wer als Nächstes dran ist: erst die, die am längsten nicht dran waren |
| `actor.js` | Mitspieler an der Kulisse: Koch, Verkäufer, Wetterfrosch |
| `cooking.js` | Kochen: Rezept, Rühren, Hitze, Probieren, reine Regeln |
| `shopping.js` | Teleshopping: Angebote und Preise, reine Regeln |
| `clip.js` | Einspieler: Ablauf und Texte der Filme, reine Regeln |
| `cinema.js` | Die Einspieler als kleine 3D-Filme |
| `guest.js` | Mitspieler als Studiogast: Aufruf, Sessel, Ersatz |
| `quiz.js`, `magic.js`, `tower.js`, `juggle.js` | Die vier Auftritte des Gasts, reine Regeln |
| `change.js` | Umbau: Kulissen schieben, zwischen zwei Rubriken |
| `interns.js` | Die Praktikanten: bauen im Vorlauf zwischen den Proben um, reine Regeln |
| `cameras.js` | Kameras: Schwenk, Neigung, Zoom, wer sie führt und was sie zeigen |
| `host.js` | Der Moderator läuft zur Kulisse und zurück |
| `curtain.js` | Vorhang vor dem Requisitenraum, offen darf er nicht auf Sendung sein |
| `standin.js` | Einspringen: Der Moderator geht hinaus, jemand übernimmt, die Regie souffliert |
| `doors.js` | Türen von Studio und Garderobe |
| `preshow.js` | Vorlauf vor der Sendung: Einlass, Absprache, Klatschprobe, Countdown |
| `preview.js` | Vorschau hinter dem Namen der Rubrik: was nach der aktuellen Rubrik kommt, reine Regeln |
| `rehearsal.js` | Proben im Vorlauf: ein Schritt einer neuen Rubrik ohne Uhr, Quote und Pannen, reine Regeln |
| `progress.js` | Erfahrung, Punkte, Level, Freischaltungen und der gesicherte Stand, reine Regeln |
| `career.js` | Erfahrung im Browser: Stand lesen und schreiben, Gewinn aufs Kreisblatt, Sicherungsdatei |
| `sandbox.js` | Testraum: Szenen einzeln starten, Zeit anhalten, Kollegen helfen draußen mit |
| `outside.js` | Außenreporter: Mikro, Kamera 4, Interviews, Bus und Störenfried, reine Regeln |
| `street.js` | Die Straße vor der Tür in 3D |
| `fan.js` | Der Superfan: Weg zum Moderator, Belästigung, Packen, der Ring im richtigen Moment und Führen zur Tür |
| `punch.js` | Pointe mit Requisite: wie lange der Moderator sie hält und was auf seinem Tisch liegt |
| `pointe.js` | Die Gesten dazu, je Requisite eine |
| `weather.js` | Wetter: Orte, Effekte und wer sie auslöst, reine Regeln |
| `contest.js` | Quiz: Kandidaten, Fragen, Vorsagen, reine Regeln |
| `carry.js` | Gegenstände nehmen, zurücklegen und was gerade wo steckt |
| `rig.js` | Gleichgewicht und Takt, läuft beim Gast |
| `spot.js` | Aus Versehen im Bild: was die Kameras sehen und wen der Moderator holt |
| `rules.js` | Spielregeln, laufen nur beim Host |
| `rating.js` | Die Quote: Erfolge zählen weniger, je höher sie steht, Ruhe zieht sie zur Mitte |
| `record.js` | Protokoll der Sendung: offene Aufgaben, Pannen, Luft, Quote, wer half |
| `review.js` | Auswertung des Protokolls: Noten, Kurve, Höhepunkte, Schlagzeile |
| `awards.js` | Preise am Ende: Titel für den klaren Spitzenreiter, Trostpreis für alle anderen |
| `paper.js` | Das Kreisblatt am Ende: Kurve, Höhepunkte, Bereiche und Preise |
| `emotes.js` | Emotes auf den Tasten 1 bis 6 |
| `soundboard.js` | Soundboard: die Knöpfe im Studio. Brett, Ladefenster und eigene Sounds liegen in `core/soundboard/` |
| `wheel.js` | Kategorien und Zielgeometrie des Emote-Rads |
| `memeposes.js` | Zu jedem Soundboard-Knopf eine Pose |
| `layout.js` | Raumplan, Hindernisse, Positionen |
| `world.js`, `decor.js` | 3D-Studio und Ausstattung |
| `sets.js` | Kulissen, Requisitenraum und Wettereffekte in 3D |
| `sounds.js` | Geräusche des Studios, im Browser erzeugt |
| `music.js` | Die Studioband: Instrumente, fünf Stücke als Noten, Jingle und Schlussfanfare |
| `recordings/` | Eigene Aufnahmen, `list.json` ordnet sie den Klängen zu. Schritte, Landen und High five liegen in `core/voices/` |
| `speech/` | Gesprochene Sätze von Moderator und Gast, Texte in `lines.json`. Die Rufe der Crew liegen in `core/voices/`. Erzeugt mit `audio-workshop/` |
| `soundlab/` | Werkzeug zum Anhören und Aufnehmen, für das Spiel nicht nötig |
| `loading.js` | Was vor dem Start geladen wird, Anteile am Ladebalken |
| `main.js` | Steuerung, Anzeige, Ablauf |
| [`core/`](../../core) | Mit anderen Spielen geteilt: Figuren, Hände, Steuerung, Verbindung, Ton, Soundboard, Anzeige |

## Bedienung

WASD laufen, Maus umschauen, E oder Klick benutzen (manches gedrückt halten), Esc Einstellungen.
1 bis 6 Emotes (Liste mit Q). Schaut man jemanden an: E für High five oder zum Weitergeben, F zum Schubsen.
Q halten öffnet das Emote-Rad: aus der Mitte in eine Kategorie ziehen, dahinter klappt in Zugrichtung ein Fächer auf, weiterziehen und loslassen. Vor dem Senderchef ist das so unklug wie jedes Emote.

## Soundboard

Die Tondateien gehören nicht zum Spiel. Jeder lädt sie einmal selbst („Sounds laden“ in der Lobby oder im Esc-Menü, alle Dateien auf einmal oder hineinziehen). Der Browser merkt sie sich, übers Netz geht nur, welcher Knopf gedrückt wurde. Eine Datei heißt wie ihr Knopf, etwa `stop-it.mp3`; die Kennungen stehen in `soundboard.js`.

Wem eine Datei fehlt, der hört eine nachgesprochene Fassung in der Stimme des Characters (`core/soundboard/clips/board-<id>-<1 bis 4>.mp3`, Texte in `core/soundboard/clips/board.json`, erzeugt mit `audio-workshop/memes.py` im Ordner darüber).

Der Ordner `lokal/` ist nicht im Git. Er enthält die Originale (`lokal/memes/`), die fertigen Schnipsel zum Teilen (`lokal/schnipsel/`) und den Schnittplatz (`lokal/schnittplatz/`). Liegt er da, bedient `npm run soundlab` zusätzlich http://localhost:8090/schnittplatz/. Ein Ordner an anderer Stelle geht mit `LOKAL=/pfad npm run soundlab`.

Ein High five klappt nur, wenn beide kurz nacheinander drücken, und macht beide kurz schneller.
Gegenstände nimmt man jederzeit mit E und legt sie mit E an ihrem leeren Platz wieder ab. Türen bleiben offen, bis jemand sie schließt. In der Sendung macht, wer als Figur durch die Studiotür kommt oder geht, hinter sich zu, außer die Crew bringt gerade die Ziege oder den Superfan hinaus.
Leertaste springt, C duckt sich, solange man C gedrückt hält. Im Publikum gibt es einen freien Platz. Wer dort sitzt, fällt dem Senderchef nicht auf.
Beim Umbau packt E eine Kulisse an und lässt sie wieder los. Zu zweit rollt sie fast doppelt so schnell. Vorher muss der Vorhang vor dem Requisitenraum auf (E am Seil neben dem Tor), danach wieder zu: Ist der offene Raum auf Sendung, kostet das Quote.
Den Superfan packt E. Danach schrumpft immer wieder ein Ring: E im grünen Bereich hält den Griff, daneben reißt er sich los. Zu zweit gibt es keinen Ring, er kann sich dann nicht losreißen.

Die Requisite liegt nach der Pointe auf dem Tisch des Moderators. Von dort holt man sie für die nächste Pointe oder bringt sie zurück ins Regal. Liegt sie länger als 30 s dort, kostet das Quote, und danach alle 30 s wieder.

Kameras führt man von Hand (E an der Kamera) oder am Joystick in der Regie, dort wählen 1 bis 3 die Kamera. Die Maus schwenkt und neigt, das Mausrad zoomt. A und D schwenken, W und S zoomen auch. R halten fährt zurück auf Anfang, E lässt los. Der Joystick ist deutlich träger und nur für den Notfall da.
Beim Kochen kennt nur die Regie das Rezept, das Studio bringt die Zutaten, und der Ton hört, wenn der Topf zu heiß wird. Ab vier Leuten kocht jemand aus der Crew.
Manchmal geht der Moderator beleidigt hinaus. Dann stellt sich jemand hinter den Tisch (E) und macht mit 1 bis 6 die Gesten, die nur die Regie kennt.
Der Außenreporter meldet sich von der Straße. Kamera 4 wartet auf einem Wagen in der Regie, das Mikro liegt in der Tonkabine, beides muss mit hinaus. E hält das Mikro hin oder zurück, wer Kamera 4 trägt, zoomt mit dem Mausrad. Wen er befragen soll, weiß nur die Regie, und wenn ein Bus kommt, regelt der Ton den Pegel.
Im Quiz sieht nur der Kandidat, welches Emote zu welcher Antwort gehört. Das richtige Emote kennt nur die Regie, und der Rest der Crew zeigt es ihm heimlich. Beim Wetter nennt der Moderator den Ort nur mündlich und wiederholt ihn etwa alle zwölf Sekunden.

Über „Sendung“ in der Lobby stellt der Host ein, wie lang sie wird (2 bis 12 Rubriken) und was vorkommen darf. Ohne Auswahl ist alles zufällig.

Vor der Sendung läuft ein Vorlauf: Die Crew beginnt in der Garderobe und geht durch den Flur ins Studio. Das Publikum kommt herein, der Moderator spricht alles ab und übt das Klatschen. Wer den Daumen hebt, ist bereit. Sind alle bereit, startet der Countdown früher. Der Host kann den Vorlauf in der Lobby abschalten.
Bleiben Aufgaben offen, nachdem die Zeit abgelaufen ist, kostet das Quote, und zwar umso mehr, je länger sie liegen. Dann kann die Crew am mittleren Knopf rechts an der Wand eine Notfall-Werbepause ausrufen (E halten; kurz drücken schaltet dort den Film): Die Uhren stehen still, bis alle mit dem Daumen hoch bereit sind, danach geht es weiter.

Den Schwierigkeitsgrad stellt der Host in der Lobby ein. Wie oft Pannen kommen, hängt zusätzlich von der Spielerzahl ab (`tuning` in `mishaps.js`).

Erfahrung: Jede gespielte Rubrik bringt Punkte, abhängig von Note und Stufe (Praktikum, Vorabend, Primetime). Abgesetzte Sendungen zählen nur die fertigen Rubriken, wer vorher geht, bekommt nichts. Damit steigt das Level und schaltet neue Rubriken und Pannen frei. Längere Sendungen bringen mehr, und ohne eine 1 begrenzt eine Obergrenze den Gewinn, die mit der Länge der Sendung wächst. Der Host wählt in der Lobby die Komplexität, vorgeschlagen wird das niedrigste Level der Crew plus eins. Neue Rubriken lernt die Crew im Vorlauf: Eine Probe läuft ohne Uhr, Quote und Pannen, Fehler kosten nichts. Höchstens zwei Rubrikproben pro Sendung, dazu beim ersten Mal die Grundlagen und der Umbau, und alle Daumen hoch überspringt sie. Den Umbau probt die Crew einmal ganz, mit Vorhang auf und zu. Danach bauen im Vorlauf die Praktikanten um, und wer will, packt mit an. Eine neue Panne kommt allein, mit einem erklärenden Satz und doppelter Zeit. Der Spielstand liegt im Browser. Die Sicherung auf der Startseite lädt eine Datei mit allem, also Name, Character und Fortschritt aller Spiele, und stellt sie von dort wieder her. Der Character im Editor hat eine eigene Datei ohne Erfahrung.

Die Quote startet bei 50 Prozent: Gelungenes hebt sie, Pannen und liegengebliebene Aufgaben senken sie, und ohne Störung zieht sie zur Mitte zurück. Fällt sie auf null, ist die Sendung abgesetzt. Danach liegt ein Kreisblatt mit Gesamtnote (1+ bis 6), Quotenverlauf, Höhepunkten, Noten für Rubriken, Pannen, Bild und Ton und Pünktlichkeit sowie einem Preis für jede Person. Der Host kommt über „Zurück in die Lobby“ wieder zurück, damit Spätankömmlinge für die nächste Sendung beitreten können.

## Lizenz

[MIT](LICENSE). In `core/vendor/` liegen [Three.js](https://threejs.org) und [PeerJS](https://peerjs.com), beide unter MIT-Lizenz.
