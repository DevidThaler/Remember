// Echte Südtirol-Fotos von Wikimedia Commons (CC BY-SA, Namensnennung nötig), wechseln täglich.
export const PHOTOS = [
  ['img/villnoess.jpg', 'Villnöß · St. Magdalena und Geisler', 'Gigitreosei56, CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:La_chiesa_di_S._Maddalena_e_le_Odle_sullo_sfondo.jpg'],
  ['img/seceda.jpg', 'Gröden · Seceda', 'Fede021, CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Dal_Seceda_vista_sulle_Odle.jpg'],
  ['img/seiser-alm.jpg', 'Seiser Alm · Langkofel', 'H. Zell, CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Alpe_di_Siusi_-_View_from_Seceda.jpg'],
  ['img/prags.jpg', 'Pragser Wildsee', 'Walter799, CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Braies_Sunrise.jpg']
];
export const photoOfDay = d => PHOTOS[Math.floor(d / 864e5) % PHOTOS.length];
