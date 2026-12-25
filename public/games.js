'use strict';
// Spis gier: jedyne miejsce, w którym gra jest zarejestrowana. Czyta go i serwer, i strona.
// Kolejność = kolejność kafelków. Pola:
//   group   – który plik ją obsługuje: games/<group>.js (serwer) i public/views/<group>.js (widok); 'rules' = same zasady
//   min/max – dla ilu osób jest gra (min to tylko podpowiedź, wystartować może 1 osoba); max 16 = bez limitu
//   time    – ile minut; tint – kolor (karcianki mają wspólny); content – plik tłumaczeń treści data/i18n/<content>.json
//   tag     – hasło na kafelku; desc – opis; remote – co działa inaczej w trybie zdalnym (opcjonalne); icon – środek SVG 24×24
(function () {
  const GAMES = {
    fala: {
      group: 'party', name: 'Na jednej fali', short: 'Na fali', min: 2, max: 16, time: 15, tint: '#3ed6c4', content: 'fala',
      tag: 'Traf w punkt na skali',
      desc: 'Jedna osoba zna ukryty punkt na skali i daje skojarzenie. Reszta celuje wskazówką jak najbliżej.',
      icon: '<path d="M2.500 18a9.500 9.500 0 0 1 19 0Z"/><path d="m12 18 4.500-6"/><path d="M12 5.500V3M4.500 9 3 7.500M19.500 9 21 7.500"/>',
    },
    zdanie: {
      group: 'party', name: 'Dokończ zdanie', short: 'Zdanie', min: 3, max: 10, time: 25, tint: '#ff7a70', content: 'zdania',
      tag: 'Najgłupsza odpowiedź wygrywa',
      desc: 'Czerwona karta to zdanie z luką, białe to odpowiedzi. Sędzia wybiera najśmieszniejszą. Humor dla dorosłych.',
      icon: '<rect x="3" y="4" width="11" height="15" rx="2"/><path d="M17 6.500l2.300.6a2 2 0 0 1 1.400 2.400l-2.300 9a2 2 0 0 1-2.400 1.400"/><path d="M6 8.500h5M6 14.500h1.500M9.500 14.500H11"/>',
    },
    milion: {
      group: 'party', name: 'Milion, ale…', short: 'Milion, ale', min: 3, max: 16, time: 15, tint: '#ffd166', content: 'milion',
      tag: 'Bierzesz czy nie bierzesz?',
      desc: 'Milion złotych albo ktoś 10/10, ale jest haczyk. Zgadnijcie, co wybierze dana osoba.',
      icon: '<circle cx="12" cy="12" r="9"/><path d="M8.500 16V8.500l3.500 4 3.500-4V16"/>',
    },
    czolko: {
      group: 'party', name: 'Czółko', short: 'Czółko', min: 2, max: 16, time: 10, tint: '#ffa24d', content: 'kalambury',
      tag: 'Ile haseł w minutę?',
      desc: 'Masz hasło na czole i 60 sekund. Reszta tłumaczy, ty zgadujesz, ile zdążysz.',
      remote: 'Hasło widzą tylko inni, na swoich telefonach.',
      icon: '<rect x="4" y="2.500" width="16" height="8" rx="2"/><path d="M8.500 6.500h7"/><path d="M6 13.500a6 7.500 0 0 0 12 0"/><path d="M9.500 14v.01M14.500 14v.01M10 17.300c1.200.9 2.800.9 4 0"/>',
    },
    panstwa: {
      group: 'party', name: 'Państwa-miasta', short: 'Państwa', min: 2, max: 10, time: 15, tint: '#7cb3ff', content: 'panstwa',
      tag: 'Jedna litera i STOP!',
      desc: 'Jedna litera, sześć kategorii. Kto pierwszy wypełni wszystko, woła STOP. Punkty liczą się same.',
      icon: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.800 6 3.800 9s-.8 6-3.800 9c-3-3-3.800-6-3.800-9S9 6 12 3Z"/>',
    },
    pytania: {
      group: 'impostor', name: 'Impostor: pytania', short: 'Pytania', min: 4, max: 16, time: 10, tint: '#a78bff', content: 'questions',
      tag: 'Kto odpowiada na inne pytanie?',
      desc: 'Prawie wszyscy dostają to samo pytanie, impostorzy podobne. Odpowiadacie na głos i szukacie, kto kręci.',
      icon: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/><path d="M8.6 8.8a2 2 0 1 1 2.7 1.9c-.6.2-.8.6-.8 1.1M10.5 14v.01"/>',
    },
    slowa: {
      group: 'impostor', name: 'Impostor: słowa', short: 'Słowa', min: 4, max: 16, time: 10, tint: '#f79be0', content: 'words',
      tag: 'Kto ma inne słowo?',
      desc: 'Impostor ma inne słowo niż reszta. Mówicie skojarzenia i wykrywacie, kto nie pasuje.',
      icon: '<path d="M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"/><path d="M7.500 8.500h9M7.500 12h5"/>',
    },
    wilkolak: {
      group: 'wolf', name: 'Wilkołak', short: 'Wilkołak', min: 6, max: 16, time: 20, tint: '#a9b4e8',
      tag: 'Nocą giną, w dzień oskarżają',
      desc: 'Nocą wilkołaki zjadają mieszkańców, w dzień wioska szuka winnych. Telefon jest narratorem, nikt nie odpada z zabawy.',
      icon: '<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500Z"/><path d="M17 3v4M15 5h4"/>',
    },
    czarne: {
      group: 'narrator', name: 'Czarne historie', short: 'Czarne historie', min: 2, max: 16, time: 10, tint: '#ff7a70', content: 'riddles',
      tag: 'Zagadki na „tak” i „nie”',
      desc: 'Jedna osoba zna rozwiązanie zagadki, reszta zadaje jej pytania na „tak/nie”.',
      icon: '<path d="M8 11h8v10H8z"/><path d="M12 11V9"/><path d="M12 9c-1.800 0-2.500-1.200-2.500-2.300C9.500 5 12 2.500 12 2.500S14.500 5 14.500 6.700C14.500 7.800 13.800 9 12 9Z"/><path d="M5 21h14"/>',
    },
    kalambury: {
      group: 'narrator', name: 'Kalambury', short: 'Kalambury', min: 3, max: 16, time: 15, tint: '#6fdc8c', content: 'kalambury',
      tag: 'Pokaż hasło bez słów',
      desc: 'Telefon losuje hasło tylko dla pokazującego. Kolejka zmienia się sama.',
      remote: 'Potrzebne są kamerki, żeby widzieć pokazującego.',
      icon: '<path d="M4 5c5 2 11 2 16 0v7c0 5-4 8-8 9-4-1-8-4-8-9Z"/><path d="M7.500 10.500c.8-.8 2-.8 2.800 0M13.700 10.500c.8-.8 2-.8 2.800 0M8.500 14.500c2 2 5 2 7 0"/>',
    },
    ranking: {
      group: 'narrator', name: 'Ranking', short: 'Ranking', min: 3, max: 16, time: 10, tint: '#ffd166', content: 'rankings',
      tag: 'Zgadnij, jak to ułożył',
      desc: 'Jedna osoba układa ranking po cichu, reszta zgaduje wspólnie, jak go ułożyła.',
      remote: 'Grupa układa wspólny typ w apce i od razu widać, ile trafiła.',
      icon: '<path d="M4 21v-7h5v7M9.500 21V4h5v17M15 21V10h5v11M2.500 21h19"/>',
    },
    stol: {
      group: 'table', name: 'Okrągły Stół', short: 'Okrągły Stół', min: 5, max: 10, time: 30, tint: '#ffa24d',
      tag: 'Misje, zdrajcy i Merlin',
      desc: 'Ukryte drużyny dobrych i złych, misje i sabotaż. Od 5 do 10 osób.',
      remote: 'Na skład misji głosujecie w apce, a nie kciukami.',
      icon: '<path d="M12 2.500 20 5.500v6c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10v-6Z"/><path d="M12 7v9M8.500 10.500h7"/>',
    },
    agenci: {
      group: 'agents', name: 'Tajni agenci', short: 'Tajni agenci', min: 4, max: 16, time: 20, tint: '#7cb3ff', content: 'agenci',
      tag: 'Dwie drużyny, jedno skojarzenie',
      desc: 'Dwie drużyny, 25 słów. Kapitan daje jedno skojarzenie i liczbę, drużyna zgaduje. Od 4 osób.',
      remote: 'Kapitan wpisuje podpowiedź i liczbę, a apka pilnuje, ile słów można odkryć.',
      icon: '<path d="M7 10 8.500 4h7L17 10M2.500 10h19"/><circle cx="7.500" cy="16.500" r="3.500"/><circle cx="16.500" cy="16.500" r="3.500"/><path d="M11 16c.6-.6 1.400-.6 2 0"/>',
    },
    kontakt: {
      group: 'rules', name: 'Kontakt', short: 'Kontakt', min: 3, max: 10, time: 15, tint: '#3ed6c4',
      tag: 'Same zasady, bez telefonu',
      icon: '<circle cx="8.500" cy="12" r="5.500"/><circle cx="15.500" cy="12" r="5.500"/>',
    },
    makao: {
      group: 'cards', name: 'Makao', short: 'Makao', min: 2, max: 8, time: 10,
      tag: 'Klasyk z walką i żądaniami',
      desc: 'Klasyk: dokładasz do koloru lub figury, dobierasz, walczysz i krzyczysz „Makao!”. Do 8 osób.',
      icon: '<rect x="4.500" y="2.500" width="15" height="19" rx="2.500"/><path d="M12 7s-4 3-4 5.300c0 2 2.600 2.500 4 .7 1.400 1.800 4 1.300 4-.7C16 10 12 7 12 7ZM12 13v3.500M10.500 16.500h3"/>',
    },
    pan: {
      group: 'cards', name: 'Pan', short: 'Pan', min: 2, max: 4, time: 10,
      tag: 'Zrzuć karty, nie zostań Panem',
      desc: 'Pozbądź się kart, dokładając coraz wyższe. Ostatni zostaje Panem. 2–4 osoby.',
      icon: '<path d="M3 7.500 7.500 12 12 4.500 16.500 12 21 7.500 19 18H5Z"/><path d="M5 21h14"/>',
    },
    kent: {
      group: 'cards', name: 'Kent', short: 'Kent', min: 4, max: 10, time: 15,
      tag: 'Pary i tajne znaki',
      desc: 'W parach zbieracie cztery takie same karty i dajecie partnerowi tajny znak. Wszyscy grają naraz.',
      remote: 'Tajny znak musi przejść przez rozmowę, np. umówione słowo. Ustalcie go z partnerem na osobności.',
      icon: '<path d="M2.500 12S6 6 12 6s9.500 6 9.500 6"/><path d="M5 14.500 3.500 17M9.500 16.500 9 19.500M14.500 16.500l.5 3M19 14.500l1.500 2.500M2.500 12S6 17 12 17s9.500-5 9.500-5"/>',
    },
    oszust: {
      group: 'cards', name: 'Oszust', short: 'Oszust', min: 3, max: 8, time: 15,
      tag: 'Kłam albo sprawdzaj',
      desc: 'Kładziesz karty zakryte i mówisz, co to. Kłamać wolno, byle nie dać się złapać. Do 8 osób.',
      icon: '<rect x="3" y="5" width="11" height="16" rx="2" transform="rotate(-8 8.500 13)"/><path d="M12 3.500 19 4.500a2 2 0 0 1 1.700 2.200L19 18.500a2 2 0 0 1-2 1.700"/><path d="M8.500 9.500v4.500M8.700 17v.01"/>',
    },
    duren: {
      group: 'cards', name: 'Dureń', short: 'Dureń', min: 2, max: 6, time: 15,
      tag: 'Atak, obrona i atut',
      desc: 'Atakujesz i bronisz się wyższą kartą albo atutem. Kto zostanie z kartami, jest durniem.',
      icon: '<path d="M5 16C3.500 11 3.500 8 3 5c3 .5 5 2.500 6 5 .5-3 1.500-5 3-7 1.500 2 2.500 4 3 7 1-2.500 3-4.500 6-5-.5 3-.5 6-2 11Z"/><path d="M5 20.500h14"/>',
    },
    piotrus: {
      group: 'cards', name: 'Piotruś', short: 'Piotruś', min: 2, max: 8, time: 5,
      tag: 'Nie zostań z Piotrusiem',
      desc: 'Ciągniecie od siebie karty i zbieracie pary. Kto zostanie z Piotrusiem? Do 8 osób.',
      icon: '<rect x="4.500" y="2.500" width="15" height="19" rx="2.500"/><path d="m12 7.500 1.400 2.900 3.100.4-2.300 2.200.6 3.200-2.800-1.600-2.800 1.600.6-3.200-2.300-2.200 3.100-.4Z"/>',
    },
  };
  const inGroup = (...groups) => Object.keys(GAMES).filter((g) => groups.includes(GAMES[g].group));
  const api = {
    GAMES, inGroup,
    PLAYABLE: Object.keys(GAMES).filter((g) => GAMES[g].group !== 'rules'), // da się wybrać w pokoju
    SHOW: inGroup('narrator', 'table', 'agents', 'party', 'cards'), // stan w room.s, faza 'show'
  };
  if (typeof module !== 'undefined') module.exports = api; else window.Games = api;
})();
