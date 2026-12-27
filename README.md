# Gierki imprezowe

Mini hubik gier imprezowych, każdy gra na swoim telefonie.

- **Impostor: pytania** – prawie wszyscy dostają to samo pytanie, impostorzy podobne. Odpowiedzi mówicie na głos.
- **Impostor: słowa** – impostor ma inne słowo niż reszta; w 1. rundzie dostaje skojarzenie do powiedzenia.
- **Wilkołak** – telefon jako narrator: wilkołaki, wieśniacy, widząca, lekarz; noc, dzień, głosowanie.
- **Czarne historie** – jedna osoba zna rozwiązanie zagadki, reszta pyta na „tak/nie”.
- **Kalambury** – hasło widzi tylko pokazujący, kolejka rotuje, wybór 1 z 3 haseł (1–3 pkt), 60 sekund, zdalnie można rysować na telefonie.
- **Ranking** – jedna osoba układa ranking po cichu (może zmieniać, zatwierdza, pokazuje), reszta zgaduje.
- **Okrągły Stół** – ukryte role (Merlin, Parsifal, Zabójca, Morgana, Mordred, Oberon), misje i sabotaż, 5–10 osób. Głosowanie na skład na głos.
- **Tajni agenci** – dwie drużyny, plansza 25 słów, kapitanowie widzą klucz. Od 4 osób.
- **Kontakt** – tylko zasady (strona w aplikacji).
- **Tysiąc** – z prawdziwą talią tabelka wyników na jednym telefonie (2–4 graczy, `public/tysiac.js`); bez talii gra na telefonach dla 3 osób (`cards.js`).

Rundowe (logika w `party.js`, widok w `public/partyui.js`):
- **Na jednej fali** – ukryty punkt na skali i jedno skojarzenie (`data/fala.json`: `[lewy, prawy]`).
- **Milion, ale…** – milion albo 10/10 z haczykiem (`data/milion.json`: `{ "milion": [], "dycha": [] }`).
- **Czółko** – 30, 60 albo 90 sekund zgadywania, hasła z `data/kalambury.json`.
- **Państwa-miasta** – litera, sześć kategorii (`data/panstwa.json`), STOP i wspólne sprawdzanie.
- **Dokończ zdanie** – karty [Cards Against Humanity](https://www.cardsagainsthumanity.com), licencja [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), tylko do użytku niekomercyjnego: angielskie w `data/cah.json` (z [json-against-humanity](https://github.com/crhallberg/json-against-humanity)), polskie w `data/cah-pl.json` (z [CardsAgainstMorality](https://github.com/loloToster/CardsAgainstMorality)). Format: `{ "zdania": [], "odpowiedzi": [] }`, luka to `____`. Zmiany: usunięta część kart o dzieciach, do pytań dodana luka.

- **Co to leci?** – 10 sekund losowego fragmentu piosenki i pytanie o rok (dokładny albo z zakresem), dekadę, „przed czy po”, wykonawcę lub tytuł. Logika w `nuta.js`, widok w `public/nutaui.js`.

Karciane (logika w `cards.js`, widok w `public/cardsui.js`, każdy widzi tylko swoje karty):
- **Makao** (do 8), **Pan** (2–4), **Kent** (4–10, w parach), **Oszust** (do 8), **Dureń** (2–6), **Piotruś** (do 8), **List miłosny** (2–4).

`public/ui.js`: ikony, awatary, dźwięk, niegasnący ekran, konfetti, kod QR. Zewnętrzne pliki: `public/vendor/qrcode.js` (MIT), czcionka Bricolage Grotesque (OFL).

Pełne zasady każdej gry są w `public/rules.js` (przycisk „Zasady” w aplikacji).

**Liczniki do prawdziwych kart** (`public/licznik.js`): przy grze obok siebie apka pyta „Macie talię?”. Makao (wygrane albo punkty karne), Pan, Dureń i Piotruś (przegrane), Oszust (wygrane), Kent (litery par), List miłosny (listy).

**Obok siebie / Zdalnie** (pytanie po otwarciu apki i przełącznik w lobby, `settings.remote`): zdalnie gracie przez rozmowę grupową, a apka przejmuje to, co przy stole robi się na głos: podpowiedzi w Tajnych agentach, głosowanie w Okrągłym Stole i wspólny typ w Rankingu. Czółko pokazuje wtedy hasło tylko innym.

## Uruchomienie lokalnie
```
npm install
npm start      # http://localhost:3000
npm test       # test end-to-end z 5 sztucznymi graczami
```

## Poza samymi grami
- **Testowanie w pojedynkę**: w lobby „+ Boty do testów” dodaje graczy (`bots.js`), którzy klikają cokolwiek dozwolonego. Startujesz i idziesz dalej ty.
- **Duży ekran**: telewizor lub laptop pod adresem `/tv`, po wpisaniu kodu pokoju pokazuje planszę, zegar i wyniki.
- **Ktoś bez telefonu**: gospodarz dodaje gościa, który gra na jego telefonie (poza grami z tajnymi kartami).
- **Po restarcie serwera** telefon gospodarza przywraca pokój, graczy i punkty (rozpoczęta runda przepada).
- Ocena „Dobra para?” po Impostorze: słabe pary wypadają z losowania w tym pokoju.
- `public/fx.js`: animacje, okienka, komunikaty. `public/lobby.js`: tabela ustawień gier. `data/emoji.json`: obrazkowa plansza Tajnych agentów.
- `public/sw.js` trzyma stronę w pamięci telefonu, więc otwiera się od razu, także gdy serwer dopiero się budzi.

## Deploy na Render
Repo ma `render.yaml`. W Renderze: New → Web Service → wybierz to repo (build: `npm install`, start: `npm start`).
Darmowy plan usypia po bezczynności, pierwsze wejście może trwać ok. pół minuty. Stan pokoi jest w pamięci, restart serwera kończy rozpoczęte rundy.

### Strona osobno od serwera (opcjonalnie)
Żeby strona pojawiała się od razu, można ją postawić na darmowym hostingu plików (np. Cloudflare Pages albo Netlify), a na Renderze zostawić sam serwer gry:
```
PARTY_SERVER=https://twoj-serwer.onrender.com npm run static
```
Zawartość `dist/` wgrywasz na hosting. Po każdej zmianie w `public/` zbuduj i wgraj ponownie.

## Dodawanie treści
- `data/questions.json`: `{ "topic", "q", "fake" }`
- `data/riddles.json`: `{ "riddle", "solution" }`
- `data/kalambury.json`: `{ "cat", "w": [hasła] }`
- `data/rankings.json`: `{ "title", "items": [5 rzeczy] }`
- `data/words.json`: `{ "cat", "crew", "imp", "hints": [3 skojarzenia] }`

- `data/piosenki.json`: `{ "swiat": [], "pl": [] }`, każda piosenka to `[wykonawca, tytuł, rok pierwszego wydania, "rock" | "taniec" | "pop"]`. Rok jest wpisany ręcznie, bo serwisy często podają datę remastera albo składanki.

## Muzyka
Przed każdą piosenką „Co to leci?” telefon gospodarza pyta publiczne API Deezera o 30-sekundową zapowiedź (bez klucza, przez JSONP), serwer wybiera właściwe nagranie, a telefon odtwarza z niego losowe 10 sekund. Serwer sam nie pyta, bo Deezer odrzuca adresy Rendera (403). Piosenek bez zapowiedzi gra nie używa. Regulamin Deezera pozwala na to tylko prywatnie i niekomercyjnie.

## Języki
Polski, angielski, niemiecki. Domyślnie język telefonu (inny niż te trzy: angielski), wybór na dole ekranu. Każdy gracz w pokoju ma swój.
- `public/lang.js`: teksty aplikacji `[pl, en, de]`; w kodzie zostaje polski, `public/i18n.js` podmienia go w gotowym HTML-u. Brak wpisu = tekst po polsku.
- `public/rules.en.js`, `public/rules.de.js`: zasady gier.
- `data/i18n/*.json`: treści gier `{ "polski tekst": ["en", "de"] }`. Po dodaniu treści w `data/` dopisz tu tłumaczenie, `npm test` pokaże, czego brakuje. Do tego czasu telefon tłumaczy ją automatem.
- Wpisywane słowa (Państwa-miasta, podpowiedź w Tajnych agentach zdalnie) tłumaczy darmowe MyMemory, prosto z telefonu i tylko gdy autor gra w innym języku. Gdy tłumacz nie odpowiada albo skończy się dzienny limit, widać oryginał.
- W Państwach-miastach to samo słowo w dwóch językach liczy się jak powtórka; Ł jest losowane tylko, gdy wszyscy grają po polsku.
