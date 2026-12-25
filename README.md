# Gierki imprezowe

Mini hubik gier imprezowych, każdy gra na swoim telefonie.

- **Impostor: pytania** – prawie wszyscy dostają to samo pytanie, impostorzy podobne. Odpowiedzi mówicie na głos.
- **Impostor: słowa** – impostor ma inne słowo niż reszta; w 1. rundzie dostaje skojarzenie do powiedzenia.
- **Wilkołak** – telefon jako narrator: wilkołaki, wieśniacy, widząca, lekarz; noc, dzień, głosowanie.
- **Czarne historie** – jedna osoba zna rozwiązanie zagadki, reszta pyta na „tak/nie”.
- **Kalambury** – hasło widzi tylko pokazujący, kolejka rotuje, 60 sekund od odkrycia hasła, punkty za zgadnięcie.
- **Ranking** – jedna osoba układa ranking po cichu (może zmieniać, zatwierdza, pokazuje), reszta zgaduje.
- **Okrągły Stół** – ukryte role (Merlin, Parsifal, Zabójca, Morgana), misje i sabotaż, 5–10 osób. Głosowanie na skład na głos.
- **Tajni agenci** – dwie drużyny, plansza 25 słów, kapitanowie widzą klucz. Od 4 osób.
- **Kontakt** – tylko zasady (strona w aplikacji).

Rundowe (logika w `party.js`, widok w `public/partyui.js`):
- **Na jednej fali** – ukryty punkt na skali i jedno skojarzenie (`data/fala.json`: `[lewy, prawy]`).
- **Milion, ale…** – milion albo 10/10 z haczykiem (`data/milion.json`: `{ "milion": [], "dycha": [] }`).
- **Czółko** – 60 sekund zgadywania, hasła z `data/kalambury.json`.
- **Państwa-miasta** – litera, sześć kategorii (`data/panstwa.json`), STOP i wspólne sprawdzanie.
- **Dokończ zdanie** – czerwone zdania z luką `____`, białe odpowiedzi w mianowniku (`data/zdania.json`: `{ "zdania": [], "odpowiedzi": [] }`).

Karciane (logika w `cards.js`, widok w `public/cardsui.js`, każdy widzi tylko swoje karty):
- **Makao** (do 8), **Pan** (2–4), **Kent** (4–10, w parach), **Oszust** (do 8), **Dureń** (2–6), **Piotruś** (do 8).

`public/ui.js`: ikony, awatary, dźwięk, niegasnący ekran, konfetti, kod QR. Zewnętrzne pliki: `public/vendor/qrcode.js` (MIT), czcionka Bricolage Grotesque (OFL).

Pełne zasady każdej gry są w `public/rules.js` (przycisk „Zasady” w aplikacji).

**Obok siebie / Zdalnie** (przełącznik w lobby, `settings.remote`): zdalnie gracie przez rozmowę grupową, a apka przejmuje to, co przy stole robi się na głos: podpowiedzi w Tajnych agentach, głosowanie w Okrągłym Stole i wspólny typ w Rankingu. Czółko pokazuje wtedy hasło tylko innym.

## Uruchomienie lokalnie
```
npm install
npm start      # http://localhost:3000
npm test       # test end-to-end z 5 sztucznymi graczami
```

## Deploy na Render
Repo ma `render.yaml`. W Renderze: New → Web Service → wybierz to repo (build: `npm install`, start: `npm start`).
Darmowy plan usypia po bezczynności, pierwsze wejście może trwać ok. pół minuty. Stan pokoi jest w pamięci, restart serwera kończy gry.

## Dodawanie treści
- `data/questions.json`: `{ "topic", "q", "fake" }`
- `data/riddles.json`: `{ "riddle", "solution" }`
- `data/kalambury.json`: `{ "cat", "w": [hasła] }`
- `data/rankings.json`: `{ "title", "items": [5 rzeczy] }`
- `data/words.json`: `{ "cat", "crew", "imp", "hints": [3 skojarzenia] }`
