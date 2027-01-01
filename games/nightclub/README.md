# Nachtclub

Ein leerer Club als Probe für den gemeinsamen Kern in [`core/`](../../core): ein Raum mit Bar, Tanzfläche und Lichtern. Man kann laufen, springen, ducken, Emotes machen, das Soundboard benutzen, abklatschen und schubsen. Freunde kommen über den Einladungslink dazu (Pause mit Esc). In der Lobby sieht man die Gruppe, wählt eine Stimme und probiert Emotes aus.

Es gibt noch keine Figuren, keine Aufgaben und keine Musik. Die Stimmen der Emotes und die Geräusche der Figuren kommen aus [`core/voices/`](../../core/voices).

| Datei | Inhalt |
|---|---|
| `layout.js` | Raumplan: Wände, Tresen, Startplätze |
| `rules.js` | Spielregeln (ohne Netz und Grafik, getestet) |
| `world.js` | Aufbau und Darstellung in 3D |
| `main.js` | Beitreten, Netz, Steuerung, Bildschleife |
