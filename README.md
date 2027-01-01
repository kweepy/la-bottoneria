# La Bottoneria — sito web

Sito vetrina della merceria **La Bottoneria** (via Cremona 76, Brescia).
Gli ordini e le richieste arrivano via **WhatsApp**: ogni categoria e ogni tipologia di prodotto ha un pulsante "Chiedi" che apre WhatsApp con il messaggio già scritto.

## Struttura

| Cartella / file      | Cosa contiene |
|----------------------|---------------|
| `docs/`              | **Il sito pronto** (generato automaticamente, non modificarlo a mano) |
| `src/contenuti.py`   | **Testi, orari, contatti, categorie e foto**: è l'unico file da modificare |
| `src/build.py`       | Lo script che genera il sito |
| `src/style.css`, `src/main.js` | Grafica e piccole funzioni (menu, "aperto ora", mappa) |
| `immagini/`, `logo/`, `icone/` | Materiale originale. Le foto vengono ridotte e convertite in WebP in automatico |

## Modificare il sito

1. Cambia testi o foto in `src/contenuti.py` (le foto si indicano con il nome del file in `immagini/`).
2. Rigenera il sito:
   ```bash
   pip install Pillow   # solo la prima volta
   python3 src/build.py
   ```
3. Salva le modifiche su GitHub (commit + push).

## Pubblicare con GitHub Pages (gratis)

Su GitHub: **Settings → Pages → Build and deployment → Source: "Deploy from a branch"**,
scegli il branch `main` e la cartella **`/docs`**, poi **Save**.
Dopo un paio di minuti il sito è online su `https://kweepy.github.io/la-bottoneria/`.
Per usare un dominio proprio (es. `labottoneria.it`) si imposta in **Custom domain** nella stessa pagina,
e va scritto anche in `NEGOZIO["sito"]` dentro `src/contenuti.py`.

## Note

- La mappa di Google viene caricata solo quando il visitatore clicca "Mostra la mappa", così il sito non usa cookie di terze parti all'apertura.
- L'indicatore "Aperto ora / Chiuso ora" usa l'ora italiana e gli orari scritti in `contenuti.py`.

## Orari aggiornati dalla scheda Google

`orari/aggiorna.php` (sorgente in `src/orari/`) legge dalla scheda Google gli orari dei prossimi 7 giorni, giorni speciali compresi, e scrive `orari/orari.json`. Il sito lo legge all'apertura, aggiorna "Aperto ora / Chiuso ora" e segnala accanto al giorno le variazioni dei prossimi 7 giorni, per esempio "10–18 (06-01 chiuso)". Se oggi siete aperti con un orario diverso, mostra solo quello. Se il file manca o non contiene la data di oggi valgono gli orari di `src/contenuti.py`.

1. Su Google Cloud: attiva **Places API (New)**, crea una chiave limitata a questa API e imposta una quota giornaliera bassa.
2. Sul server copia `orari/config.esempio.php` in `orari/config.php` e scrivi chiave e parola segreta. **`config.php` non va mai su GitHub** (è in `.gitignore`).
3. Prova: `https://www.labottoneria.it/orari/aggiorna.php?segreto=PAROLA_SEGRETA`
4. Su Aruba, in **Processi Cron**, programma lo stesso indirizzo. Gli orari del cron sono in UTC: le 23:05 UTC sono le 00:05 in Italia d'inverno e l'01:05 d'estate.

Quando ricarichi il sito via FTP non cancellare la cartella `orari/` dal server: contiene `config.php`.
