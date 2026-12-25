# Gierki imprezowe: instrukcja dla Claude'a

Hub gier imprezowych: jeden serwer Node (`ws`, bez bazy, stan w pamięci), strona w czystym JS bez budowania. Każdy gra na swoim telefonie. Opis gier dla ludzi: `README.md`.

## Jak czytać ten kod tanio
- Do jednej gry wystarczą zwykle: `games/<group>.js`, `public/views/<group>.js` i jej wpis w `public/games.js`. Nie czytaj reszty na zapas.
- Długie pliki mają nagłówki `// ----------`. Najpierw `grep -n -- '----------' plik`, potem tylko potrzebny fragment.
- **Nigdy nie czytaj w całości:** `public/rules*.js` (jedna gra = jedna linia, `grep '^ "makao"' public/rules.js`), `public/lang.js` (działy), `data/**`, `public/vendor/`.
- Testy jednej gry: `npm test -- makao` (fragment nazwy pliku albo testu). Wszystkie: `npm test`, ok. pół minuty.

## Mapa
| Gdzie | Co |
|---|---|
| `public/games.js` | **spis gier**: nazwa, grupa, liczba osób, kolor, ikona, opisy. Wspólny dla serwera i strony |
| `server.js` | połączenia, wejście do pokoju, wiadomości lobby, `SETTINGS` (dozwolone ustawienia) |
| `lib/room.js` | pokój, rozdanie, widok gracza, punkty wieczoru, `MODULES` (moduły gier), `MESSAGES` |
| `lib/util.js`, `lib/i18n.js`, `lib/static.js` | losowanie i gracze; tłumaczenia treści; pliki strony |
| `public/app.js` | połączenie, hub, dołączanie, `render()`, zegary |
| `public/common.js` | `window.App` (skrót `A`): stan strony i klocki `header`, `footer`, `secretBox`, `playersList`, `on`, `each`, `ctx` |
| `public/ui.js`, `public/i18n.js` | ikony, awatary, dźwięk, QR; język strony |
| `public/lang.js`, `public/rules.js`, `rules.en.js`, `rules.de.js` | teksty aplikacji `[pl, en, de]`; zasady gier |
| `public/views/lobby.js` | lobby i ustawienia gier |
| `data/`, `data/i18n/` | treści gier i ich tłumaczenia (formaty w README) |

| `group` (plik w `games/` i `public/views/`) | Gry | Stan |
|---|---|---|
| `impostor.js` | `pytania`, `slowa` | `room.cur`, fazy `play` `vote` `result` |
| `wolf.js` | `wilkolak` | `room.w`, fazy `night` `day` `wvote` `wlynch` `wend` |
| `narrator.js` | `czarne`, `kalambury`, `ranking` | `room.s`, faza `show` |
| `table.js` | `stol` (Okrągły Stół) | jw. |
| `agents.js` | `agenci` (Tajni agenci) | jw. |
| `party.js` | `fala`, `milion`, `zdanie`, `czolko`, `panstwa` | jw. |
| `cards.js` | `makao`, `pan`, `kent`, `oszust`, `duren`, `piotrus` | jw. |
| `rules` (bez plików) | `kontakt` | same zasady |

## Przepływ
1. Telefon wysyła `{ t: 'typ', … }`. Obsługa: `LOBBY` w `server.js` albo `messages` w module gry: `(ctx, m)`, `ctx = { room, player, isHost }`.
2. Wynik: nic = odśwież wszystkim, `false` = zignoruj, tekst = błąd tylko dla tego gracza.
3. Serwer wysyła każdemu cały jego widok pokoju (`view()` w `lib/room.js`). **Tajne rzeczy (role, hasła, cudze karty) odcina serwer** w `view` modułu gry, nigdy strona.
4. Strona rysuje wszystko od nowa: `html(x)` zwraca napis, potem `bind()` podpina przyciski. Wszystko od graczy i z treści przez `esc()`.

## Wiadomości
- Wejście: `create`, `join`, `rejoin` (własnym kluczem), `leave`. Serwer odpowiada `joined`, `state`, `error`, `gone`.
- Lobby: `lang`, `settings`, `start`, `next` (następna runda Impostora i Wilkołaka), `lobby` (wróć), `letin` (wpuść z powrotem), `kick`.
- Wspólne dla `room.s`: `snext` (następna runda, jeszcze raz), `sreveal` (pokaż wszystkim), `sknow` (Czarne historie: znam to).
- Impostor: `ready`, `nextspeak`, `forcevote`, `vote`, `endvote`, `iguess` (złapany zgadł słowo).
- Wilkołak: `wact` (ruch w nocy), `wready`, `wforce`, `wvote`, `wskip` (nie czekaj), `wnext`.
- Kalambury: `kstart` (zegar), `kguess` (kto zgadł). Ranking: `rorder`, `rconfirm`, `rgmove` (wspólny typ zdalnie).
- Okrągły Stół: `apick`, `asend`, `areject`, `aback`, `avote` (zdalnie), `acard`, `akill`.
- Tajni agenci: `gclue` (zdalnie), `gopen`, `gend`, `gteam`, `gcap`.
- Karcianki: `k`, rundowe: `p`; rodzaj ruchu w polu `a`, obsługa w `action()` modułu.

## Nowa gra: lista kroków
1. Wpis w `public/games.js`. Kafelek, lobby, limit osób i test „startuje dla 1 gracza” działają już z niego.
2. Logika:
   - karcianka: dopisz w `games/cards.js` do `start`, `action`, `view`, a jeśli trzeba, do `skip` i `result`;
   - rundowa: w `games/party.js` do `newCard`, `reveal`, `action`, `view`;
   - inna: nowy `games/<group>.js` (co musi mieć, opisuje komentarz przy `MODULES` w `lib/room.js`) i wpis w `MODULES`.
3. Widok: funkcja w `public/views/cards.js` albo `party.js`; dla nowej grupy nowy plik z `window.VIEWS.<group> = { html, bind, todo }` i `<script>` w `public/index.html`.
4. Pełne zasady w `rules.js`, `rules.en.js`, `rules.de.js`.
5. Nowe napisy w `public/lang.js` (en i de), treści w `data/` i `data/i18n/`.
6. Ustawienie gry: domyślna wartość w `createRoom`, dozwolone wartości w `SETTINGS`, przełącznik w `options` i `bind` w `views/lobby.js`.
7. Testy w `test/<group>.js`. `test/registry.js` sam zgłosi brak zasad, tłumaczeń opisu, pliku albo wpisu w tej instrukcji.

## Zasady projektu
- Apka ma być prosta: odciąża prowadzącego i pokazuje właściwe rzeczy właściwym osobom. Nie musi pilnować wszystkiego.
- Każda gra startuje już od 1 osoby (do testów). Zalecane minimum jest tylko podpowiedzią.
- Zasady gry mają być bardzo szczegółowe, krok po kroku, tak żeby nikt nie mógł się pomylić.
- „Obok siebie” wszystko mówi się na głos. „Zdalnie” (`settings.remote`) apka przejmuje to, czego nie da się zrobić przy stole.
- Czarne historie: nie pokazuj właścicielowi treści ani rozwiązań, bo sam chce w nie grać.
- Większe porcje treści właściciel generuje w Gemini i wkleja; Claude je sprawdza i dodaje.
- Napisy w kodzie są po polsku, tłumaczy je `lang.js`. Komentarze po polsku, krótkie, mówią dlaczego.
- Zmiana: gałąź → `npm test` → pull request → scalenie do `main`. Render wdraża `main`; restart kończy trwające gry.
- Zmieniasz układ plików, wiadomości albo kroki? Popraw ten plik w tym samym pull requeście.
