# Party-app

Mini hubik gier imprezowych, każdy gra na swoim telefonie.

- **Impostor: pytania** – prawie wszyscy dostają to samo pytanie, impostorzy podobne. Odpowiedzi mówicie na głos.
- **Impostor: słowa** – impostor ma inne słowo niż reszta; w 1. rundzie dostaje skojarzenie do powiedzenia.
- **Wilkołak** – telefon jako narrator: wilkołaki, wieśniacy, widząca, lekarz; noc, dzień, głosowanie.
- **Kontakt** – tylko zasady (strona w aplikacji).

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
- `data/words.json`: `{ "cat", "crew", "imp", "hints": [3 skojarzenia] }`
