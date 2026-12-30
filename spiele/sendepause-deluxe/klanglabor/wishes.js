// Was aufgenommen werden soll, alles allein machbar. Reihenfolge = Wichtigkeit.
// [Klang, Titel, Anleitung, Sekunden, lohnende Varianten, Filter]
// Filter: Figur aus disguise.js (je nach Stimmfilter oben auf der Seite), 'applause' = vervielfachen, null = unverändert, nur für Geräusche ohne Stimme
export const WISHES = [
  { group: 'Zuerst: hört man ständig', items: [
    ['goat', 'Ziege meckert', '„Määääh“ auf einem langen Ton. Das Zittern macht der Filter.', 1, 4, 'goat'],
    ['step', 'Schritt', 'Mit dem Schuh einmal auf harten Boden treten, Mikro nah am Boden.', 0.2, 4, null],
    ['pickup', 'Etwas nehmen oder geben', 'Einen kleinen Gegenstand vom Tisch greifen, Mikro nah dran.', 0.4, 3, null],
    ['click', 'Knopf am Pult', 'Einen dicken Schalter oder Kugelschreiber einmal drücken.', 0.2, 3, null],
    ['laugh', 'Publikum lacht', 'Lach jede Runde anders: kichern, prusten, grölen.', 2, 3, 'crowd'],
  ] },
  { group: 'Danach: die Pannen', items: [
    ['rude', 'Kurz vor dem Fluch', 'Ein kurzer, wütender Grunzer. Danach kommt der gesprochene Fluch.', 0.8, 3, 'host'],
    ['inhale', 'Anlauf zum Niesen', '„Haaa … haaa …“, stockend einatmen.', 0.8, 3, 'host'],
    ['sneeze', 'Niesen', 'Ein übertriebenes „Haaatschi!“.', 1.2, 2, 'host'],
    ['munch', 'Ziege frisst', 'Knäckebrot oder Möhre mit offenem Mund kauen, ohne Stimme.', 0.8, 3, null],
    ['burp', 'Ziege rülpst', 'Rülpsen, echt oder gespielt.', 0.9, 2, 'deep'],
    ['yawn', 'Publikum gähnt', 'Lang und laut gähnen: „Uuaaaah“. Kommt, kurz bevor der Saal einschläft.', 1.8, 3, 'crowd'],
    ['snore', 'Publikum schnarcht', 'Einmal ein- und ausschnarchen.', 1.8, 3, 'deep'],
    ['squeal', 'Superfan kreischt', '„Iiiih!“ oder ein kurzer Satz wie „Ein Autogramm!“. Muss nicht hoch sein, das macht der Filter.', 1.5, 5, 'fan'],
    ['gasp', 'Publikum erschrickt', 'Jede Runde ein erschrockenes „Ooh!“, „Huch!“ oder „Hhh!“, immer gleich am Anfang.', 0.8, 3, 'crowd'],
    ['rattle', 'Kamera reparieren', 'Mit dem Schraubendreher an etwas Metallischem drehen und kratzen, dabei ein bisschen poltern.', 1.2, 2, null],
    ['bossStep', 'Schritt vom Chef', 'Schwerer Schuh auf Holz oder Fliesen, langsam und wichtig.', 0.4, 3, null],
    ['door', 'Tür vom Chef', 'Knarrende Tür langsam öffnen, dann die Klinke fallen lassen.', 1.2, 1, null],
  ] },
  { group: 'Technik im Studio', items: [
    ['crackle', 'Feuer auf dem Herd', 'Bonbonpapier oder Backpapier dicht am Mikro zerknüllen.', 2, 3, null],
    ['flicker', 'Licht flackert', 'Mit dem Fingernagel schnell gegen eine Glühbirne oder ein Glas ticken.', 1, 1, null],
    ['powerdown', 'Strom fällt aus', 'Staubsauger oder Ventilator ausschalten und auslaufen lassen.', 2, 1, null],
    ['powerup', 'Strom ist wieder da', 'Staubsauger oder Ventilator einschalten.', 1.5, 1, null],
    ['ring', 'Wecker im Paket', 'Ein mechanischer Wecker oder eine Fahrradklingel.', 1.5, 1, null],
  ] },
  { group: 'Kür', items: [
    ['shout', 'Crew ruft „Sendepause!“', 'Ruf es jede Runde im selben Moment, laut und fröhlich. Kommt nach der Schlussmusik.', 1.5, 2, 'crowd'],
    ['clap', 'Einmal klatschen', 'Ein einzelner, trockener Klatscher.', 0.2, 4, null],
    ['five', 'High five', 'Kräftig in die eigene Hand oder auf den Oberschenkel schlagen, ohne Stimme.', 0.3, 3, null],
    ['ovation', 'Großer Applaus', 'Ein paar Runden klatschen, dann auf „Stimme“ umstellen und jubeln.', 5, 1, 'applause'],
    ['cheer', 'Publikum jubelt', '„Juhuuu!“, „Wuhuuu!“, „Jaaa!“, jede Runde anders.', 2, 2, 'crowd'],
    ['murmur', 'Publikum tuschelt', 'Jede Runde leise murmeln, als wäre gerade etwas passiert.', 2, 3, 'murmur'],
    ['spray', 'Feuerlöscher', 'Sprühdose. Falls keine da ist: Fahrradpumpe oder Haartrockner kurz an und aus.', 1.4, 1, null],
    ['coffee', 'Kaffeemaschine', 'Etwas in eine Tasse gießen oder die Maschine röcheln lassen.', 1.5, 1, null],
    ['quack', 'Gummiente', 'Selbst quaken: „Näk näk“.', 0.4, 2, 'duck'],
    ['lever', 'Großer Hebel', 'Locher, Tacker oder Sicherungskasten: ein sattes Klacken.', 0.3, 2, null],
    ['snip', 'Kabel durchschneiden', 'Eine Schere nah am Mikro zuschnappen lassen.', 0.2, 2, null],
  ] },
];
